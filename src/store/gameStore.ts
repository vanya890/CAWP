import { create } from "zustand";
import { persist, StateStorage, createJSONStorage } from "zustand/middleware";
import { get, set, del } from "idb-keyval";
import { GameState, AIConfig, HistoryEntry, EquipSlot, ActionStateChanges, HistoryStateBadge } from "../types/game";
import { 
  normalizeGameState, 
  applyStateChangesToGame, 
  pickupItem, 
  dropItem, 
  toggleEquipItem, 
  toggleEquipCharacterItem,
  createAndEquipItemOnCharacter,
  travelToLocation,
  toggleCompanionRecruitment,
  respawnNewPlayerInWorld,
  acceptLocationProposalInState,
  declineLocationProposalInState
} from "../core/engine";
import { 
  acceptQuestInState, 
  declineQuestInState, 
  formatWorldDateString 
} from "../core/quests";
import { 
  addStatusToCharacter, 
  removeStatusFromCharacter 
} from "../core/statusEffects";
import {
  executeBuyItem,
  executeSellItem,
  executeCurrencyExchange,
  performHaggleCheck
} from "../core/economy";
import { logger } from "../utils/logger";

const idbStorage: StateStorage = {
  getItem: async (name): Promise<string | null> => {
    try {
      if (typeof globalThis.indexedDB === "undefined") return null;
      return (await get(name)) || null;
    } catch (e) {
      logger.error("idbStorage getItem error", e);
      return null;
    }
  },
  setItem: async (name, value): Promise<void> => {
    try {
      if (typeof globalThis.indexedDB === "undefined") return;
      await set(name, value);
    } catch (e) {
      logger.error("idbStorage setItem error", e);
    }
  },
  removeItem: async (name): Promise<void> => {
    try {
      if (typeof globalThis.indexedDB === "undefined") return;
      await del(name);
    } catch (e) {
      logger.error("idbStorage removeItem error", e);
    }
  },
};

interface StoreState {
  gameState: GameState | null;
  config: AIConfig;
  isLoading: boolean;
  activeError: string | null;
  fallbackModelNotice: { requestedModel: string; usedModel: string; timestamp: number; reason?: string } | null;
  setFallbackModelNotice: (notice: { requestedModel: string; usedModel: string; timestamp: number; reason?: string } | null) => void;
  
  setConfig: (config: AIConfig) => void;
  setGameState: (state: GameState | null) => void;
  updateGameState: (updater: (state: GameState) => void) => void;
  applyStateChanges: (changes: ActionStateChanges, topLevelUpdates?: { isGameOver?: boolean; gameOverReason?: string }) => void;
  addHistory: (entry: HistoryEntry) => void;
  editHistoryEntry: (index: number, content: string | HistoryEntry) => void;
  deleteGame: () => void;
  setError: (err: string | null) => void;
  
  // Game Action Helpers
  onPickupItem: (itemId: string) => void;
  onDropItem: (itemId: string) => void;
  onToggleEquip: (itemId: string, slot?: EquipSlot) => void;
  onTravel: (locationId: string) => void;
  onToggleCompanion: (npcId: string) => void;
  onRespawnHero: (newHero: { name: string; race?: string; archetype?: string; appearance?: string; description?: string }) => void;
  onAcceptQuest: (questId: string) => void;
  onDeclineQuest: (questId: string) => void;
  onAcceptLocationProposal: (proposalId?: string) => void;
  onDeclineLocationProposal: (proposalId?: string) => void;
  onAddCharacterStatus: (characterId: string, statusInput: string | any) => void;
  onRemoveCharacterStatus: (characterId: string, statusIdOrName: string) => void;
  onToggleEquipCharacter: (characterId: string, itemId: string, slot?: EquipSlot) => void;
  onCreateAndEquipItemOnCharacter: (characterId: string, itemData: any) => void;
  onBuyItemFromShop: (shopId: string, itemId: string, currencyId: string, quantity?: number) => { success: boolean; message: string };
  onSellItemToShop: (shopId: string, itemId: string, currencyId: string, quantity?: number) => { success: boolean; message: string };
  onExchangeCurrency: (bankShopId: string | null, fromCurrencyId: string, toCurrencyId: string, amount: number) => { success: boolean; message: string };
  onHaggleWithShop: (shopId: string, approach: "persuasion" | "intimidation" | "deception", customSpeech?: string) => { success: boolean; narrative: string; npcDialogue?: string; discount?: number };
}

export const useGameStore = create<StoreState>()(
  persist(
    (set, get) => ({
      gameState: null,
      config: {
        provider: "gemini",
        model: "gemini-3.8-flash",
        language: "ru",
        showHiddenRolls: true,
        difficulty: "normal",
      },
      isLoading: false,
      activeError: null,
      fallbackModelNotice: null,
      setFallbackModelNotice: (notice) => set({ fallbackModelNotice: notice }),

      setConfig: (config) => {
        logger.info("Updating AI config", config);
        set({ config });
      },
      
      setGameState: (gameState) => {
        if (!gameState) {
          set({ gameState: null, activeError: null });
          return;
        }
        const normalized = normalizeGameState(gameState);
        set({ gameState: normalized, activeError: null });
      },
      
      updateGameState: (updater) => {
        const currentState = get().gameState;
        if (!currentState) return;
        
        const newState = JSON.parse(JSON.stringify(currentState));
        updater(newState);
        set({ gameState: normalizeGameState(newState) });
      },

      applyStateChanges: (changes, topLevelUpdates) => {
        const currentState = get().gameState;
        if (!currentState) return;
        
        // Clone current quests list to detect changes
        const oldQuests = JSON.parse(JSON.stringify(currentState.lore?.quests || []));

        const updated = applyStateChangesToGame(currentState, changes);

        // Apply top level updates (isGameOver, etc.)
        if (topLevelUpdates) {
          if (topLevelUpdates.isGameOver !== undefined) updated.isGameOver = topLevelUpdates.isGameOver;
          if (topLevelUpdates.gameOverReason !== undefined) updated.gameOverReason = topLevelUpdates.gameOverReason;
          
          if (updated.isGameOver) {
            updated.history.push({
              role: "system",
              content: `💀 **ИСТОРИЯ ЗАВЕРШЕНА**\n${updated.gameOverReason || "Ваш путь подошел к концу."}`,
              timestamp: Date.now(),
              locationName: updated.locations[updated.player.locationId]?.name
            });
          }
        }

        // Diff and find quest updates
        const newQuests = updated.lore?.quests || [];
        const systemMessages: string[] = [];

        newQuests.forEach((newQ: any) => {
          const oldQ = oldQuests.find((q: any) => q.id === newQ.id);
          if (!oldQ) {
            // New quest added
            if (newQ.status === "offered") {
              systemMessages.push(
                `📜 **Вам предложено задание: ${newQ.title}**\n*Суть:* ${newQ.description}${newQ.reward ? `\n*Обещанная награда:* ${newQ.reward}` : ""}\n*(Вы можете принять или отклонить это поручение на панели заданий)*`
              );
            } else {
              systemMessages.push(
                `📖 **Новое задание в журнале: ${newQ.title}**\n*Цель:* ${newQ.description}${newQ.reward ? `\n*Награда:* ${newQ.reward}` : ""}`
              );
            }
          } else {
            // Status changed
            if (oldQ.status !== newQ.status) {
              if (newQ.status === "completed") {
                systemMessages.push(
                  `🏆 **Задание выполнено: ${newQ.title}**\n*Описание:* ${newQ.description}${newQ.reward ? `\n*Полученная награда:* ${newQ.reward}` : ""}`
                );
              } else if (newQ.status === "failed") {
                systemMessages.push(
                  `❌ **Задание провалено: ${newQ.title}**\n*Описание:* ${newQ.description}`
                );
              } else if (newQ.status === "active" && oldQ.status === "offered") {
                systemMessages.push(
                  `⚔️ **Задание принято: ${newQ.title}**\n*Текущая цель:* ${newQ.objectives?.find((o: any) => !o.isCompleted)?.text || newQ.description}`
                );
              } else if (newQ.status === "declined") {
                systemMessages.push(
                  `🚫 **Задание отклонено: ${newQ.title}**`
                );
              }
            }
            // Stage progression / new journal entry
            else if (oldQ.currentStage !== newQ.currentStage) {
              const latestStage = newQ.stages?.find((s: any) => s.stageId === newQ.currentStage);
              systemMessages.push(
                `📖 **Дневник заданий обновлен: ${newQ.title}**\n*Запись в хрониках:* ${latestStage?.journalEntry || newQ.description}`
              );
            }
            // Objective description changed
            else if (oldQ.description !== newQ.description && newQ.status === "active") {
              systemMessages.push(
                `📝 **Обновление задания: ${newQ.title}**\n*Новые подробности:* ${newQ.description}`
              );
            }
          }
        });

        // Diff and find state badges for immediate player feedback
        const badges: HistoryStateBadge[] = [];

        // HP diff
        const oldHp = currentState.player.stats?.hp ?? 100;
        const newHp = updated.player.stats?.hp ?? 100;
        const maxHp = updated.player.stats?.maxHp || 100;
        if (newHp < oldHp) {
          badges.push({
            type: "hp_loss",
            label: `Здоровье ${newHp - oldHp} ОЗ (${newHp}/${maxHp})`,
            diff: newHp - oldHp
          });
        } else if (newHp > oldHp) {
          badges.push({
            type: "hp_gain",
            label: `Исцеление +${newHp - oldHp} ОЗ (${newHp}/${maxHp})`,
            diff: `+${newHp - oldHp}`
          });
        }

        // Mana diff
        const oldMana = currentState.player.stats?.mana;
        const newMana = updated.player.stats?.mana;
        if (typeof oldMana === "number" && typeof newMana === "number") {
          if (newMana < oldMana) {
            badges.push({
              type: "mana_loss",
              label: `Мана ${newMana - oldMana}`,
              diff: newMana - oldMana
            });
          } else if (newMana > oldMana) {
            badges.push({
              type: "mana_gain",
              label: `Мана +${newMana - oldMana}`,
              diff: `+${newMana - oldMana}`
            });
          }
        }

        // Stamina diff
        const oldStamina = currentState.player.stats?.stamina;
        const newStamina = updated.player.stats?.stamina;
        if (typeof oldStamina === "number" && typeof newStamina === "number") {
          if (newStamina < oldStamina) {
            badges.push({
              type: "stamina_loss",
              label: `Выносливость ${newStamina - oldStamina}`,
              diff: newStamina - oldStamina
            });
          } else if (newStamina > oldStamina) {
            badges.push({
              type: "stamina_gain",
              label: `Выносливость +${newStamina - oldStamina}`,
              diff: `+${newStamina - oldStamina}`
            });
          }
        }

        // Gold / Currency diff
        const oldGold = currentState.player.stats?.gold ?? 0;
        const newGold = updated.player.stats?.gold ?? 0;
        if (newGold > oldGold) {
          badges.push({
            type: "gold_gain",
            label: `Получено золото: +${newGold - oldGold}`,
            diff: `+${newGold - oldGold}`
          });
        } else if (newGold < oldGold) {
          badges.push({
            type: "gold_loss",
            label: `Потрачено золото: ${newGold - oldGold}`,
            diff: newGold - oldGold
          });
        }

        // Location move
        if (currentState.player.locationId !== updated.player.locationId) {
          const locName = updated.locations[updated.player.locationId]?.name || "Новая локация";
          badges.push({
            type: "location_move",
            label: `Переход в локацию: ${locName}`
          });
        }

        // Player statuses added
        const oldStatuses = new Set(currentState.player.statuses || []);
        const newStatuses = updated.player.statuses || [];
        for (const st of newStatuses) {
          if (!oldStatuses.has(st)) {
            badges.push({
              type: "status_gain",
              label: `Статус: ${st}`
            });
          }
        }
        // Player statuses removed
        const currentStatusSet = new Set(newStatuses);
        for (const st of (currentState.player.statuses || [])) {
          if (!currentStatusSet.has(st)) {
            badges.push({
              type: "status_loss",
              label: `Снят статус: ${st}`
            });
          }
        }

        // Items added to inventory
        if (Array.isArray(changes.itemsAddedToInventory)) {
          for (const item of changes.itemsAddedToInventory) {
            if (item && item.name) {
              badges.push({
                type: "item_gain",
                label: `Получен предмет: ${item.name}`
              });
            }
          }
        }

        // Items removed from inventory
        if (Array.isArray(changes.itemsRemovedFromInventory)) {
          for (const itemId of changes.itemsRemovedFromInventory) {
            const oldItem = currentState.items[itemId];
            const name = oldItem?.name || "Предмет";
            badges.push({
              type: "item_loss",
              label: `Использован / утерян: ${name}`
            });
          }
        }

        // Attach badges to the most recent entry in updated.history or create / update stateBadges
        if (badges.length > 0 && updated.history && updated.history.length > 0) {
          const lastEntry = updated.history[updated.history.length - 1];
          if (!lastEntry.stateBadges) {
            lastEntry.stateBadges = [];
          }
          lastEntry.stateBadges.push(...badges);
        }

        if (systemMessages.length > 0) {
          if (!updated.history) updated.history = [];
          systemMessages.forEach(msg => {
            updated.history.push({
              role: "system",
              content: msg,
              timestamp: Date.now(),
              locationName: updated.locations[updated.player.locationId]?.name
            });
          });
        }

        set({ gameState: updated });
      },

      addHistory: (entry) => {
        get().updateGameState((state) => {
          if (!state.history) state.history = [];
          state.history.push(entry);
        });
      },

      editHistoryEntry: (index, content) => {
        get().updateGameState((state) => {
          if (state.history && state.history[index]) {
            if (typeof content === "string") {
              state.history[index].content = content;
            } else {
              state.history[index] = { ...state.history[index], ...content };
            }
          }
        });
      },

      deleteGame: () => {
        logger.info("Current game deleted/reset");
        set({ gameState: null, activeError: null });
      },

      setError: (err) => set({ activeError: err }),

      onPickupItem: (itemId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = pickupItem(currentState, itemId);
        set({ gameState: next });
      },

      onDropItem: (itemId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = dropItem(currentState, itemId);
        set({ gameState: next });
      },

      onToggleEquip: (itemId, slot) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = toggleEquipItem(currentState, itemId, slot);
        set({ gameState: next });
      },

      onTravel: (locationId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = travelToLocation(currentState, locationId);
        set({ gameState: next });
      },

      onToggleCompanion: (npcId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = toggleCompanionRecruitment(currentState, npcId);
        set({ gameState: next });
      },

      onRespawnHero: (newHero) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = respawnNewPlayerInWorld(currentState, newHero);
        set({ gameState: next });
      },

      onAcceptQuest: (questId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const clone = JSON.parse(JSON.stringify(currentState));
        const { state: updated, quest } = acceptQuestInState(clone, questId);
        if (quest) {
          if (!updated.history) updated.history = [];
          const currentObj = quest.objectives.find((o: any) => !o.isCompleted)?.text || quest.description;
          updated.history.push({
            role: "system",
            content: `⚔️ **Задание принято: ${quest.title}**\n*Текущая цель:* ${currentObj}${quest.reward ? `\n*Награда:* ${quest.reward}` : ""}`,
            timestamp: Date.now(),
            locationName: updated.locations[updated.player.locationId]?.name
          });
        }
        set({ gameState: normalizeGameState(updated) });
      },

      onDeclineQuest: (questId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const clone = JSON.parse(JSON.stringify(currentState));
        const { state: updated, quest } = declineQuestInState(clone, questId);
        if (quest) {
          if (!updated.history) updated.history = [];
          updated.history.push({
            role: "system",
            content: `🚫 **Задание отклонено: ${quest.title}**\nВы решили не браться за это поручение.`,
            timestamp: Date.now(),
            locationName: updated.locations[updated.player.locationId]?.name
          });
        }
        set({ gameState: normalizeGameState(updated) });
      },

      onAcceptLocationProposal: (proposalId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = acceptLocationProposalInState(currentState, proposalId);
        set({ gameState: next });
      },

      onDeclineLocationProposal: (proposalId) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = declineLocationProposalInState(currentState, proposalId);
        set({ gameState: next });
      },

      onAddCharacterStatus: (characterId, statusInput) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = JSON.parse(JSON.stringify(currentState));
        
        if (characterId === "player" || characterId === next.player.id) {
          next.player = addStatusToCharacter(next.player, statusInput);
        } else if (next.characters[characterId]) {
          next.characters[characterId] = addStatusToCharacter(next.characters[characterId], statusInput);
        }
        
        set({ gameState: normalizeGameState(next) });
      },

      onRemoveCharacterStatus: (characterId, statusIdOrName) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = JSON.parse(JSON.stringify(currentState));

        if (characterId === "player" || characterId === next.player.id) {
          next.player = removeStatusFromCharacter(next.player, statusIdOrName);
        } else if (next.characters[characterId]) {
          next.characters[characterId] = removeStatusFromCharacter(next.characters[characterId], statusIdOrName);
        }

        set({ gameState: normalizeGameState(next) });
      },

      onToggleEquipCharacter: (characterId, itemId, slot) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = toggleEquipCharacterItem(currentState, characterId, itemId, slot);
        set({ gameState: next });
      },

      onCreateAndEquipItemOnCharacter: (characterId, itemData) => {
        const currentState = get().gameState;
        if (!currentState) return;
        const next = createAndEquipItemOnCharacter(currentState, characterId, itemData);
        set({ gameState: next });
      },

      onBuyItemFromShop: (shopId, itemId, currencyId, quantity = 1) => {
        const currentState = get().gameState;
        if (!currentState) return { success: false, message: "Состояние игры недоступно." };
        const result = executeBuyItem(currentState, shopId, itemId, currencyId, quantity);
        if (result.success) {
          set({ gameState: result.nextState });
        }
        return { success: result.success, message: result.message };
      },

      onSellItemToShop: (shopId, itemId, currencyId, quantity = 1) => {
        const currentState = get().gameState;
        if (!currentState) return { success: false, message: "Состояние игры недоступно." };
        const result = executeSellItem(currentState, shopId, itemId, currencyId, quantity);
        if (result.success) {
          set({ gameState: result.nextState });
        }
        return { success: result.success, message: result.message };
      },

      onExchangeCurrency: (bankShopId, fromCurrencyId, toCurrencyId, amount) => {
        const currentState = get().gameState;
        if (!currentState) return { success: false, message: "Состояние игры недоступно." };
        const result = executeCurrencyExchange(currentState, bankShopId, fromCurrencyId, toCurrencyId, amount);
        if (result.success) {
          set({ gameState: result.nextState });
        }
        return { success: result.success, message: result.message };
      },

      onHaggleWithShop: (shopId, approach, customSpeech) => {
        const currentState = get().gameState;
        if (!currentState) return { success: false, narrative: "Состояние игры недоступно." };
        const result = performHaggleCheck(currentState, shopId, approach, customSpeech);
        set({ gameState: result.nextState });
        return { 
          success: result.success, 
          narrative: result.narrative, 
          npcDialogue: result.npcDialogue, 
          discount: result.discount 
        };
      }
    }),
    {
      name: "qsp-ai-game-v2",
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({ 
        gameState: state.gameState ? normalizeGameState(state.gameState) : null, 
        config: state.config 
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (state.gameState) {
            state.gameState = normalizeGameState(state.gameState);
          }
          if (state.config && (
            state.config.model === "gemini-2.0-flash" || 
            state.config.model === "gemini-pro"
          )) {
            state.config.model = "gemini-2.5-flash";
          }
        }
      },
    }
  )
);
