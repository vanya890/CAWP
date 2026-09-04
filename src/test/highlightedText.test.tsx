import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import React from "react";
import HighlightedText from "../components/HighlightedText";
import { GameState } from "../types/game";

const mockGameState: GameState = {
  player: {
    id: "player",
    name: "Элиас",
    appearance: "Высокий воин в плаще",
    description: "Наемник",
    stats: { hp: 100, maxHp: 100 },
    statuses: [],
    locationId: "loc_1",
    contextMemory: ""
  },
  locations: {
    loc_1: { id: "loc_1", name: "Таверна 'Пьяный Грифон'", description: "", connections: [] }
  },
  characters: {
    npc_elrond: {
      id: "npc_elrond",
      name: "Элронд",
      description: "Мудрый эльф",
      stats: { hp: 50 },
      statuses: [],
      contextMemory: "",
      locationId: "loc_1"
    }
  },
  items: {},
  lore: {
    id: "lore_main",
    history: "",
    preHistory: "",
    lore: "",
    factions: {},
    quests: [],
    characterRelations: ""
  },
  worldContext: "",
  history: []
};

describe("HighlightedText & Quest Notification Formatting", () => {
  it("formats quest decline notification without exposing raw ** characters", () => {
    const rawText = "🚫 **[Задание отклонено: Шепот катакомб]**\nВы решили не браться за это поручение.";
    const { container } = render(
      <HighlightedText text={rawText} gameState={mockGameState} />
    );

    // Verify raw ** are not displayed anywhere in text
    expect(container.textContent).not.toContain("**");

    // Verify bold element is created
    const strongEl = container.querySelector("strong");
    expect(strongEl).not.toBeNull();
    expect(strongEl?.textContent).toContain("Задание отклонено: Шепот катакомб");

    // Verify full readable content is intact
    expect(container.textContent).toContain("🚫");
    expect(container.textContent).toContain("Задание отклонено: Шепот катакомб");
    expect(container.textContent).toContain("Вы решили не браться за это поручение.");
  });

  it("formats quest accept notification cleanly without brackets or asterisks", () => {
    const rawText = "⚔️ **Задание принято: Шепот катакомб**\n*Текущая цель:* Спуститься в крипту";
    const { container } = render(
      <HighlightedText text={rawText} gameState={mockGameState} />
    );

    expect(container.textContent).not.toContain("**");
    expect(container.textContent).not.toContain("*Текущая цель:*");

    const strongEl = container.querySelector("strong");
    expect(strongEl?.textContent).toBe("Задание принято: Шепот катакомб");

    const emEl = container.querySelector("em");
    expect(emEl?.textContent).toBe("Текущая цель:");
  });

  it("formats bold markdown in the middle of a sentence", () => {
    const rawText = "Вы увидели **огромного дракона** в грозовом небе.";
    const { container } = render(
      <HighlightedText text={rawText} gameState={mockGameState} />
    );

    expect(container.textContent).not.toContain("**");
    const strongEl = container.querySelector("strong");
    expect(strongEl?.textContent).toBe("огромного дракона");
  });

  it("highlights entities correctly even when embedded inside bold text", () => {
    const rawText = "Вам помогает **великий маг Элронд**.";
    const { container } = render(
      <HighlightedText text={rawText} gameState={mockGameState} />
    );

    expect(container.textContent).not.toContain("**");
    const strongEl = container.querySelector("strong");
    expect(strongEl?.textContent).toContain("Элронд");
  });

  it("renders dice roll badges properly without interfering with markdown", () => {
    const rawText = "[D20: 18 (Успех)] **Критический удар!** Нанесено 35 урона.";
    const { container } = render(
      <HighlightedText text={rawText} gameState={mockGameState} />
    );

    expect(container.textContent).not.toContain("**");
    expect(container.textContent).toContain("[D20: 18 (Успех)]");

    const strongEl = container.querySelector("strong");
    expect(strongEl?.textContent).toBe("Критический удар!");
  });
});
