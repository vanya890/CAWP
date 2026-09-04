/**
 * Relational Quest Management Module (Skyrim-style Quest Architecture)
 * 
 * Provides strict stage-based quest progression, journal chronicles, objective tracking,
 * canonical de-duplication, and explicit player offer / accept / decline workflows.
 */

import { GameState, Quest, QuestStage, QuestObjective, QuestReward, WorldDate } from "../types/game";
import { logger } from "../utils/logger";

/**
 * Normalizes an arbitrary string or raw ID into a canonical quest ID.
 */
export function normalizeQuestId(rawId: string): string {
  if (!rawId || typeof rawId !== "string") return "quest_unnamed";
  const clean = rawId
    .trim()
    .toLowerCase()
    .replace(/^quest_/, "")
    .replace(/[^a-z0-9а-яё_]/gi, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return `quest_${clean || "task"}`;
}

/**
 * Formats a WorldDate object into a readable journal timestamp.
 */
export function formatWorldDateString(date?: WorldDate): string {
  if (!date) return "";
  return `${date.day} ${date.monthName || "Месяца"}, ${date.year} г. (${date.era || "Новая Эра"}), ${date.timeOfDay || "День"}`;
}

/**
 * Normalizes a raw Quest object, ensuring all Skyrim-style fields (stages, objectives, category)
 * are populated and structurally sound without losing data.
 */
export function normalizeQuest(raw: any, defaultStatus: Quest["status"] = "offered"): Quest {
  if (!raw || typeof raw !== "object") {
    return {
      id: "quest_unnamed",
      title: "Неизвестное задание",
      description: "Нет подробностей.",
      type: "side",
      category: "side",
      status: defaultStatus,
      currentStage: 10,
      stages: [
        {
          stageId: 10,
          journalEntry: "Я узнал о некоем деле, требующем внимания.",
          objective: "Выяснить подробности.",
          isCompleted: false
        }
      ],
      objectives: [
        {
          id: "obj_init",
          text: "Выяснить подробности.",
          isCompleted: false
        }
      ]
    };
  }

  const rawId = String(raw.id || raw.questId || raw.title || "quest_task");
  const id = normalizeQuestId(rawId);
  const title = String(raw.title || raw.name || "Безымянное задание").trim();
  const description = String(raw.description || raw.summary || "Описание задания отсутствует.").trim();

  // Determine Category & Type
  let category: Quest["category"] = "side";
  if (raw.category && ["main", "faction", "side", "bounty", "misc", "daedric"].includes(raw.category)) {
    category = raw.category;
  } else if (raw.type === "main" || raw.isMain) {
    category = "main";
  }

  const type: Quest["type"] = category === "main" ? "main" : "side";

  // Determine Status
  let status: Quest["status"] = defaultStatus;
  if (raw.status && ["offered", "active", "completed", "failed", "declined"].includes(raw.status)) {
    status = raw.status;
  }

  // Current Stage
  const currentStage: number | string = raw.currentStage !== undefined ? raw.currentStage : 10;

  // Stages normalization
  const stages: QuestStage[] = [];
  if (Array.isArray(raw.stages) && raw.stages.length > 0) {
    raw.stages.forEach((st: any, idx: number) => {
      if (st && typeof st === "object") {
        stages.push({
          stageId: st.stageId !== undefined ? st.stageId : (idx + 1) * 10,
          journalEntry: String(st.journalEntry || st.entry || st.description || description).trim(),
          objective: st.objective ? String(st.objective).trim() : undefined,
          isCompleted: Boolean(st.isCompleted),
          dateRecorded: st.dateRecorded ? String(st.dateRecorded) : undefined
        });
      }
    });
  }

  // If no stages provided, build initial Stage 10 from quest description
  if (stages.length === 0) {
    stages.push({
      stageId: 10,
      journalEntry: description,
      objective: raw.objective || description.slice(0, 120),
      isCompleted: status === "completed",
      dateRecorded: raw.offeredAtDate || raw.acceptedAtDate
    });
  }

  // Objectives normalization
  const objectives: QuestObjective[] = [];
  if (Array.isArray(raw.objectives) && raw.objectives.length > 0) {
    raw.objectives.forEach((obj: any, idx: number) => {
      if (obj && typeof obj === "object") {
        objectives.push({
          id: String(obj.id || `obj_${idx + 1}`),
          text: String(obj.text || obj.description || "Выполнить поручение").trim(),
          isCompleted: Boolean(obj.isCompleted || status === "completed"),
          isOptional: Boolean(obj.isOptional),
          targetLocationId: obj.targetLocationId ? String(obj.targetLocationId) : undefined,
          targetNpcId: obj.targetNpcId ? String(obj.targetNpcId) : undefined,
          targetItemId: obj.targetItemId ? String(obj.targetItemId) : undefined
        });
      } else if (typeof obj === "string" && obj.trim()) {
        objectives.push({
          id: `obj_${idx + 1}`,
          text: obj.trim(),
          isCompleted: status === "completed"
        });
      }
    });
  }

  if (objectives.length === 0) {
    objectives.push({
      id: "obj_1",
      text: raw.objective ? String(raw.objective).trim() : description.slice(0, 140),
      isCompleted: status === "completed",
      targetLocationId: raw.targetLocationId || raw.locationId,
      targetNpcId: raw.targetNpcId || raw.giverId,
      targetItemId: raw.targetItemId
    });
  }

  // Structured Rewards
  let rewards: QuestReward | undefined = undefined;
  if (raw.rewards && typeof raw.rewards === "object") {
    rewards = {
      gold: typeof raw.rewards.gold === "number" ? raw.rewards.gold : undefined,
      xp: typeof raw.rewards.xp === "number" ? raw.rewards.xp : undefined,
      items: Array.isArray(raw.rewards.items) ? raw.rewards.items.map(String) : undefined,
      reputation: typeof raw.rewards.reputation === "object" ? { ...raw.rewards.reputation } : undefined,
      description: raw.rewards.description ? String(raw.rewards.description) : undefined
    };
  }

  const rewardSummary = raw.reward || rewards?.description || (rewards?.gold ? `${rewards.gold} золотых` : undefined);

  return {
    id,
    title,
    description,
    type,
    category,
    status,
    currentStage,
    stages,
    objectives,
    giverName: raw.giverName ? String(raw.giverName).trim() : undefined,
    giverId: raw.giverId ? String(raw.giverId).trim() : undefined,
    locationId: raw.locationId ? String(raw.locationId).trim() : undefined,
    targetLocationId: raw.targetLocationId ? String(raw.targetLocationId).trim() : undefined,
    targetNpcId: raw.targetNpcId ? String(raw.targetNpcId).trim() : undefined,
    targetItemId: raw.targetItemId ? String(raw.targetItemId).trim() : undefined,
    factionId: raw.factionId ? String(raw.factionId).trim() : undefined,
    reward: rewardSummary,
    rewards,
    offeredAtDate: raw.offeredAtDate ? String(raw.offeredAtDate) : undefined,
    acceptedAtDate: raw.acceptedAtDate ? String(raw.acceptedAtDate) : undefined,
    completedAtDate: raw.completedAtDate ? String(raw.completedAtDate) : undefined
  };
}

/**
 * Canonical quest resolution against existing game state.
 * Prevents duplicates by matching exact ID, cleaned slug, or normalized title.
 */
export function resolveQuest(state: GameState, questIdOrTitle?: string): Quest | null {
  if (!questIdOrTitle || !state.lore?.quests || !Array.isArray(state.lore.quests)) {
    return null;
  }

  const searchTarget = questIdOrTitle.trim().toLowerCase();
  const searchNormalizedId = normalizeQuestId(questIdOrTitle);
  const searchClean = searchTarget.replace(/^quest_/, "");

  for (const q of state.lore.quests) {
    if (!q || !q.id) continue;
    const qId = q.id.toLowerCase();
    const qClean = qId.replace(/^quest_/, "");
    const qTitle = (q.title || "").toLowerCase().trim();

    if (qId === searchTarget || qId === searchNormalizedId || qClean === searchClean || qTitle === searchTarget) {
      return q;
    }
  }

  return null;
}

/**
 * Reconciles a newly offered quest into the state without creating duplicate copies.
 * If the quest already exists, returns the existing record.
 */
export function reconcileQuestOffer(
  state: GameState, 
  rawOffer: Partial<Quest>, 
  worldDateStr?: string
): { quest: Quest; isNew: boolean } {
  if (!state.lore) {
    state.lore = { id: "lore_main", history: "", preHistory: "", lore: "", factions: {}, characterRelations: "", quests: [] };
  }
  if (!Array.isArray(state.lore.quests)) {
    state.lore.quests = [];
  }

  // Check if an existing quest matches
  const candidateId = rawOffer.id || rawOffer.title || "";
  const existing = resolveQuest(state, candidateId);

  if (existing) {
    // If it already exists and is active/completed, we preserve it and don't re-offer
    return { quest: existing, isNew: false };
  }

  // Create clean new quest in 'offered' status
  const normalized = normalizeQuest({
    ...rawOffer,
    status: "offered",
    offeredAtDate: worldDateStr || formatWorldDateString(state.worldDate || state.lore.currentDate)
  }, "offered");

  state.lore.quests.push(normalized);
  logger.info(`[QUEST] Registered new offered quest: ${normalized.title} (ID: ${normalized.id})`);

  return { quest: normalized, isNew: true };
}

/**
 * Reconciles incoming quest progress / stage updates against existing quests in state.
 */
export function reconcileQuestProgress(
  state: GameState,
  update: Partial<Quest> & { 
    newJournalEntry?: string; 
    completedObjectiveIds?: string[]; 
    newObjectives?: QuestObjective[];
  },
  worldDateStr?: string
): { quest: Quest; statusChanged: boolean; stageAdvanced: boolean; newJournalEntryAdded?: string } | null {
  if (!state.lore) return null;
  if (!Array.isArray(state.lore.quests)) state.lore.quests = [];

  const targetId = update.id || update.title || "";
  let existing = resolveQuest(state, targetId);

  const dateRecorded = worldDateStr || formatWorldDateString(state.worldDate || state.lore.currentDate);

  if (!existing) {
    // If update refers to a new quest that doesn't exist, create it as offered or active if explicit
    const newQ = normalizeQuest({
      ...update,
      status: update.status || "offered",
      offeredAtDate: dateRecorded
    }, update.status || "offered");
    state.lore.quests.push(newQ);
    return { quest: newQ, statusChanged: true, stageAdvanced: true, newJournalEntryAdded: newQ.stages[0]?.journalEntry };
  }

  let statusChanged = false;
  let stageAdvanced = false;
  let newJournalEntryAdded: string | undefined = undefined;

  // Status transition
  if (update.status && update.status !== existing.status) {
    existing.status = update.status;
    statusChanged = true;
    if (update.status === "completed") {
      existing.completedAtDate = dateRecorded;
      // Mark all objectives completed on completion
      existing.objectives.forEach(obj => { obj.isCompleted = true; });
    }
  }

  // Stage Advancement
  if (update.currentStage !== undefined && update.currentStage !== existing.currentStage) {
    existing.currentStage = update.currentStage;
    stageAdvanced = true;
  }

  // Journal Entry logging (Chronicle entry)
  if (update.newJournalEntry && update.newJournalEntry.trim()) {
    const entryText = update.newJournalEntry.trim();
    const existingEntry = existing.stages.find(s => s.journalEntry === entryText);
    if (!existingEntry) {
      existing.stages.push({
        stageId: existing.currentStage,
        journalEntry: entryText,
        objective: existing.objectives.find(o => !o.isCompleted)?.text,
        isCompleted: existing.status === "completed",
        dateRecorded
      });
      newJournalEntryAdded = entryText;
    }
  }

  // Complete specific objective IDs
  if (Array.isArray(update.completedObjectiveIds) && update.completedObjectiveIds.length > 0) {
    const completedSet = new Set(update.completedObjectiveIds);
    existing.objectives.forEach(obj => {
      if (completedSet.has(obj.id)) {
        obj.isCompleted = true;
      }
    });
  }

  // Append new objectives
  if (Array.isArray(update.newObjectives) && update.newObjectives.length > 0) {
    update.newObjectives.forEach(newObj => {
      const alreadyHas = existing.objectives.some(o => o.id === newObj.id || o.text === newObj.text);
      if (!alreadyHas) {
        existing.objectives.push({
          id: newObj.id || `obj_${existing.objectives.length + 1}`,
          text: newObj.text,
          isCompleted: Boolean(newObj.isCompleted),
          isOptional: Boolean(newObj.isOptional),
          targetLocationId: newObj.targetLocationId,
          targetNpcId: newObj.targetNpcId,
          targetItemId: newObj.targetItemId
        });
      }
    });
  }

  // Update reward or title if enriched
  if (update.title && !existing.title) existing.title = update.title;
  if (update.reward && !existing.reward) existing.reward = update.reward;
  if (update.rewards) existing.rewards = { ...existing.rewards, ...update.rewards };

  return { quest: existing, statusChanged, stageAdvanced, newJournalEntryAdded };
}

/**
 * Transitions an offered quest to active status upon player confirmation.
 */
export function acceptQuestInState(state: GameState, questId: string): { state: GameState; quest: Quest | null } {
  const quest = resolveQuest(state, questId);
  if (!quest) return { state, quest: null };

  const dateStr = formatWorldDateString(state.worldDate || state.lore?.currentDate);
  quest.status = "active";
  quest.acceptedAtDate = dateStr;

  // Ensure stage 10 entry exists
  if (quest.stages.length === 0) {
    quest.stages.push({
      stageId: 10,
      journalEntry: quest.description || "Я согласился взяться за это поручение.",
      objective: quest.objectives[0]?.text || quest.description,
      isCompleted: false,
      dateRecorded: dateStr
    });
  }

  logger.info(`[QUEST] Player accepted quest: ${quest.title}`);
  return { state, quest };
}

/**
 * Transitions an offered quest to declined status upon player refusal.
 */
export function declineQuestInState(state: GameState, questId: string): { state: GameState; quest: Quest | null } {
  const quest = resolveQuest(state, questId);
  if (!quest) return { state, quest: null };

  quest.status = "declined";
  logger.info(`[QUEST] Player declined quest: ${quest.title}`);
  return { state, quest };
}

/**
 * Query helper functions for UI and Game Engine
 */
export function getOfferedQuests(state: GameState): Quest[] {
  if (!state.lore?.quests || !Array.isArray(state.lore.quests)) return [];
  return state.lore.quests.filter(q => q && q.status === "offered");
}

export function getActiveQuests(state: GameState): Quest[] {
  if (!state.lore?.quests || !Array.isArray(state.lore.quests)) return [];
  return state.lore.quests.filter(q => q && q.status === "active");
}

export function getCompletedQuests(state: GameState): Quest[] {
  if (!state.lore?.quests || !Array.isArray(state.lore.quests)) return [];
  return state.lore.quests.filter(q => q && q.status === "completed");
}

export function getFailedOrDeclinedQuests(state: GameState): Quest[] {
  if (!state.lore?.quests || !Array.isArray(state.lore.quests)) return [];
  return state.lore.quests.filter(q => q && (q.status === "failed" || q.status === "declined"));
}
