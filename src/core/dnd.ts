/**
 * D&D mechanics utility for calculating checks, modifiers, and rolls.
 */

export interface DiceRollResult {
  dice: string;
  skillName: string;
  naturalRoll: number;
  modifier: number;
  total: number;
  dc: number;
  success: boolean;
  isCriticalSuccess: boolean;
  isCriticalFailure: boolean;
  outcomeText: string;
  formattedString: string;
  systemDirective: string;
}

export function rollD20(
  skillName: string = "Проверка", 
  modifier: number = 0, 
  dc: number = 12
): DiceRollResult {
  const naturalRoll = Math.floor(Math.random() * 20) + 1;
  const total = naturalRoll + modifier;
  const isCriticalSuccess = naturalRoll === 20;
  const isCriticalFailure = naturalRoll === 1;
  const success = isCriticalSuccess || (!isCriticalFailure && total >= dc);
  const outcomeText = isCriticalSuccess 
    ? "Критический Успех!" 
    : isCriticalFailure 
      ? "Критический Провал!" 
      : success 
        ? "Успех" 
        : "Провал";

  const modifierSign = modifier !== 0 ? (modifier > 0 ? ` + ${modifier}` : ` - ${Math.abs(modifier)}`) : "";
  const formattedString = `🎲 D20 на ${skillName}: ${naturalRoll}${modifierSign} = ${total} (DC ${dc}: ${outcomeText})`;

  const systemDirective = `
=== ОБЯЗАТЕЛЬНЫЙ РЕЗУЛЬТАТ ПРОВЕРКИ D20 ===
Навык: "${skillName}" (Сложность DC: ${dc}, Модификатор: ${modifier >= 0 ? "+" : ""}${modifier})
Выпало на кубике: ${naturalRoll} | Итог: ${total}
ИТОГ ПРОВЕРКИ: ${outcomeText.toUpperCase()} (${success ? "УСПЕХ" : "ПРОВАЛ"})

СТРОГОЕ ТРЕБОВАНИЕ К СЮЖЕТУ И ИСХОДУ:
1. Вы ОБЯЗАНЫ в 'narrative' и в 'stateChanges' описать исход действия игрока строго в соответствии с этим результатом!
${success 
  ? "2. УСПЕХ: Действие игрока полностью получается! Опишите успешное достижение цели, преодоление преграды, точный удар или убедительный аргумент." 
  : "2. ПРОВАЛ: Попытка терпит неудачу! Опишите срыв действия, контратаку врага, поднятую тревогу или непредвиденное препятствие."
}
${isCriticalSuccess ? "3. КРИТИЧЕСКИЙ УСПЕХ (Натуральная 20!): Феноменальный, зрелищный триумф с неожиданной дополнительной выгодой." : ""}
${isCriticalFailure ? "3. КРИТИЧЕСКИЙ ПРОВАЛ (Натуральная 1!): Катастрофическая оплошность, поломка, ранение или внезапная опасность." : ""}
`;

  return {
    dice: "1d20",
    skillName,
    naturalRoll,
    modifier,
    total,
    dc,
    success,
    isCriticalSuccess,
    isCriticalFailure,
    outcomeText,
    formattedString,
    systemDirective
  };
}

/**
 * Detects if an action warrants a D20 check and calculates it against the player's stats and difficulty.
 */
export function evaluateActionDiceRoll(
  actionText: string,
  playerStats?: Record<string, number>,
  difficulty: string = "normal"
): DiceRollResult | null {
  if (!actionText || !actionText.trim()) return null;
  const lower = actionText.toLowerCase();

  // Baseline DC by difficulty
  let baseDc = 12;
  if (difficulty === "easy") baseDc = 8;
  if (difficulty === "hard") baseDc = 16;

  const stats = playerStats || {};
  const getMod = (statKey: string, fallback = 10) => {
    const val = stats[statKey] ?? fallback;
    return Math.floor((val - 10) / 2);
  };

  // Combat / Attack
  if (/(?:атак|удар|мечом|клинком|топор|выстрел|стреля|рубить|колоть|бить|защищ|сраж|нож|парир)/i.test(lower)) {
    const mod = Math.max(getMod("strength"), getMod("agility"), 1);
    return rollD20("Атаку / Бой", mod, baseDc);
  }

  // Stealth / Concealment
  if (/(?:крад|скрытн|пряч|тен[ие]|незаметн|бесшумн|укрыт)/i.test(lower)) {
    const mod = Math.max(getMod("agility"), getMod("stealth", 12), 2);
    return rollD20("Скрытность", mod, baseDc + 1);
  }

  // Thievery / Lockpicking / Sleight of Hand
  if (/(?:взлом|замок|отмычк|украс|вытащи|карман|ловкост|обшар|узел|развяз)/i.test(lower)) {
    const mod = Math.max(getMod("agility"), getMod("dexterity"), 1);
    return rollD20("Ловкость рук", mod, baseDc + 2);
  }

  // Persuasion / Bluff / Intimidation / Social
  if (/(?:убежд|уговор|договор|обман|солгат|врать|запуг|очаров|подкуп|хитрост)/i.test(lower)) {
    const mod = Math.max(getMod("charisma"), 1);
    return rollD20("Убеждение / Обман", mod, baseDc);
  }

  // Athletics / Physical Feat
  if (/(?:выбит|вылома|залез|перепрыг|поднят|переплы|вырват|прорват|сбит)/i.test(lower)) {
    const mod = Math.max(getMod("strength"), 1);
    return rollD20("Атлетика", mod, baseDc);
  }

  // Perception / Investigation
  if (/(?:осмотр|искать|обыск|прислуш|пригляд|изучит|найти следы)/i.test(lower)) {
    const mod = Math.max(getMod("perception", 12), getMod("wisdom"), 1);
    return rollD20("Внимательность", mod, baseDc - 1);
  }

  // Arcana / Magic
  if (/(?:маги|заклин|чар|ритуал|свиток|колдов|мана|руны|поток)/i.test(lower)) {
    const mod = Math.max(getMod("intelligence"), getMod("mana", 12), 2);
    return rollD20("Магия / Аркана", mod, baseDc + 1);
  }

  return null;
}

export function parseActionRolls(actionText: string, enabled: boolean = true): string[] {
  if (!enabled || !actionText) return [];
  const roll = evaluateActionDiceRoll(actionText);
  return roll ? [roll.formattedString] : [];
}
