import React, { useState, useRef, useEffect, useCallback } from "react";
import { useGameStore } from "../store/gameStore";
import { AppScreen } from "../App";
import { processAction, enrichEntity } from "../api/generate";
import { 
  getCurrentLocation, 
  getConnectedLocations, 
  getItemsInLocation, 
  getCharactersInLocation, 
  getPlayerInventory,
  getEquippedItems
} from "../core/relational";
import { Item, Character, HistoryEntry } from "../types/game";
import WorldLoreModal from "./WorldLoreModal";
import RelationalWikiModal from "./RelationalWikiModal";
import MiniMapModal from "./MiniMapModal";
import PlayerSheetModal from "./PlayerSheetModal";
import ItemActionModal from "./ItemActionModal";
import NPCInteractModal from "./NPCInteractModal";
import SaveLoadModal from "./SaveLoadModal";
import TaskManagerModal from "./TaskManagerModal";
import QuestJournalModal from "./QuestJournalModal";
import QuestOfferAlert from "./QuestOfferAlert";
import LocationTransitionAlert from "./LocationTransitionAlert";
import HighlightedText from "./HighlightedText";
import { WalletDisplay } from "./WalletDisplay";
import { WalletModal } from "./WalletModal";
import { MerchantModal } from "./MerchantModal";
import { EconomyDashboardModal } from "./EconomyDashboardModal";
import { getCharacterRestrictions, processSpeechWithRestrictions } from "../core/statusEffects";
import { 
  Send, 
  MapPin, 
  Compass, 
  BookOpen, 
  Save, 
  Settings, 
  ArrowLeft, 
  Package, 
  User, 
  Shield, 
  Heart, 
  Sparkles, 
  Navigation, 
  Clock, 
  Loader2, 
  Hand,
  Sword,
  MessageSquare,
  AlertCircle,
  CloudSun,
  ShieldAlert,
  Activity,
  Maximize2,
  Tag,
  Dices,
  ListTodo,
  Skull,
  UserPlus,
  Users,
  Network,
  ScrollText,
  EyeOff,
  VolumeX,
  Coins,
  TrendingUp,
  ShoppingBag,
  RotateCcw,
  Edit2,
  Wand2,
  X,
  Pencil,
  HeartCrack,
  PackagePlus,
  PackageMinus,
  CheckCircle2,
  Zap,
  Info
} from "lucide-react";
import { AiResponseInspectorModal } from "./AiResponseInspectorModal";
import { cn } from "../utils/cn";

interface Props {
  onNavigate: (screen: AppScreen) => void;
}

export default function GameUI({ onNavigate }: Props) {
  const { 
    gameState, 
    config, 
    setGameState, 
    applyStateChanges, 
    addHistory,
    onPickupItem,
    onDropItem,
    onToggleEquip,
    onTravel,
    onToggleCompanion,
    onRespawnHero,
    activeError,
    setError
  } = useGameStore();

  const [inputAction, setInputAction] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [suggestedActions, setSuggestedActions] = useState<string[]>([]);
  const [generatedTokens, setGeneratedTokens] = useState(0);

  // Message Edit States
  const { editHistoryEntry } = useGameStore();
  const [editingEntryIdx, setEditingEntryIdx] = useState<number | null>(null);
  const [editingEntryText, setEditingEntryText] = useState("");
  const [aiEditPrompt, setAiEditPrompt] = useState("");
  const [isAiEditing, setIsAiEditing] = useState(false);
  const [editingMode, setEditingMode] = useState<"manual" | "ai">("manual");
  const [inspectingEntry, setInspectingEntry] = useState<HistoryEntry | null>(null);

  // Progressive background enrichment queue
  const [enrichingEntity, setEnrichingEntity] = useState<{ id: string; type: "character" | "faction" | "location" | "lore"; name: string } | null>(null);
  const enrichedIdsRef = useRef<Set<string>>(new Set());
  const backgroundAbortControllerRef = useRef<AbortController | null>(null);

  // Function to instantly interrupt and cancel active background enrichment when player submits an action
  const cancelBackgroundTasks = useCallback(() => {
    if (backgroundAbortControllerRef.current) {
      console.log("[PRIORITY QUEUE] Player action submitted! Cancelling active background task...");
      backgroundAbortControllerRef.current.abort();
      backgroundAbortControllerRef.current = null;
    }
    setEnrichingEntity(null);
  }, []);

  // Priority scanning effect for background tasks
  useEffect(() => {
    if (isProcessing || enrichingEntity || !gameState) return;

    // Priority 1: Main World Lore (Deep History Chronicle, Hazards, Mechanics)
    if (gameState.lore && (!gameState.lore.history || gameState.lore.history.length < 50)) {
      if (!enrichedIdsRef.current.has("lore_main")) {
        setEnrichingEntity({ id: "lore_main", type: "lore", name: gameState.lore.worldName || "Древняя Хроника" });
        return;
      }
    }

    // Priority 2: Unenriched characters in current player location
    const playerLocId = gameState.player?.locationId;
    for (const char of Object.values(gameState.characters || {})) {
      if (!char || !char.id || enrichedIdsRef.current.has(char.id)) continue;
      if (char.isEnriched) {
        enrichedIdsRef.current.add(char.id);
        continue;
      }
      if (char.locationId === playerLocId) {
        setEnrichingEntity({ id: char.id, type: "character", name: char.name });
        return;
      }
    }

    // Priority 3: Current player location
    if (playerLocId && gameState.locations?.[playerLocId]) {
      const loc = gameState.locations[playerLocId];
      if (!enrichedIdsRef.current.has(loc.id) && !loc.isEnriched) {
        if (!loc.preHistory || !loc.architecture) {
          setEnrichingEntity({ id: loc.id, type: "location", name: loc.name });
          return;
        } else {
          loc.isEnriched = true;
          enrichedIdsRef.current.add(loc.id);
        }
      }
    }

    // Priority 4: Other characters
    for (const char of Object.values(gameState.characters || {})) {
      if (!char || !char.id || enrichedIdsRef.current.has(char.id)) continue;
      if (char.isEnriched) {
        enrichedIdsRef.current.add(char.id);
        continue;
      }
      const hasBackstory = char.backstory && typeof char.backstory === "object" && Object.keys(char.backstory).length > 0;
      if (!hasBackstory || !char.personalityArchetype) {
        setEnrichingEntity({ id: char.id, type: "character", name: char.name });
        return;
      } else {
        char.isEnriched = true;
        enrichedIdsRef.current.add(char.id);
      }
    }

    // Priority 5: Other locations
    for (const loc of Object.values(gameState.locations || {})) {
      if (!loc || !loc.id || enrichedIdsRef.current.has(loc.id)) continue;
      if (loc.isEnriched) {
        enrichedIdsRef.current.add(loc.id);
        continue;
      }
      if (!loc.preHistory || !loc.architecture) {
        setEnrichingEntity({ id: loc.id, type: "location", name: loc.name });
        return;
      } else {
        loc.isEnriched = true;
        enrichedIdsRef.current.add(loc.id);
      }
    }

    // Priority 6: Factions
    for (const f of Object.values(gameState.lore?.factions || {})) {
      const faction = f as any;
      if (!faction || typeof faction !== "object" || !faction.id || enrichedIdsRef.current.has(faction.id)) continue;
      if (faction.isEnriched) {
        enrichedIdsRef.current.add(faction.id);
        continue;
      }
      if (!faction.influence || !faction.laws) {
        setEnrichingEntity({ id: faction.id, type: "faction", name: faction.name });
        return;
      } else {
        faction.isEnriched = true;
        enrichedIdsRef.current.add(faction.id);
      }
    }
  }, [gameState, isProcessing, enrichingEntity]);

  useEffect(() => {
    if (!enrichingEntity || !gameState) return;

    let active = true;
    const controller = new AbortController();
    backgroundAbortControllerRef.current = controller;

    async function runEnrichment() {
      try {
        const data = await enrichEntity(
          enrichingEntity.id,
          enrichingEntity.type,
          enrichingEntity.name,
          gameState,
          config,
          { signal: controller.signal }
        );

        if (!active || controller.signal.aborted) return;

        const nextState = JSON.parse(JSON.stringify(gameState));

        if (enrichingEntity.type === "lore") {
          if (!nextState.lore) nextState.lore = {};
          const newHist = typeof data.history === "string" ? data.history : (data.history ? Object.values(data.history).join("\n\n") : "");
          if (newHist && newHist.trim()) {
            if (!nextState.lore.history) {
              nextState.lore.history = newHist;
            } else if (!nextState.lore.history.includes(newHist) && !newHist.includes(nextState.lore.history)) {
              nextState.lore.history = `${nextState.lore.history}\n\n${newHist}`;
            }
          }
          if (data.preHistory) {
            if (!nextState.lore.preHistory) {
              nextState.lore.preHistory = data.preHistory;
            } else if (!nextState.lore.preHistory.includes(data.preHistory) && !data.preHistory.includes(nextState.lore.preHistory)) {
              nextState.lore.preHistory = `${nextState.lore.preHistory}\n\n${data.preHistory}`;
            }
          }
          if (data.specialMechanics) nextState.lore.specialMechanics = data.specialMechanics;
          if (data.worldDangers) nextState.lore.worldDangers = data.worldDangers;
          if (data.commonKnowledge) nextState.lore.commonKnowledge = data.commonKnowledge;
          if (data.publicPreferences) nextState.lore.publicPreferences = data.publicPreferences;
        } else if (enrichingEntity.type === "character") {
          const char = nextState.characters[enrichingEntity.id];
          if (char) {
            if (data.description && data.description.trim()) {
              if (!char.description) {
                char.description = data.description;
              } else if (!char.description.includes(data.description) && !data.description.includes(char.description)) {
                char.description = `${char.description}\n\n${data.description}`;
              } else if (data.description.length > char.description.length) {
                char.description = data.description;
              }
            }
            if (data.backstory) {
              if (!char.backstory) {
                char.backstory = data.backstory;
              } else if (typeof data.backstory === "string" && typeof char.backstory === "string") {
                if (!char.backstory.includes(data.backstory) && !data.backstory.includes(char.backstory)) {
                  char.backstory = `${char.backstory}\n\n${data.backstory}`;
                } else if (data.backstory.length > char.backstory.length) {
                  char.backstory = data.backstory;
                }
              } else if (typeof data.backstory === "object") {
                char.backstory = data.backstory;
              }
            }
            if (data.personalityArchetype) char.personalityArchetype = char.personalityArchetype || data.personalityArchetype;
            if (data.dialogueStyle) char.dialogueStyle = char.dialogueStyle || data.dialogueStyle;
            if (data.secretGoals) char.secretGoals = char.secretGoals || data.secretGoals;
            if (data.appearance) {
              if (!char.appearance) {
                char.appearance = data.appearance;
              } else if (!char.appearance.includes(data.appearance) && !data.appearance.includes(char.appearance)) {
                char.appearance = `${char.appearance}. ${data.appearance}`;
              }
            }
            if (data.clothing) char.clothing = char.clothing || data.clothing;
            char.isEnriched = true;
          }
        } else if (enrichingEntity.type === "location") {
          const loc = nextState.locations[enrichingEntity.id];
          if (loc) {
            if (data.description && data.description.trim()) {
              if (!loc.description) {
                loc.description = data.description;
              } else if (!loc.description.includes(data.description) && !data.description.includes(loc.description)) {
                loc.description = `${loc.description}\n\n${data.description}`;
              } else if (data.description.length > loc.description.length) {
                loc.description = data.description;
              }
            }
            if (data.preHistory && data.preHistory.trim()) {
              if (!loc.preHistory) {
                loc.preHistory = data.preHistory;
              } else if (!loc.preHistory.includes(data.preHistory) && !data.preHistory.includes(loc.preHistory)) {
                loc.preHistory = `${loc.preHistory}\n\n${data.preHistory}`;
              }
            }
            if (data.architecture) loc.architecture = loc.architecture || data.architecture;
            if (data.designDetails) loc.designDetails = loc.designDetails || data.designDetails;
            if (data.atmosphere) loc.atmosphere = loc.atmosphere || data.atmosphere;
            if (Array.isArray(data.pointsOfInterest) && data.pointsOfInterest.length > 0) {
              loc.pointsOfInterest = Array.from(new Set([...(loc.pointsOfInterest || []), ...data.pointsOfInterest]));
            }
            loc.isEnriched = true;
          }
        } else if (enrichingEntity.type === "faction") {
          if (!nextState.lore.factions) nextState.lore.factions = {};
          const faction = nextState.lore.factions[enrichingEntity.id] || nextState.lore.factions[enrichingEntity.id.replace(/^faction_/, "")];
          if (faction) {
            if (data.description && data.description.trim()) {
              if (!faction.description) {
                faction.description = data.description;
              } else if (!faction.description.includes(data.description) && !data.description.includes(faction.description)) {
                faction.description = `${faction.description}\n\n${data.description}`;
              }
            }
            if (data.alignment) faction.alignment = faction.alignment || data.alignment;
            if (data.influence) faction.influence = faction.influence || data.influence;
            if (Array.isArray(data.allies)) {
              const currentAllies = new Set(Array.isArray(faction.allies) ? faction.allies : []);
              data.allies.forEach((a: string) => currentAllies.add(a));
              faction.allies = Array.from(currentAllies);
            }
            if (Array.isArray(data.rivals)) {
              const currentRivals = new Set(Array.isArray(faction.rivals) ? faction.rivals : []);
              data.rivals.forEach((r: string) => currentRivals.add(r));
              faction.rivals = Array.from(currentRivals);
            }
            if (Array.isArray(data.laws)) {
              const currentLaws = new Set(Array.isArray(faction.laws) ? faction.laws : []);
              data.laws.forEach((l: string) => currentLaws.add(l));
              faction.laws = Array.from(currentLaws);
            }
            faction.isEnriched = true;
          }
        }

        setGameState(nextState);
        enrichedIdsRef.current.add(enrichingEntity.id);
      } catch (err: any) {
        if (err.name === "AbortError" || controller.signal.aborted) {
          console.log(`[PRIORITY QUEUE] Background task for ${enrichingEntity.name} aborted gracefully for player priority.`);
        } else {
          console.warn("[ENRICHMENT ERROR] Failed background enrichment:", err);
        }
      } finally {
        if (active) {
          setEnrichingEntity(null);
          backgroundAbortControllerRef.current = null;
        }
      }
    }

    runEnrichment();

    return () => {
      active = false;
      controller.abort();
    };
  }, [enrichingEntity]);

  // Respawn new hero form state
  const [newHeroName, setNewHeroName] = useState("");
  const [newHeroRace, setNewHeroRace] = useState("Человек");
  const [newHeroArchetype, setNewHeroArchetype] = useState("Авантюрист");
  const [newHeroDesc, setNewHeroDesc] = useState("");
  
  // Modals state
  const [showLoreModal, setShowLoreModal] = useState(false);
  const [showQuestJournalModal, setShowQuestJournalModal] = useState(false);
  const [journalInitialQuestId, setJournalInitialQuestId] = useState<string | undefined>();
  const [showWikiModal, setShowWikiModal] = useState(false);
  const [wikiInitialEntityId, setWikiInitialEntityId] = useState<string | undefined>();
  const [showTasksModal, setShowTasksModal] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showPlayerSheetModal, setShowPlayerSheetModal] = useState(false);
  const [playerSheetInitialTab, setPlayerSheetInitialTab] = useState<"profile" | "inventory" | "equipment" | "stats">("profile");
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showEconomyModal, setShowEconomyModal] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [showMerchantModal, setShowMerchantModal] = useState(false);
  const [activeShopId, setActiveShopId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null);
  const selectedNpc = selectedNpcId ? gameState.characters[selectedNpcId] : null;

  const handleOpenShop = (shopId: string) => {
    setActiveShopId(shopId);
    setShowMerchantModal(true);
  };

  // Mobile drawer state
  const [mobileDrawer, setMobileDrawer] = useState<"none" | "location" | "hero">("none");

  // Right pane tab
  const [activeTab, setActiveTab] = useState<"inventory" | "equipment" | "hero" | "stats">("inventory");

  const storyEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    storyEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [gameState?.history, isProcessing]);

  if (!gameState) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-white flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-stone-400">Игровая сессия не найдена.</p>
        <button 
          onClick={() => onNavigate("menu")}
          className="px-6 py-2 bg-indigo-600 rounded-xl text-sm"
        >
          В Главное Меню
        </button>
      </div>
    );
  }

  const curLoc = getCurrentLocation(gameState);
  const connectedLocs = getConnectedLocations(gameState, curLoc.id);
  const itemsHere = getItemsInLocation(gameState, curLoc.id);
  const npcsHere = getCharactersInLocation(gameState, curLoc.id);
  const inventory = getPlayerInventory(gameState);
  const equipped = getEquippedItems(gameState);
  const player = gameState.player;
  const worldDate = gameState.worldDate || gameState.lore?.currentDate;

  // Status effect restrictions for player
  const playerRestrictions = getCharacterRestrictions(player);
  const isBlindfolded = !playerRestrictions.canSee;
  const isGagged = !playerRestrictions.canSpeak;

  // Execute an action through the AI engine
  const handleExecuteAction = async (actionText: string) => {
    if (!actionText.trim() || isProcessing) return;

    cancelBackgroundTasks();
    setIsProcessing(true);
    setError(null);
    const rawAction = actionText.trim();
    setInputAction("");

    // Process speech restrictions (gag/blindfold)
    let processedAction = rawAction;
    let gagRollNotice: string | undefined;

    if (!playerRestrictions.canSpeak) {
      const speechRes = processSpeechWithRestrictions(rawAction, playerRestrictions);
      processedAction = speechRes.processedText;
      if (speechRes.rollDetails) {
        gagRollNotice = `Разборчивость речи через кляп (D20): ${speechRes.rollDetails.roll} (${speechRes.rollDetails.clarity})`;
      }
    }

    // Record player's action in story log
    addHistory({
      role: "player",
      content: processedAction,
      timestamp: Date.now(),
      locationName: curLoc.name,
      hiddenRolls: gagRollNotice ? [gagRollNotice] : undefined
    });

    try {
      setGeneratedTokens(0);
      const result = await processAction(processedAction, gameState, config, (tokens) => {
        setGeneratedTokens(tokens);
      });

      // Apply narrative & hidden rolls
      addHistory({
        role: "narrator",
        content: result.narrative,
        narrativeBlocks: result.narrativeBlocks,
        callToAction: result.callToAction,
        timestamp: Date.now(),
        hiddenRolls: result.hiddenRolls,
        locationName: curLoc.name,
        npcAutonomousActions: result.stateChanges?.npcAutonomousActions,
        rawAiResponse: result,
        unusedFields: result._unusedFields
      });

      // Update suggested actions
      if (result.suggestedActions && result.suggestedActions.length > 0) {
        setSuggestedActions(result.suggestedActions);
      }

      // Apply delta state changes to engine safely
      if (result.stateChanges) {
        applyStateChanges({
          ...result.stateChanges,
          narrative: result.narrative,
          narrativeBlocks: result.narrativeBlocks
        } as any, {
          isGameOver: result.isGameOver,
          gameOverReason: result.gameOverReason
        });
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Не удалось обработать действие. Попробуйте еще раз.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRegenerate = async () => {
    if (isProcessing) return;

    const history = gameState?.history || [];
    if (history.length === 0) return;

    // Find the last player action text
    let lastPlayerText = "";
    let playerIndex = -1;

    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].role === "player") {
        lastPlayerText = history[i].content;
        playerIndex = i;
        break;
      }
    }

    if (!lastPlayerText) return;

    cancelBackgroundTasks();
    setIsProcessing(true);
    setError(null);

    // If there is a narrator response after the player's message, or if the last message is that player message,
    // let's trim the history up to (but including) that player message.
    const newHistory = history.slice(0, playerIndex + 1);
    
    // Update the state with the cleaned history
    setGameState({
      ...gameState,
      history: newHistory
    });

    try {
      setGeneratedTokens(0);
      const result = await processAction(lastPlayerText, {
        ...gameState,
        history: newHistory
      }, config, (tokens) => {
        setGeneratedTokens(tokens);
      });

      // Apply narrative & hidden rolls
      addHistory({
        role: "narrator",
        content: result.narrative,
        narrativeBlocks: result.narrativeBlocks,
        callToAction: result.callToAction,
        timestamp: Date.now(),
        hiddenRolls: result.hiddenRolls,
        locationName: curLoc.name,
        npcAutonomousActions: result.stateChanges?.npcAutonomousActions,
        rawAiResponse: result,
        unusedFields: result._unusedFields
      });

      // Update suggested actions
      if (result.suggestedActions && result.suggestedActions.length > 0) {
        setSuggestedActions(result.suggestedActions);
      }

      // Apply delta state changes to engine safely
      if (result.stateChanges) {
        applyStateChanges({
          ...result.stateChanges,
          narrative: result.narrative,
          narrativeBlocks: result.narrativeBlocks
        } as any, {
          isGameOver: result.isGameOver,
          gameOverReason: result.gameOverReason
        });
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Не удалось обработать действие. Попробуйте еще раз.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleExecuteAction(inputAction);
  };

  const handleItemUse = (item: Item, customAction?: string) => {
    if (customAction) {
      handleExecuteAction(customAction);
    } else {
      handleExecuteAction(`Я использую предмет "${item.name}"`);
    }
  };

  const handleNpcTalk = (char: Character, message: string) => {
    handleExecuteAction(`Я обращаюсь к персонажу ${char.name}: "${message}"`);
  };

  const openPlayerSheet = (tab: "profile" | "inventory" | "equipment" | "stats" = "profile") => {
    setPlayerSheetInitialTab(tab);
    setShowPlayerSheetModal(true);
  };

  const handleSaveEdit = (idx: number) => {
    editHistoryEntry(idx, editingEntryText);
    setEditingEntryIdx(null);
  };

  const handleAiEdit = async (idx: number, originalContent: string) => {
    if (!aiEditPrompt.trim() || !gameState) return;
    setIsAiEditing(true);
    try {
      const isEnglish = /[a-zA-Z]/.test(originalContent.slice(0, 100)) && !/[а-яА-Я]/.test(originalContent.slice(0, 100));
      const res = await fetch("/api/edit-narrative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config,
          originalContent,
          userPrompt: aiEditPrompt,
          isEnglish
        })
      });
      if (!res.ok) throw new Error("Failed to edit narrative");
      const data = await res.json();
      if (data.editedContent) {
        editHistoryEntry(idx, data.editedContent);
        setEditingEntryIdx(null);
        setAiEditPrompt("");
      }
    } catch (err: any) {
      console.error("AI Edit error:", err);
      setError(err.message || "Failed to edit narrative via AI");
    } finally {
      setIsAiEditing(false);
    }
  };

  const playerHp = player.stats?.hp ?? 100;
  const playerMaxHp = player.stats?.maxHp ?? 100;
  const hpPercent = Math.max(0, Math.min(100, (playerHp / playerMaxHp) * 100));

  return (
    <div className="h-screen bg-[#0A0A0B] text-stone-300 flex flex-col overflow-hidden font-sans">
      
      {/* Top Header Bar */}
      <header className="h-14 border-b border-stone-800/80 bg-[#121214] px-3 sm:px-4 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate("menu")}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800/50 transition-colors"
            title="Главное меню"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div className="flex items-center gap-2 text-xs">
              <span className="font-serif font-semibold text-white tracking-wide truncate max-w-[120px] sm:max-w-[200px]">
                {curLoc.name}
              </span>
              {curLoc.weather && (
                <span className="text-amber-400/90 hidden lg:inline-flex items-center gap-1 text-[11px]">
                  • <CloudSun className="w-3 h-3 text-amber-400" />
                  {curLoc.weather}
                </span>
              )}
              {worldDate && (
                <span className="text-stone-500 hidden xl:inline-flex items-center gap-1 font-mono">
                  • <Clock className="w-3 h-3 text-stone-600" />
                  {worldDate.timeOfDay}, {worldDate.day} {worldDate.monthName} ({worldDate.year} г.)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Global Action Bar */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide pr-2 shrink-0 max-w-full">
          
          {/* Direct Character & Inventory Sheet Button */}
          <button
            onClick={() => openPlayerSheet("profile")}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-indigo-950/40 hover:bg-indigo-900/60 border border-indigo-700/50 hover:border-indigo-500 rounded-lg text-xs font-semibold text-indigo-200 hover:text-white transition-all shadow-sm shrink-0"
            title="Личное дело персонажа, инвентарь и характеристики"
          >
            <User className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">Персонаж</span>
            <span className="text-[10px] px-1.5 py-0.5 bg-indigo-900/80 rounded-full text-indigo-300 font-mono shrink-0">
              {inventory.length}
            </span>
          </button>

          {/* Skyrim-style Quest Journal Button */}
          {(() => {
            const allQuests = gameState.lore?.quests || [];
            const activeQuests = allQuests.filter(q => q.status === "active");
            const offeredQuests = allQuests.filter(q => q.status === "offered");
            return (
              <button
                onClick={() => {
                  setJournalInitialQuestId(undefined);
                  setShowQuestJournalModal(true);
                }}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-sm border shrink-0",
                  offeredQuests.length > 0
                    ? "bg-amber-950/70 hover:bg-amber-900 border-amber-600/80 text-amber-200 animate-pulse"
                    : "bg-[#18181C] hover:bg-stone-800 border-stone-800 hover:border-amber-500/50 text-stone-300 hover:text-white"
                )}
                title="Журнал заданий (Skyrim-style Quest Journal)"
              >
                <ScrollText className={cn("w-3.5 h-3.5 shrink-0", offeredQuests.length > 0 ? "text-amber-400" : "text-amber-400/80")} />
                <span className="hidden md:inline whitespace-nowrap">Квесты</span>
                {offeredQuests.length > 0 ? (
                  <span className="text-[10px] px-1.5 py-0.5 bg-amber-600 text-black font-bold rounded-full font-mono shrink-0">
                    +{offeredQuests.length}
                  </span>
                ) : (
                  <span className="text-[10px] px-1.5 py-0.5 bg-stone-900 rounded-full text-stone-400 font-mono shrink-0">
                    {activeQuests.length}
                  </span>
                )}
              </button>
            );
          })()}

          <button
            onClick={() => setShowLoreModal(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#18181C] hover:bg-stone-800 border border-stone-800 hover:border-indigo-500/40 rounded-lg text-xs font-medium text-stone-300 hover:text-white transition-all shrink-0"
            title="Лор, Летопись, Квесты и Словарь"
          >
            <BookOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="hidden md:inline whitespace-nowrap">Летопись & Квесты</span>
          </button>

          <button
            onClick={() => {
              setWikiInitialEntityId("node_world_root");
              setShowWikiModal(true);
            }}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-indigo-950/60 hover:bg-indigo-900 border border-indigo-700/60 hover:border-indigo-500 rounded-lg text-xs font-semibold text-indigo-200 hover:text-white transition-all shadow-sm shrink-0"
            title="Реляционная база данных лора (Obsidian / Wikipedia)"
          >
            <Network className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">База Знаний (Wiki)</span>
          </button>

          <button
            onClick={() => setShowTasksModal(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#18181C] hover:bg-stone-800 border border-stone-800 hover:border-emerald-500/40 rounded-lg text-xs font-medium text-stone-300 hover:text-white transition-all shrink-0"
            title="План разработки, задачи и архитектура ядра"
          >
            <ListTodo className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="hidden md:inline whitespace-nowrap">Таски & План</span>
          </button>

          {/* Quick Wallet / Economy Overview Button */}
          <div className="hidden sm:flex items-center shrink-0">
            <WalletDisplay 
              gameState={gameState} 
              onOpenEconomyDashboard={() => setShowEconomyModal(true)}
              onOpenWalletModal={() => setShowWalletModal(true)}
              compact={true}
            />
          </div>

          <button
            onClick={() => setShowEconomyModal(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-amber-950/40 hover:bg-amber-900/60 border border-amber-600/50 hover:border-amber-400 rounded-lg text-xs font-semibold text-amber-300 hover:text-white transition-all shadow-sm shrink-0"
            title="Мировая экономика, биржи, потребительские корзины и курсы валют"
          >
            <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden lg:inline whitespace-nowrap">Рынок & Валюты</span>
          </button>

          <button
            onClick={() => setShowMapModal(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#18181C] hover:bg-stone-800 border border-stone-800 hover:border-indigo-500/40 rounded-lg text-xs font-medium text-stone-300 hover:text-white transition-all shrink-0"
            title="Интерактивная карта узлов мира"
          >
            <Compass className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden md:inline">Карта</span>
          </button>

          <button
            onClick={() => setShowSaveModal(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#18181C] hover:bg-stone-800 border border-stone-800 hover:border-indigo-500/40 rounded-lg text-xs font-medium text-stone-300 hover:text-white transition-all"
            title="Сохранения (IndexedDB)"
          >
            <Save className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden lg:inline">Сохранить</span>
          </button>

          <button
            onClick={() => onNavigate("settings")}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800/50 transition-colors"
            title="Настройки ИИ"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Error alert if any */}
      {activeError && (
        <div className="bg-red-950/80 border-b border-red-800 text-red-200 text-xs px-4 py-2 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span className="truncate">{activeError}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {(gameState?.history?.some(h => h.role === "player") ?? false) && (
              <button 
                onClick={handleRegenerate}
                disabled={isProcessing}
                className="flex items-center gap-1 px-2 py-1 bg-red-900/35 hover:bg-red-900/50 border border-red-700/40 rounded-lg text-red-200 hover:text-white transition-all text-[11px] font-medium"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Повторить</span>
              </button>
            )}
            <button onClick={() => setError(null)} className="text-red-400 hover:text-white text-[11px] underline">
              Закрыть
            </button>
          </div>
        </div>
      )}

      {/* Mobile Drawer Bar for Small Screens */}
      <div className="md:hidden flex border-b border-stone-800 bg-[#141418] text-xs">
        <button
          onClick={() => setMobileDrawer(mobileDrawer === "location" ? "none" : "location")}
          className={cn(
            "flex-1 py-2 flex items-center justify-center gap-1.5 font-medium transition-colors",
            mobileDrawer === "location" ? "text-indigo-400 bg-indigo-950/30" : "text-stone-400"
          )}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Локация ({connectedLocs.length})</span>
        </button>
        <button
          onClick={() => setMobileDrawer(mobileDrawer === "hero" ? "none" : "hero")}
          className={cn(
            "flex-1 py-2 flex items-center justify-center gap-1.5 font-medium transition-colors",
            mobileDrawer === "hero" ? "text-indigo-400 bg-indigo-950/30" : "text-stone-400"
          )}
        >
          <User className="w-3.5 h-3.5" />
          <span>Герой ({inventory.length})</span>
        </button>
      </div>

      {/* Main 3-Column QSP Engine Layout */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* Left Column: Environment, Weather, Exits, NPCs & Ground Items */}
        <aside className={cn(
          "w-72 lg:w-80 border-r border-stone-800/80 bg-[#0E0E10] flex flex-col overflow-y-auto shrink-0 z-20 transition-all duration-200",
          mobileDrawer === "location" ? "absolute inset-y-0 left-0 w-full sm:w-80 shadow-2xl bg-[#101013]" : "hidden md:flex"
        )}>
          
          {/* Blindfold / Vision Blocked Indicator */}
          {isBlindfolded && (
            <div className="p-3.5 bg-amber-950/60 border-b border-amber-600/50 text-amber-200 flex items-start gap-2.5 animate-fadeIn">
              <EyeOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  Глаза закрыты повязкой
                </div>
                <div className="text-[11px] text-amber-200/80 leading-relaxed font-serif">
                  Ваше зрение полностью заблокировано. Визуальные детали местности и карта замылены.
                </div>
              </div>
            </div>
          )}

          {/* Location Atmosphere Banner */}
          <div className={cn("p-4 border-b border-stone-800 bg-[#141417] space-y-2", isBlindfolded && "filter blur-md select-none pointer-events-none transition-all duration-300")}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-indigo-400 text-xs font-semibold uppercase tracking-wider">
                <MapPin className="w-3.5 h-3.5" />
                Текущая локация
              </div>
              <button 
                onClick={() => setShowMapModal(true)}
                className="text-[10px] text-indigo-300 hover:text-white flex items-center gap-1 underline"
              >
                <Compass className="w-3 h-3" />
                Карта
              </button>
            </div>

            <h2 className="text-base font-serif font-bold text-white">{curLoc.name}</h2>
            
            {/* Weather / Atmosphere indicator */}
            {curLoc.weather && (
              <div className="flex items-center gap-1.5 text-xs text-amber-300/90 bg-amber-950/20 border border-amber-800/30 px-2.5 py-1 rounded-lg">
                <CloudSun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{curLoc.weather}</span>
              </div>
            )}

            <p className="text-xs text-stone-400 font-serif leading-relaxed line-clamp-5">
              {curLoc.description}
            </p>

            {/* Laws / Customs if any */}
            {curLoc.laws && curLoc.laws.length > 0 && (
              <div className="pt-2 border-t border-stone-800/60">
                <div className="text-[10px] font-bold uppercase text-stone-500 flex items-center gap-1 mb-1">
                  <ShieldAlert className="w-3 h-3 text-amber-400" />
                  Законы местности:
                </div>
                <div className="space-y-1">
                  {curLoc.laws.slice(0, 2).map((law, lIdx) => (
                    <div key={lIdx} className="text-[11px] text-stone-400 truncate">
                      • {law}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Exits / Connected Places */}
          <div className={cn("p-4 border-b border-stone-800 space-y-2", isBlindfolded && "filter blur-md pointer-events-none select-none transition-all duration-300")}>
            <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Navigation className="w-3 h-3 text-indigo-400" />
                Переходы и выходы ({connectedLocs.length})
              </span>
            </div>
            <div className="space-y-1.5">
              {connectedLocs.length === 0 ? (
                <p className="text-xs text-stone-600 italic">Нет прямых известных выходов.</p>
              ) : (
                connectedLocs.map((conn) => (
                  <button
                    key={conn.id}
                    onClick={() => {
                      onTravel(conn.id);
                      setMobileDrawer("none");
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-[#161619] hover:bg-[#1E1E22] border border-stone-800 hover:border-indigo-500/40 text-xs text-stone-300 hover:text-white transition-all flex items-center justify-between group gap-2"
                  >
                    <div className="min-w-0 pr-1 flex-1">
                      <div className="font-medium text-xs text-stone-200 group-hover:text-white break-words leading-snug">{conn.name}</div>
                      {conn.weather && (
                        <div className="text-[10px] text-stone-500 break-words leading-tight">{conn.weather}</div>
                      )}
                    </div>
                    <Navigation className="w-3.5 h-3.5 text-stone-600 group-hover:text-indigo-400 transition-colors shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>

          {/* NPCs present in this location */}
          <div className={cn("p-4 border-b border-stone-800 space-y-2", isBlindfolded && "filter blur-md pointer-events-none select-none transition-all duration-300")}>
            <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-3 h-3 text-indigo-400" />
              Персонажи рядом ({npcsHere.length})
            </div>
            <div className="space-y-1.5">
              {npcsHere.length === 0 ? (
                <p className="text-xs text-stone-600 italic">Поблизости никого нет.</p>
              ) : (
                npcsHere.map((npc) => (
                  <button
                    key={npc.id}
                    onClick={() => {
                      setSelectedNpcId(npc.id);
                      setMobileDrawer("none");
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-[#161619] hover:bg-indigo-950/30 border border-stone-800 hover:border-indigo-500/40 text-xs transition-all flex items-center justify-between group gap-2"
                  >
                    <div className="min-w-0 pr-1 flex-1">
                      <div className="font-semibold text-xs text-stone-200 group-hover:text-white break-words leading-snug">
                        {npc.name}
                      </div>
                      {npc.faction && (
                        <div className="text-[10px] text-stone-400 break-words leading-tight">{npc.faction}</div>
                      )}
                    </div>
                    <MessageSquare className="w-3.5 h-3.5 text-stone-600 group-hover:text-indigo-400 shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Local Shops & Banks */}
          {(() => {
            const shopsHere = Object.values(gameState.economy?.shops || {}).filter(
              s => s.locationId === curLoc.id || (curLoc.shopIds && curLoc.shopIds.includes(s.id))
            );
            if (shopsHere.length === 0) return null;
            return (
              <div className={cn("p-4 border-b border-stone-800 space-y-2", isBlindfolded && "filter blur-md pointer-events-none select-none transition-all duration-300")}>
                <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                  Лавки и Банки ({shopsHere.length})
                </div>
                <div className="space-y-1.5">
                  {shopsHere.map((shop) => (
                    <button
                      key={shop.id}
                      onClick={() => {
                        handleOpenShop(shop.id);
                        setMobileDrawer("none");
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 hover:border-amber-400 text-xs transition-all flex items-center justify-between group gap-2"
                    >
                      <div className="min-w-0 pr-1 flex-1">
                        <div className="font-bold text-xs text-amber-200 group-hover:text-amber-100 break-words leading-snug">
                          {shop.name}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {shop.type === "bank" ? "Обмен валюты" : `${shop.inventory?.length || 0} товаров`} • {shop.ownerName}
                        </div>
                      </div>
                      <Coins className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Items lying on the ground */}
          <div className={cn("p-4 space-y-2", isBlindfolded && "filter blur-md pointer-events-none select-none transition-all duration-300")}>
            <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
              <Package className="w-3 h-3 text-indigo-400" />
              Предметы на земле ({itemsHere.length})
            </div>
            <div className="space-y-1.5">
              {itemsHere.length === 0 ? (
                <p className="text-xs text-stone-600 italic">На земле ничего не лежит.</p>
              ) : (
                itemsHere.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-[#161619] border border-stone-800 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-xs text-stone-300 break-words leading-snug">{item.name}</div>
                      <div className="text-[10px] text-stone-500 capitalize">{item.type}</div>
                    </div>
                    <button
                      onClick={() => onPickupItem(item.id)}
                      className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors shrink-0 shadow-sm"
                    >
                      <Hand className="w-3 h-3" />
                      Взять
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

        </aside>

        {/* Center Column: Interactive Narrative & Action Input */}
        <main className="flex-1 flex flex-col bg-[#0A0A0B] overflow-hidden">
          
          {/* Scrollable Story Logs */}
          <div className="flex-1 p-4 md:p-6 overflow-y-auto space-y-6">
            
            {/* World Context Intro if at start */}
            {gameState.history.length <= 1 && gameState.worldContext && (
              <div className="bg-[#121214] border border-stone-800/80 p-5 rounded-2xl space-y-3 font-serif text-stone-300 text-sm leading-relaxed">
                <div className="text-xs uppercase font-bold text-indigo-400 tracking-wider flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  Вступление в Мир
                </div>
                <HighlightedText 
                  text={gameState.worldContext} 
                  gameState={gameState} 
                  onInspectNpc={(npcId) => {
                    if (gameState.characters[npcId]) setSelectedNpcId(npcId);
                  }}
                  onInspectLocation={() => setShowMapModal(true)}
                />
              </div>
            )}

            {/* Message History */}
            {gameState.history.map((entry, idx) => {
              const isPlayer = entry.role === "player";
              const isSystem = entry.role === "system";
              return (
                <div 
                  key={idx} 
                  className={cn(
                    "rounded-2xl transition-all",
                    isPlayer 
                      ? "bg-indigo-950/20 border border-indigo-800/30 p-4 max-w-2xl ml-auto" 
                      : isSystem
                        ? "bg-[#0F0E0A]/95 border border-amber-900/30 p-5 shadow-lg"
                        : "bg-[#121214] border border-stone-800/80 p-5 shadow-lg"
                  )}
                >
                  <div className="flex items-center justify-between mb-2 pb-1 border-b border-stone-800/40 text-[11px] text-stone-500">
                    <span className={cn(
                      "font-semibold tracking-wider uppercase flex items-center gap-1.5", 
                      isPlayer ? "text-indigo-400" : isSystem ? "text-amber-500 font-mono" : "text-stone-400"
                    )}>
                      {isPlayer ? `Вы (${player.name})` : isSystem ? "⚔️ Вестник Заданий" : "Летописец / События"}
                    </span>
                    <div className="flex items-center gap-3">
                      {entry.locationName && (
                        <span className="text-stone-600 font-mono text-[10px]">
                          [{entry.locationName}]
                        </span>
                      )}
                      <button
                        onClick={() => setInspectingEntry(entry)}
                        className="text-stone-500 hover:text-amber-300 transition-colors flex items-center gap-1 relative"
                        title="Информация об ответе ИИ (JSON-структура)"
                      >
                        <Info className="w-3.5 h-3.5" />
                        {(entry.unusedFields && entry.unusedFields.length > 0) && (
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" title="Обнаружены неиспользованные поля!" />
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setEditingEntryIdx(idx);
                          setEditingEntryText(entry.content);
                          setAiEditPrompt("");
                          setEditingMode("manual");
                        }}
                        className="text-stone-500 hover:text-indigo-400 transition-colors"
                        title="Редактировать событие"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {editingEntryIdx === idx ? (
                    <div className="space-y-3 bg-[#0B0B0D] p-3 rounded-xl border border-stone-800">
                      <div className="flex items-center gap-2 mb-2">
                        <button
                          onClick={() => setEditingMode("manual")}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all",
                            editingMode === "manual" ? "bg-indigo-600 text-white" : "bg-stone-800/50 text-stone-400 hover:text-stone-200"
                          )}
                        >
                          <Pencil className="w-3 h-3" />
                          Ручное изменение
                        </button>
                        <button
                          onClick={() => setEditingMode("ai")}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all",
                            editingMode === "ai" ? "bg-emerald-600 text-white" : "bg-stone-800/50 text-stone-400 hover:text-stone-200"
                          )}
                        >
                          <Wand2 className="w-3 h-3" />
                          AI Редактор
                        </button>
                      </div>

                      {editingMode === "manual" ? (
                        <textarea
                          className="w-full h-40 bg-[#121214] text-stone-200 text-sm p-3 rounded-lg border border-stone-700 focus:outline-none focus:border-indigo-500 resize-y font-serif leading-relaxed"
                          value={editingEntryText}
                          onChange={(e) => setEditingEntryText(e.target.value)}
                        />
                      ) : (
                        <div className="space-y-2">
                          <textarea
                            className="w-full h-24 bg-[#121214] text-stone-200 text-sm p-3 rounded-lg border border-emerald-900/50 focus:outline-none focus:border-emerald-500 resize-y font-sans placeholder:text-stone-600"
                            placeholder="Опишите нейросети, как нужно изменить этот текст (например: 'сделай ответ более грубым', 'убери упоминание о мече', 'пусть персонаж согласится')..."
                            value={aiEditPrompt}
                            onChange={(e) => setAiEditPrompt(e.target.value)}
                            disabled={isAiEditing}
                          />
                          <div className="text-xs text-stone-500 bg-stone-900/50 p-2 rounded border border-stone-800">
                            <strong>Оригинальный текст:</strong> {entry.content.slice(0, 150)}...
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-800/50">
                        <button
                          onClick={() => setEditingEntryIdx(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-800 text-stone-300 hover:bg-stone-700 transition-colors flex items-center gap-1.5"
                          disabled={isAiEditing}
                        >
                          <X className="w-3.5 h-3.5" />
                          Отмена
                        </button>
                        
                        {editingMode === "manual" ? (
                          <button
                            onClick={() => handleSaveEdit(idx)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors flex items-center gap-1.5"
                          >
                            <Save className="w-3.5 h-3.5" />
                            Сохранить
                          </button>
                        ) : (
                          <button
                            onClick={() => handleAiEdit(idx, entry.content)}
                            disabled={isAiEditing || !aiEditPrompt.trim()}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {isAiEditing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                            Сгенерировать
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                  <>
                  {/* Dice Rolls Badges if present */}
                  {entry.hiddenRolls && entry.hiddenRolls.length > 0 && (
                    <div className="mb-3 flex flex-col sm:flex-row sm:items-center gap-2">
                      {entry.hiddenRolls.map((roll, rIdx) => {
                        const isCritSuccess = /критический\s+успех|натуральная\s+20/i.test(roll);
                        const isCritFailure = /критический\s+провал|натуральная\s+1/i.test(roll);
                        const isSuccess = isCritSuccess || /успех/i.test(roll);
                        
                        return (
                          <div 
                            key={rIdx} 
                            className={`px-3 py-1.5 rounded-xl text-xs font-mono flex items-center gap-2 border transition-all ${
                              isCritSuccess
                                ? "bg-emerald-950/80 border-emerald-500/80 text-emerald-200 shadow-md shadow-emerald-950/50"
                                : isCritFailure
                                  ? "bg-rose-950/90 border-rose-500/80 text-rose-200 shadow-md shadow-rose-950/50"
                                  : isSuccess
                                    ? "bg-emerald-950/40 border-emerald-600/40 text-emerald-300"
                                    : "bg-rose-950/40 border-rose-700/40 text-rose-300"
                            }`}
                          >
                            <Dices className={`w-4 h-4 shrink-0 ${isCritSuccess ? "text-emerald-300 animate-pulse" : isCritFailure ? "text-rose-400" : isSuccess ? "text-emerald-400" : "text-rose-400"}`} />
                            <span className="font-semibold tracking-wide">{roll}</span>
                            <span className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md ${
                              isSuccess ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                            }`}>
                              {isSuccess ? "Влияет: Успех" : "Влияет: Провал"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Narrative Body with Interactive Glossary & Highlights */}
                  {isPlayer ? (
                    <div className="font-serif text-sm md:text-base leading-relaxed text-stone-200 whitespace-pre-line">
                      {entry.content}
                    </div>
                  ) : isSystem ? (
                    <div className="text-stone-300">
                      <HighlightedText 
                        text={entry.content} 
                        gameState={gameState} 
                        onInspectNpc={(npcId) => {
                          if (gameState.characters[npcId]) setSelectedNpcId(npcId);
                        }}
                        onInspectLocation={() => setShowMapModal(true)}
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Main Narrative Content (Filtered against literal false/true garbage) */}
                      {(() => {
                        const isBadText = (str?: string) => {
                          if (!str || typeof str !== "string") return true;
                          const l = str.trim().toLowerCase();
                          return ["false", "true", "null", "undefined", "none", "n/a"].includes(l);
                        };
                        const narrativeText = !isBadText(entry.content) 
                          ? entry.content 
                          : (!isBadText(entry.rawAiResponse?.narrative) ? entry.rawAiResponse?.narrative : "");
                        
                        if (!narrativeText) return null;

                        return (
                          <div className="font-serif text-sm md:text-base leading-relaxed text-stone-200">
                            <HighlightedText 
                              text={narrativeText} 
                              gameState={gameState} 
                              onInspectNpc={(npcId) => {
                                if (gameState.characters[npcId]) setSelectedNpcId(npcId);
                              }}
                              onInspectLocation={() => setShowMapModal(true)}
                            />
                          </div>
                        );
                      })()}

                      {/* Structured Dialogue Blocks (Rendered as Quote Cards if present and valid) */}
                      {entry.narrativeBlocks && entry.narrativeBlocks.filter(b => b.type === "dialogue" && b.text && !["false", "true", "null", "undefined"].includes(String(b.text).trim().toLowerCase())).length > 0 && (
                        <div className="space-y-2 mt-2 pt-2 border-t border-indigo-900/40 font-serif text-sm md:text-base leading-relaxed">
                          {entry.narrativeBlocks.filter(b => b.type === "dialogue" && b.text && !["false", "true", "null", "undefined"].includes(String(b.text).trim().toLowerCase())).map((block, bIdx) => {
                            const speaker = block.speakerId ? gameState.characters[block.speakerId] : null;
                            const sName = speaker?.name || block.speakerName || "Персонаж";
                            return (
                              <div key={bIdx} className="bg-indigo-950/30 border-l-2 border-indigo-400 pl-3 py-1.5 rounded-r-lg">
                                <span className="font-bold text-indigo-300">{sName}: </span>
                                <span className="italic text-indigo-100">"{block.text}"</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      
                      {entry.npcAutonomousActions && entry.npcAutonomousActions.length > 0 && (
                        <div className="mt-4 p-3 bg-stone-900/50 border border-stone-800/80 rounded-xl space-y-2 animate-in fade-in slide-in-from-bottom-2 duration-500">
                          <div className="text-[10px] uppercase font-bold text-stone-500 mb-2 flex items-center gap-1.5">
                            <Activity className="w-3 h-3 text-stone-400" />
                            В это время в мире...
                          </div>
                          {entry.npcAutonomousActions.map((act, actIdx) => {
                            const npc = gameState.characters[act.npcId];
                            const npcName = npc ? npc.name : act.npcId;
                            return (
                              <div key={actIdx} className="text-xs text-stone-400 font-serif border-l-2 border-stone-700 pl-2">
                                <span className="font-semibold text-stone-300">{npcName}</span>: {act.actionTaken} — <span className="italic">{act.outcome}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {entry.stateBadges && entry.stateBadges.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-stone-800/60 animate-in fade-in slide-in-from-bottom-1 duration-300">
                          {entry.stateBadges.map((badge, bIdx) => {
                            const isNegative = badge.type === "hp_loss" || badge.type === "mana_loss" || badge.type === "stamina_loss" || badge.type === "gold_loss" || badge.type === "item_loss" || badge.type === "quest_failed";
                            const isPositive = badge.type === "hp_gain" || badge.type === "mana_gain" || badge.type === "stamina_gain" || badge.type === "gold_gain" || badge.type === "item_gain" || badge.type === "quest_completed";
                            const isLocation = badge.type === "location_move";
                            const isStatus = badge.type === "status_gain" || badge.type === "status_loss";
                            
                            return (
                              <div
                                key={bIdx}
                                className={cn(
                                  "px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-sm border transition-all",
                                  isNegative && "bg-rose-950/40 border-rose-800/50 text-rose-300",
                                  isPositive && "bg-emerald-950/40 border-emerald-800/50 text-emerald-300",
                                  isLocation && "bg-amber-950/40 border-amber-800/50 text-amber-300",
                                  isStatus && "bg-purple-950/40 border-purple-800/50 text-purple-300",
                                  !isNegative && !isPositive && !isLocation && !isStatus && "bg-stone-900/60 border-stone-700/50 text-stone-300"
                                )}
                              >
                                {badge.type === "hp_loss" && <HeartCrack className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                                {badge.type === "hp_gain" && <Heart className="w-3.5 h-3.5 text-emerald-400 shrink-0 fill-emerald-400/20" />}
                                {(badge.type === "mana_gain" || badge.type === "mana_loss") && <Zap className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                                {(badge.type === "stamina_gain" || badge.type === "stamina_loss") && <Activity className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                {(badge.type === "gold_gain" || badge.type === "gold_loss") && <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                {badge.type === "item_gain" && <PackagePlus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                                {badge.type === "item_loss" && <PackageMinus className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                                {badge.type === "location_move" && <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                {badge.type === "status_gain" && <AlertCircle className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
                                {badge.type === "status_loss" && <CheckCircle2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
                                
                                <span>{badge.label}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {entry.callToAction && (
                        <div className="mt-4 p-3 bg-indigo-950/30 border border-indigo-500/30 rounded-xl animate-in fade-in slide-in-from-bottom-2 duration-500">
                          <div className="text-[10px] uppercase font-bold text-indigo-400 mb-1 flex items-center gap-1.5">
                            <Sparkles className="w-3 h-3" />
                            Ваш ход / Реакция:
                          </div>
                          <div className="text-sm md:text-base font-serif font-bold text-white leading-relaxed">
                            {entry.callToAction}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  </>
                  )}
                </div>
              );
            })}

            {isProcessing && (
              <div className="bg-[#121214] border border-stone-800 p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-stone-400 text-sm animate-pulse">
                <div className="flex items-center gap-3">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-400 shrink-0" />
                  <span className="font-serif italic">Нейросеть рассчитывает последствия и сплетает сюжет...</span>
                </div>
                <div className="flex items-center gap-2 bg-indigo-950/40 border border-indigo-500/20 px-3 py-1.5 rounded-lg text-indigo-300 text-xs font-mono self-start sm:self-auto shrink-0">
                  <Activity className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                  <span>Генерация: <strong className="text-white font-bold">{generatedTokens}</strong> токенов</span>
                </div>
              </div>
            )}

            {enrichingEntity && (
              <div className="mx-auto my-2 flex items-center justify-center gap-2 bg-[#121214]/60 border border-stone-800/80 px-4 py-2 rounded-full text-stone-300 text-xs shadow-sm w-fit animate-pulse">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400 animate-pulse shrink-0" />
                <span className="font-serif italic text-stone-400">
                  Достройка летописи: описываем <strong className="text-stone-200">{enrichingEntity.name}</strong> ({enrichingEntity.type === "character" ? "персонаж" : enrichingEntity.type === "faction" ? "фракция" : "локация"})...
                </span>
              </div>
            )}

            <div ref={storyEndRef} />
          </div>

          {/* Location Transition Proposal Alert & Quest Offer Banner */}
          <div className="px-4 pt-3 bg-[#0c0d11] shrink-0 space-y-2.5">
            <LocationTransitionAlert />
            <QuestOfferAlert
              onOpenJournal={(qId) => {
                setJournalInitialQuestId(qId);
                setShowQuestJournalModal(true);
              }}
            />
          </div>

          {/* Contextual Suggestion Pills */}
          {suggestedActions.length > 0 && !isProcessing && (
            <div className="px-4 py-2 bg-[#0E0E10] border-t border-stone-800/60 flex items-center gap-2 overflow-x-auto shrink-0 scrollbar-hide">
              <span className="text-[10px] uppercase font-bold text-stone-500 tracking-wider shrink-0">
                Идеи:
              </span>
              {suggestedActions.map((suggestion, sIdx) => (
                <button
                  key={sIdx}
                  onClick={() => handleExecuteAction(suggestion)}
                  className="px-3 py-1 bg-indigo-950/20 hover:bg-indigo-900/40 border border-indigo-800/40 hover:border-indigo-500/60 rounded-full text-xs text-indigo-200 hover:text-white transition-all whitespace-nowrap shrink-0 shadow-sm"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          {/* Action Input Bar */}
          <div className="p-4 bg-[#121214] border-t border-stone-800/80 shrink-0">
            {gameState.isGameOver ? (
              <div className="flex flex-col items-center gap-4 py-4 animate-in fade-in zoom-in duration-700">
                <div className="flex items-center gap-2 text-rose-500 font-serif font-bold text-xl uppercase tracking-widest">
                  <Skull className="w-6 h-6" />
                  Финал Истории
                </div>
                <p className="text-stone-400 text-sm text-center max-w-md font-serif italic">
                  {gameState.gameOverReason || "Ваше путешествие подошло к логическому концу."}
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => onNavigate("menu")}
                    className="px-6 py-2 bg-[#18181C] hover:bg-stone-800 border border-stone-800 rounded-xl text-xs font-semibold text-stone-300 transition-all"
                  >
                    В Главное Меню
                  </button>
                  <button
                    onClick={() => setShowSaveModal(true)}
                    className="px-6 py-2 bg-indigo-900/40 hover:bg-indigo-900/60 border border-indigo-700/50 rounded-xl text-xs font-semibold text-indigo-200 transition-all"
                  >
                    Загрузить сохранение
                  </button>
                </div>
              </div>
            ) : (
              <div>
                {isGagged && (
                  <div className="mb-2 px-3 py-1.5 rounded-xl bg-amber-950/40 border border-amber-600/40 text-amber-200 text-xs flex items-center gap-2 animate-fadeIn">
                    <VolumeX className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Повязка на рту: слова звучат как мычание. Описания действий пишите в **...** или (...)</span>
                  </div>
                )}
                <form onSubmit={handleFormSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={inputAction}
                    onChange={(e) => setInputAction(e.target.value)}
                    disabled={isProcessing}
                    placeholder={
                      isGagged
                        ? "Рот завязан... Прямая речь звучит как мычание. Действия пишите в ** или ()..."
                        : "Что вы хотите сделать? (например: 'Осмотреть сундук', 'Спросить трактирщика о карте')..."
                    }
                    className="flex-1 bg-[#18181C] border border-stone-800 rounded-xl px-4 py-3 text-sm text-white placeholder-stone-600 outline-none focus:border-indigo-500/50 transition-all font-serif"
                  />
                  
                  {(gameState?.history?.some(h => h.role === "player") ?? false) && (
                    <button
                      type="button"
                      onClick={handleRegenerate}
                      disabled={isProcessing}
                      className="px-3.5 bg-stone-800/60 hover:bg-stone-800 border border-stone-700/50 disabled:opacity-50 text-stone-300 rounded-xl flex items-center justify-center transition-all hover:text-white shrink-0"
                      title="Перегенерировать ответ / Повторить последнее действие"
                    >
                      {isProcessing ? (
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                      ) : (
                        <RotateCcw className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={isProcessing || !inputAction.trim()}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-sm font-medium flex items-center gap-2 transition-colors shadow-lg shadow-indigo-600/20 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Действовать</span>
                  </button>
                </form>
              </div>
            )}
          </div>

        </main>

        {/* Right Column: Player Sheet, Stats, Statuses & Inventory */}
        <aside className={cn(
          "w-72 lg:w-80 border-l border-stone-800/80 bg-[#0E0E10] flex flex-col overflow-hidden shrink-0 z-20 transition-all duration-200",
          mobileDrawer === "hero" ? "absolute inset-y-0 right-0 w-full sm:w-80 shadow-2xl bg-[#101013]" : "hidden xl:flex"
        )}>
          
          {/* Hero Header Card (Clickable to open full sheet) */}
          <div 
            onClick={() => openPlayerSheet("profile")}
            className="p-4 border-b border-stone-800 bg-[#141417] space-y-3 cursor-pointer hover:bg-[#18181E] transition-colors group"
            title="Нажмите, чтобы открыть подробное окно персонажа"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-950/60 border border-indigo-800/40 flex items-center justify-center text-indigo-400 font-serif font-bold text-lg group-hover:scale-105 transition-transform">
                  {player.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-serif font-bold text-white text-sm">{player.name}</h3>
                    <Maximize2 className="w-3 h-3 text-stone-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  {player.faction && (
                    <div className="text-[10px] text-stone-500">{player.faction}</div>
                  )}
                </div>
              </div>
            </div>

            {/* Health Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-stone-400 flex items-center gap-1">
                  <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                  Здоровье
                </span>
                <span className="text-stone-200">{playerHp} / {playerMaxHp}</span>
              </div>
              <div className="w-full bg-stone-900 rounded-full h-2 overflow-hidden border border-stone-800">
                <div 
                  className={cn(
                    "h-full transition-all duration-300",
                    hpPercent > 50 ? "bg-emerald-500" : hpPercent > 20 ? "bg-amber-500" : "bg-rose-600"
                  )}
                  style={{ width: `${hpPercent}%` }}
                />
              </div>
            </div>

            {/* Active Statuses */}
            {player.statuses && player.statuses.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {player.statuses.map((st, sIdx) => (
                  <span key={sIdx} className="text-[10px] px-2 py-0.5 bg-stone-900 border border-stone-800 text-stone-300 rounded-md">
                    {st}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Tabs for Right Pane */}
          <div className="flex border-b border-stone-800 bg-[#121214]">
            <button
              onClick={() => setActiveTab("inventory")}
              className={cn(
                "flex-1 py-2.5 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors",
                activeTab === "inventory" ? "border-indigo-500 text-indigo-400 bg-indigo-950/10" : "border-transparent text-stone-400 hover:text-stone-200"
              )}
            >
              Вещи ({inventory.length})
            </button>
            <button
              onClick={() => setActiveTab("equipment")}
              className={cn(
                "flex-1 py-2.5 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors",
                activeTab === "equipment" ? "border-indigo-500 text-indigo-400 bg-indigo-950/10" : "border-transparent text-stone-400 hover:text-stone-200"
              )}
            >
              Кукла
            </button>
            <button
              onClick={() => setActiveTab("hero")}
              className={cn(
                "flex-1 py-2.5 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors",
                activeTab === "hero" ? "border-indigo-500 text-indigo-400 bg-indigo-950/10" : "border-transparent text-stone-400 hover:text-stone-200"
              )}
            >
              Анкета
            </button>
            <button
              onClick={() => setActiveTab("stats")}
              className={cn(
                "flex-1 py-2.5 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors",
                activeTab === "stats" ? "border-indigo-500 text-indigo-400 bg-indigo-950/10" : "border-transparent text-stone-400 hover:text-stone-200"
              )}
            >
              D20
            </button>
          </div>

          {/* Right Pane Body */}
          <div className="flex-1 overflow-y-auto p-4">
            
            {activeTab === "inventory" && (
              <div className="space-y-3">
                <WalletDisplay
                  gameState={gameState}
                  onOpenEconomyDashboard={() => setShowEconomyModal(true)}
                  onOpenWalletModal={() => setShowWalletModal(true)}
                />

                <div className="flex justify-between items-center pb-1 pt-1">
                  <span className="text-[10px] uppercase font-bold text-stone-500 tracking-wider">Инвентарь</span>
                  <button 
                    onClick={() => openPlayerSheet("inventory")} 
                    className="text-[10px] text-indigo-400 hover:underline"
                  >
                    Развернуть всё
                  </button>
                </div>
                {inventory.length === 0 ? (
                  <p className="text-xs text-stone-600 italic text-center py-8">
                    Инвентарь пуст. Ищите предметы в локациях.
                  </p>
                ) : (
                  inventory.map((item) => {
                    const isEq = Object.values(player.equipment || {}).includes(item.id);
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedItem(item)}
                        className="p-3 rounded-xl bg-[#161619] hover:bg-[#1C1C20] border border-stone-800 hover:border-indigo-500/40 transition-all cursor-pointer flex items-center justify-between group gap-2"
                      >
                        <div className="min-w-0 pr-1 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                            <span className="font-medium text-xs text-stone-200 group-hover:text-white break-words leading-snug">
                              {item.name}
                            </span>
                            {isEq && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-indigo-950 border border-indigo-800 text-indigo-300 rounded font-medium shrink-0">
                                Надето
                              </span>
                            )}
                            {item.quantity && item.quantity > 1 && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-stone-800 text-stone-300 rounded font-mono shrink-0">
                                x{item.quantity}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-stone-500 capitalize">{item.type}</div>
                        </div>
                        <Package className="w-3.5 h-3.5 text-stone-600 group-hover:text-indigo-400 shrink-0" />
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === "equipment" && (
              <div className="space-y-2.5">
                {[
                  { slot: "head", label: "Голова (Шлем / Капюшон)", item: equipped.head },
                  { slot: "cloak", label: "Плащ / Накидка", item: equipped.cloak },
                  { slot: "chest", label: "Тело (Доспех / Одеяние)", item: equipped.chest },
                  { slot: "legs", label: "Ноги (Штаны / Поножи)", item: equipped.legs },
                  { slot: "feet", label: "Обувь (Сапоги / Ботфорты)", item: equipped.feet },
                  { slot: "mainHand", label: "Главная рука (Оружие)", item: equipped.mainHand },
                  { slot: "offHand", label: "Вторая рука (Щит / Магия)", item: equipped.offHand },
                  { slot: "accessory", label: "Аксессуар (Амулет / Кольцо)", item: equipped.accessory },
                ].map(({ slot, label, item }) => (
                  <div
                    key={slot}
                    onClick={() => item && setSelectedItem(item)}
                    className={cn(
                      "p-3 rounded-xl border transition-all text-xs",
                      item 
                        ? "bg-[#18181C] border-stone-700 hover:border-indigo-500/40 cursor-pointer" 
                        : "bg-[#121214] border-stone-800/60 opacity-60"
                    )}
                  >
                    <div className="text-[10px] text-stone-500 uppercase font-semibold">{label}</div>
                    <div className="font-medium text-xs text-stone-200 mt-1 flex items-start justify-between gap-2">
                      <span className="break-words leading-snug">{item ? item.name : "Пусто"}</span>
                      {item && <Shield className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "hero" && (
              <div className="space-y-4 text-xs">
                {player.appearance && (
                  <div>
                    <div className="font-semibold text-stone-400 mb-1 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-indigo-400" />
                      Внешность:
                    </div>
                    <p className="text-stone-300 leading-relaxed font-serif bg-[#161619] p-3 rounded-xl border border-stone-800">
                      {player.appearance}
                    </p>
                  </div>
                )}

                {player.booruTags && (
                  <div>
                    <div className="font-semibold text-stone-400 mb-1 flex items-center gap-1 text-[11px]">
                      <Tag className="w-3 h-3 text-indigo-400" />
                      Теги внешности:
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {player.booruTags.split(",").map((tag, tIdx) => (
                        <span key={tIdx} className="text-[10px] px-2 py-0.5 bg-[#161619] border border-stone-800 text-indigo-300 rounded font-mono">
                          {tag.trim()}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {player.description && (
                  <div>
                    <div className="font-semibold text-stone-400 mb-1">Биография и навыки:</div>
                    <p className="text-stone-300 leading-relaxed font-serif bg-[#161619] p-3 rounded-xl border border-stone-800">
                      {player.description}
                    </p>
                  </div>
                )}

                <button
                  onClick={() => openPlayerSheet("profile")}
                  className="w-full py-2.5 bg-indigo-950/40 hover:bg-indigo-900/60 border border-indigo-700/50 rounded-xl text-xs font-semibold text-indigo-200 text-center transition-colors"
                >
                  Открыть полную анкету в окне
                </button>
              </div>
            )}

            {activeTab === "stats" && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  {player.stats && Object.entries(player.stats).map(([k, v]) => {
                    const mod = Math.floor((v - 10) / 2);
                    const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
                    return (
                      <div key={k} className="p-2.5 bg-[#161619] border border-stone-800 rounded-xl flex flex-col justify-between">
                        <div className="flex justify-between text-[10px] text-stone-400 uppercase font-semibold">
                          <span>{k}</span>
                          <span className="text-indigo-400">{modStr}</span>
                        </div>
                        <div className="text-lg font-bold text-white font-mono mt-1">{v}</div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-3 rounded-xl bg-indigo-950/20 border border-indigo-800/30 text-[11px] text-stone-400 leading-relaxed">
                  Проверки совершаются по формуле D20 + модификатор характеристики vs сложность (DC).
                </div>
              </div>
            )}

          </div>

        </aside>

      </div>

      {/* Modals */}
      {showPlayerSheetModal && (
        <PlayerSheetModal
          player={player}
          inventory={inventory}
          equipped={equipped}
          initialTab={playerSheetInitialTab}
          gameState={gameState}
          onOpenEconomyDashboard={() => setShowEconomyModal(true)}
          onOpenWalletModal={() => setShowWalletModal(true)}
          onItemSelect={(item) => setSelectedItem(item)}
          onToggleEquip={(itemId) => onToggleEquip(itemId)}
          onDropItem={(itemId) => onDropItem(itemId)}
          onClose={() => setShowPlayerSheetModal(false)}
        />
      )}

      {showLoreModal && (
        <WorldLoreModal
          lore={gameState.lore}
          worldContext={gameState.worldContext}
          worldDate={worldDate}
          gameState={gameState}
          onClose={() => setShowLoreModal(false)}
          onOpenRelationalWiki={() => {
            setShowLoreModal(false);
            setWikiInitialEntityId("node_world_root");
            setShowWikiModal(true);
          }}
          onOpenQuestJournal={(questId) => {
            setShowLoreModal(false);
            setJournalInitialQuestId(questId);
            setShowQuestJournalModal(true);
          }}
        />
      )}

      {showQuestJournalModal && (
        <QuestJournalModal
          initialQuestId={journalInitialQuestId}
          onClose={() => setShowQuestJournalModal(false)}
        />
      )}

      {showWikiModal && (
        <RelationalWikiModal
          gameState={gameState}
          initialEntityId={wikiInitialEntityId}
          onClose={() => setShowWikiModal(false)}
          onInspectLocation={(locId) => {
            onTravel(locId);
          }}
          onInspectNpc={(npcId) => {
            if (gameState.characters[npcId]) {
              setSelectedNpcId(npcId);
            }
          }}
          onInspectItem={(item) => setSelectedItem(item)}
        />
      )}

      {showTasksModal && (
        <TaskManagerModal
          onClose={() => setShowTasksModal(false)}
        />
      )}

      {showMapModal && (
        <MiniMapModal
          locations={gameState.locations}
          characters={gameState.characters}
          currentLocationId={curLoc.id}
          isBlindfolded={isBlindfolded}
          onTravel={(locId) => {
            onTravel(locId);
          }}
          onClose={() => setShowMapModal(false)}
        />
      )}

      {showSaveModal && (
        <SaveLoadModal
          gameState={gameState}
          onLoadGame={(loaded) => setGameState(loaded)}
          onClose={() => setShowSaveModal(false)}
        />
      )}

      {selectedItem && (
        <ItemActionModal
          item={selectedItem}
          isEquipped={Object.values(player.equipment || {}).includes(selectedItem.id)}
          onUseItem={handleItemUse}
          onToggleEquip={(i) => onToggleEquip(i.id)}
          onDropItem={(i) => onDropItem(i.id)}
          onClose={() => setSelectedItem(null)}
        />
      )}

      {selectedNpc && (
        <NPCInteractModal
          character={selectedNpc}
          onTalk={handleNpcTalk}
          onToggleParty={(c) => {
            onToggleCompanion(c.id);
          }}
          onOpenShop={handleOpenShop}
          onClose={() => setSelectedNpcId(null)}
        />
      )}

      {showMerchantModal && (
        <MerchantModal
          shopId={activeShopId || Object.keys(gameState.economy?.shops || {})[0]}
          onClose={() => {
            setShowMerchantModal(false);
            setActiveShopId(null);
          }}
          onOpenEconomyDashboard={() => {
            setShowMerchantModal(false);
            setShowEconomyModal(true);
          }}
        />
      )}

      {showEconomyModal && (
        <EconomyDashboardModal
          onClose={() => setShowEconomyModal(false)}
          onOpenShop={(shopId) => {
            setShowEconomyModal(false);
            handleOpenShop(shopId);
          }}
        />
      )}

      {showWalletModal && (
        <WalletModal
          gameState={gameState}
          onClose={() => setShowWalletModal(false)}
          onOpenEconomyDashboard={() => {
            setShowWalletModal(false);
            setShowEconomyModal(true);
          }}
          onOpenShop={(shopId) => {
            setShowWalletModal(false);
            handleOpenShop(shopId);
          }}
          onOpenRelationalEntity={(entityId) => {
            setShowWalletModal(false);
            setWikiInitialEntityId(entityId);
            setShowWikiModal(true);
          }}
        />
      )}

      {/* Hero Death & D&D Respawn Modal */}
      {(playerHp <= 0 || player.isAlive === false) && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-[#121215] border border-red-900/60 rounded-2xl w-full max-w-md p-6 shadow-2xl text-stone-200 space-y-5">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-full bg-red-950/80 border border-red-700/60 flex items-center justify-center mx-auto text-red-400">
                <Skull className="w-8 h-8 animate-pulse" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-red-400">Герой Пал в Бою!</h2>
              <p className="text-xs text-stone-400 leading-relaxed font-serif">
                {player.name} пал смертью храбрых. По законам D&D и живых миров, мир «{gameState.lore.worldName || "Этого Мира"}» продолжает развиваться без вас.
                Вы можете сотворить нового героя и вступить в тот же живущий мир!
              </p>
            </div>

            <form 
              onSubmit={(e) => {
                e.preventDefault();
                onRespawnHero({
                  name: newHeroName.trim() || "Странник",
                  race: newHeroRace,
                  archetype: newHeroArchetype,
                  description: newHeroDesc.trim() || `Новый преемник, прибывший после гибели ${player.name}.`
                });
                setNewHeroName("");
                setNewHeroDesc("");
              }}
              className="space-y-3.5 pt-3 border-t border-stone-800"
            >
              <div>
                <label className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">
                  Имя Нового Героя:
                </label>
                <input
                  type="text"
                  required
                  value={newHeroName}
                  onChange={(e) => setNewHeroName(e.target.value)}
                  placeholder="Например: Вальдемар Изгнанник"
                  className="w-full mt-1 bg-[#18181C] border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-stone-600 outline-none focus:border-red-500/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">
                    Раса / Наследие:
                  </label>
                  <input
                    type="text"
                    value={newHeroRace}
                    onChange={(e) => setNewHeroRace(e.target.value)}
                    placeholder="Человек, Эльф..."
                    className="w-full mt-1 bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500/50"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">
                    Класс / Архетип:
                  </label>
                  <input
                    type="text"
                    value={newHeroArchetype}
                    onChange={(e) => setNewHeroArchetype(e.target.value)}
                    placeholder="Воин, Маг..."
                    className="w-full mt-1 bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500/50"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">
                  Предыстория и появление:
                </label>
                <textarea
                  rows={2}
                  value={newHeroDesc}
                  onChange={(e) => setNewHeroDesc(e.target.value)}
                  placeholder="Прибыл в город в поисках приключений и разгадок..."
                  className="w-full mt-1 bg-[#18181C] border border-stone-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-stone-600 outline-none focus:border-red-500/50 resize-none font-serif"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-red-700 hover:bg-red-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-red-950/50"
              >
                <UserPlus className="w-4 h-4" />
                Воплотить Нового Героя в Этом Мире
              </button>
            </form>
          </div>
        </div>
      )}

      {/* AI Response Inspector Modal */}
      <AiResponseInspectorModal
        isOpen={!!inspectingEntry}
        onClose={() => setInspectingEntry(null)}
        entry={inspectingEntry}
      />

    </div>
  );
}
