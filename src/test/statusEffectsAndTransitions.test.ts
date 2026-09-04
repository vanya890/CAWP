import { describe, it, expect } from "vitest";
import { 
  getCharacterRestrictions, 
  processSpeechWithRestrictions,
  getCharacterActiveStatusEffects
} from "../core/statusEffects";
import { 
  applyStateChangesToGame, 
  acceptLocationProposalInState, 
  declineLocationProposalInState 
} from "../core/engine";
import { GameState, StatusEffectRestrictions } from "../types/game";

const createMockGameState = (): GameState => ({
  player: {
    id: "player",
    name: "Элиас",
    appearance: "Высокий воин в плаще",
    description: "Наемник",
    stats: { hp: 100, maxHp: 100, stamina: 50, strength: 14 },
    statuses: ["Повязка на глазах", "Кляп во рту"],
    locationId: "loc_tavern",
    contextMemory: "Ищу зацепки",
    equipment: {}
  },
  locations: {
    loc_tavern: {
      id: "loc_tavern",
      name: "Таверна 'Пьяный Грифон'",
      description: "Шумный зал с камином.",
      connections: ["loc_alley"]
    },
    loc_alley: {
      id: "loc_alley",
      name: "Темный переулок",
      description: "Сырой и узкий переулок за таверной.",
      connections: ["loc_tavern"]
    }
  },
  characters: {
    npc_thief: {
      id: "npc_thief",
      name: "Валдис",
      description: "Скрытный вор",
      stats: { hp: 40 },
      statuses: ["В отряде"],
      isCompanion: true,
      contextMemory: "Верный напарник",
      locationId: "loc_tavern"
    }
  },
  items: {},
  lore: {
    id: "lore_main",
    history: "История",
    preHistory: "Предыстория",
    lore: "Лор",
    factions: {},
    quests: [],
    characterRelations: ""
  },
  worldContext: "Весперия",
  history: []
});

const defaultGaggedRestrictions: Required<StatusEffectRestrictions> = {
  canSpeak: false,
  canSee: true,
  canHear: true,
  canMove: true,
  canUseHands: true,
  speechMuffleType: "gagged",
  statModifiers: {}
};

const defaultNormalRestrictions: Required<StatusEffectRestrictions> = {
  canSpeak: true,
  canSee: true,
  canHear: true,
  canMove: true,
  canUseHands: true,
  speechMuffleType: "slurred",
  statModifiers: {}
};

describe("Status Effects & Physical Restrictions (Blindfold & Gag)", () => {
  it("accurately detects sight and speech restrictions for blindfold and gag", () => {
    const state = createMockGameState();
    const restrictions = getCharacterRestrictions(state.player);
    const activeEffects = getCharacterActiveStatusEffects(state.player);

    expect(restrictions.canSee).toBe(false);
    expect(restrictions.canSpeak).toBe(false);
    expect(activeEffects.length).toBeGreaterThan(0);
    expect(activeEffects.some(r => r.id === "blindfolded" || r.name.toLowerCase().includes("глаза"))).toBe(true);
    expect(activeEffects.some(r => r.id === "gagged" || r.name.toLowerCase().includes("кляп"))).toBe(true);
  });

  it("muffles purely spoken dialogue into gurgled sounds when gagged", () => {
    const input = "Отпустите меня немедленно, вы пожалеете!";
    const result = processSpeechWithRestrictions(input, defaultGaggedRestrictions);

    // Muffled speech should replace clear words with muffled sounds
    expect(result.processedText).not.toContain("Отпустите меня");
    expect(result.processedText).toMatch(/м-м|ммрх|у-у|ммм/i);
    expect(result.rollDetails).toBeDefined();
    expect(result.rollDetails?.roll).toBeGreaterThanOrEqual(1);
    expect(result.rollDetails?.roll).toBeLessThanOrEqual(20);
  });

  it("preserves actions inside asterisks and action brackets while muffling speech", () => {
    const input = "**Пытается перерезать веревки о выступ** Помогите мне!";
    const result = processSpeechWithRestrictions(input, defaultGaggedRestrictions);

    // Action inside asterisks must remain intact
    expect(result.processedText).toContain("**Пытается перерезать веревки о выступ**");
    // Spoken dialogue outside must be muffled
    expect(result.processedText).not.toContain("Помогите мне!");
    expect(result.processedText).toMatch(/м-м|ммрх|у-у/i);
  });

  it("preserves actions inside parentheses or slashes while muffling speech", () => {
    const input = "(Осматривает окружение) Кто здесь?";
    const result = processSpeechWithRestrictions(input, defaultGaggedRestrictions);

    expect(result.processedText).toContain("(Осматривает окружение)");
    expect(result.processedText).not.toContain("Кто здесь?");
  });

  it("does not alter speech if character is not gagged", () => {
    const input = "Приветствую, путник!";
    const result = processSpeechWithRestrictions(input, defaultNormalRestrictions);

    expect(result.processedText).toBe("Приветствую, путник!");
    expect(result.rollDetails).toBeUndefined();
  });
});

describe("Location Transition Proposals & Joint Travel", () => {
  it("triggers pendingLocationProposal on voluntary invitation instead of instantly moving", () => {
    const state = createMockGameState();
    const updated = applyStateChangesToGame(state, {
      proposedLocationTransition: {
        targetLocationId: "loc_alley",
        reason: "Валдис зовет отойти в темный переулок для тайного разговора",
        isForced: false,
        accompanyingCharacterIds: ["npc_thief"]
      }
    });

    // Player should NOT have moved yet
    expect(updated.player.locationId).toBe("loc_tavern");
    // Proposal should be pending
    expect(updated.pendingLocationProposal).toBeDefined();
    expect(updated.pendingLocationProposal?.targetLocationId).toBe("loc_alley");
    expect(updated.pendingLocationProposal?.targetLocationName).toBe("Темный переулок");
    expect(updated.pendingLocationProposal?.accompanyingCharacterIds).toContain("npc_thief");
    expect(updated.pendingLocationProposal?.accompanyingCharacterNames).toContain("Валдис");
  });

  it("accepts voluntary location proposal, moves player and all accompanying companions", () => {
    const state = createMockGameState();
    const withProposal = applyStateChangesToGame(state, {
      proposedLocationTransition: {
        targetLocationId: "loc_alley",
        reason: "Валдис зовет отойти в темный переулок",
        isForced: false,
        accompanyingCharacterIds: ["npc_thief"]
      }
    });

    expect(withProposal.player.locationId).toBe("loc_tavern");
    expect(withProposal.characters["npc_thief"].locationId).toBe("loc_tavern");

    // Player accepts the proposal
    const accepted = acceptLocationProposalInState(withProposal);

    // Proposal must be cleared
    expect(accepted.pendingLocationProposal).toBeFalsy();
    // Both player and companion must have transitioned to the target location
    expect(accepted.player.locationId).toBe("loc_alley");
    expect(accepted.characters["npc_thief"].locationId).toBe("loc_alley");
    expect(accepted.locations["loc_alley"].visited).toBe(true);

    // History log must contain travel confirmation
    const lastHistory = accepted.history[accepted.history.length - 1];
    expect(lastHistory.content).toContain("Темный переулок");
    expect(lastHistory.content).toContain("Валдис");
  });

  it("declines voluntary location proposal, leaves player in place and logs decision", () => {
    const state = createMockGameState();
    const withProposal = applyStateChangesToGame(state, {
      proposedLocationTransition: {
        targetLocationId: "loc_alley",
        reason: "Валдис зовет отойти в темный переулок",
        isForced: false,
        accompanyingCharacterIds: ["npc_thief"]
      }
    });

    const declined = declineLocationProposalInState(withProposal);

    // Proposal cleared
    expect(declined.pendingLocationProposal).toBeFalsy();
    // Player remains in tavern
    expect(declined.player.locationId).toBe("loc_tavern");
    expect(declined.characters["npc_thief"].locationId).toBe("loc_tavern");

    // History log notes refusal
    const lastHistory = declined.history[declined.history.length - 1];
    expect(lastHistory.content).toContain("Вы решили остаться");
  });

  it("bypasses confirmation dialog and moves immediately if transition is forced (e.g. captured or teleported)", () => {
    const state = createMockGameState();
    const updated = applyStateChangesToGame(state, {
      proposedLocationTransition: {
        targetLocationId: "loc_alley",
        reason: "Вас оглушили и силой затащили в темный переулок",
        isForced: true,
        accompanyingCharacterIds: []
      }
    });

    // Forced moves bypass pending proposal and move immediately
    expect(updated.pendingLocationProposal).toBeFalsy();
    expect(updated.player.locationId).toBe("loc_alley");
    expect(updated.locations["loc_alley"].visited).toBe(true);
  });
});
