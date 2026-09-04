import { Character, Equipment, EquipSlot, Item, Player } from "../types/game";

interface SlotPattern {
  slot: EquipSlot;
  keywords: RegExp;
  defaultName: (char: Character) => string;
  defaultType: "armor" | "weapon";
  defaultDesc: (char: Character, name: string) => string;
  defaultStats?: Record<string, number>;
}

const EQUIPMENT_PATTERNS: SlotPattern[] = [
  {
    slot: "head",
    keywords: /капюшон|шлем|венец|диадем|повязк|шляп|колпак|маск|корон|обруч/i,
    defaultName: (char) => {
      const text = `${char.clothing} ${char.appearance} ${char.description}`.toLowerCase();
      if (text.includes("капюшон")) return "Глубокий защитный капюшон";
      if (text.includes("шлем")) return "Стальной боевой шлем";
      if (text.includes("повязк")) return "Кожаная головная повязка";
      if (text.includes("диадем") || text.includes("венец")) return "Тонкая серебряная диадема";
      return "Кожаный капюшон";
    },
    defaultType: "armor",
    defaultDesc: (char, name) => `${name}, прикрывающий голову от непогоды и скользящих ударов.`,
    defaultStats: { armor: 1 }
  },
  {
    slot: "cloak",
    keywords: /плащ|накидк|манти|пелерин|халат/i,
    defaultName: (char) => {
      const isDark = /темн|черн|сер|скрыт|тени|ноч/i.test(`${char.clothing} ${char.appearance} ${char.description}`);
      return isDark ? "Темный походный плащ с глубоким капюшоном" : "Плотный дорожный плащ из грубого сукна";
    },
    defaultType: "armor",
    defaultDesc: () => "Длинный плотный плащ, надежно защищающий от пронизывающего ветра, дорожной пыли и посторонних взглядов.",
    defaultStats: { armor: 1, stealth: 1 }
  },
  {
    slot: "chest",
    keywords: /доспех|брон|кольчуг|кирас|панцир|нагрудник|камзол|куртк|туник|колет|ватник|роб|одеян|латы|латн/i,
    defaultName: (char) => {
      const text = `${char.clothing} ${char.appearance} ${char.description}`.toLowerCase();
      if (text.includes("кольчуг")) return "Кольчужная рубаха";
      if (text.includes("лат") || text.includes("панцир") || text.includes("стальн")) return "Стальная кираса";
      if (text.includes("манти") || text.includes("роб")) return "Одеяние ученого мага";
      return "Укрепленный кожаный доспех";
    },
    defaultType: "armor",
    defaultDesc: (char, name) => `${name}, плотно подогнанный по фигуре, обеспечивающий надежную защиту в странствиях и боях.`,
    defaultStats: { armor: 3 }
  },
  {
    slot: "legs",
    keywords: /штаны|штанах|понож|штанины|брюк|чулк|штанов/i,
    defaultName: (char) => {
      const text = `${char.clothing} ${char.appearance} ${char.description}`.toLowerCase();
      if (text.includes("понож")) return "Укрепленные поножи";
      return "Плотные кожаные походные штаны";
    },
    defaultType: "armor",
    defaultDesc: () => "Практичные и прочные штаны, рассчитанные на длительные переходы и верховую езду.",
    defaultStats: { armor: 1 }
  },
  {
    slot: "feet",
    keywords: /сапог|ботфорт|башмак|обув|туфл|ботинк|сандал/i,
    defaultName: () => "Высокие походные кожаные сапоги",
    defaultType: "armor",
    defaultDesc: () => "Надежные сапоги из толстой яловой кожи со стальными пряжками и рифленой подошвой.",
    defaultStats: { armor: 1, speed: 1 }
  },
  {
    slot: "mainHand",
    keywords: /кинжал|меч|клинок|топор|секир|лук|арбалет|посох|шпаг|сабл|булав|молот|копь|палаш|рапир|нож/i,
    defaultName: (char) => {
      const text = `${char.clothing} ${char.appearance} ${char.description}`.toLowerCase();
      if (text.includes("кинжал")) return "Острый стальной кинжал странника";
      if (text.includes("меч")) return "Добротный полуторный меч";
      if (text.includes("топор") || text.includes("секир")) return "Боевой кованый топор";
      if (text.includes("лук") || text.includes("арбалет")) return "Охотничий составной лук";
      if (text.includes("посох")) return "Резной ясеневый посох";
      if (text.includes("шпаг") || text.includes("рапир")) return "Острая стальная шпага";
      return "Стальной клинок";
    },
    defaultType: "weapon",
    defaultDesc: (char, name) => `${name} с хорошо сбалансированным лезвием и удобной рукоятью, обмотанной кожей.`,
    defaultStats: { attack: 4 }
  },
  {
    slot: "offHand",
    keywords: /щит|баклер|второй кинжал|факел|свиток|гримуар|фонарь|парирующий/i,
    defaultName: (char) => {
      const text = `${char.clothing} ${char.appearance} ${char.description}`.toLowerCase();
      if (text.includes("щит") || text.includes("баклер")) return "Круглый деревянный щит, обитый железом";
      if (text.includes("второй кинжал")) return "Парирующий левосторонний кинжал";
      return "Окованный железом малый щит";
    },
    defaultType: "armor",
    defaultDesc: () => "Защитный щит для блокирования выпадов и стрел противника.",
    defaultStats: { armor: 2, defense: 2 }
  },
  {
    slot: "accessory",
    keywords: /амулет|медальон|кольц|пояс|перчатк|наруч|кулон|талисман|перстень|браслет/i,
    defaultName: (char) => {
      const text = `${char.clothing} ${char.appearance} ${char.description}`.toLowerCase();
      if (text.includes("амулет") || text.includes("медальон")) return "Древний серебряный амулет-оберег";
      if (text.includes("пояс")) return "Широкий кожаный пояс с латунными пряжками";
      if (text.includes("перчатк") || text.includes("наруч")) return "Кожаные перчатки со стальными наручами";
      if (text.includes("кольц") || text.includes("перстень")) return "Кольцо из потускневшего серебра";
      return "Плетеный кожаный пояс со скрытым отделением";
    },
    defaultType: "armor",
    defaultDesc: () => "Особый памятный предмет, хранящий слабую защитную ауру владельца.",
    defaultStats: { charisma: 1 }
  }
];

/**
 * Ensures that all armor, cloaks, weapons, and accessories described in a character's
 * appearance, clothing, and background are fully materialized as discrete Item records
 * in the game items dictionary, marked as equipped, and wired onto the character's doll.
 */
export function autoEquipCharacterFromAppearance<T extends Character | Player>(
  character: T,
  itemsDict: Record<string, Item>
): T {
  if (!character) return character;

  if (!character.equipment) {
    character.equipment = {
      mainHand: undefined,
      offHand: undefined,
      head: undefined,
      chest: undefined,
      legs: undefined,
      accessory: undefined,
      cloak: undefined,
      feet: undefined
    };
  }

  const isPlayer = character.id === "player" || (character as any).isPlayer || !character.id;
  const charId = character.id || "player";

  const combinedText = [
    character.name || "",
    (character as any).appearance || "",
    character.clothing || "",
    character.description || "",
    character.backstory || "",
    (character as any).booruTags || ""
  ].join(" ").toLowerCase();

  // 1. Check existing items in inventory owned by this character
  const existingOwnedItems = Object.values(itemsDict).filter(
    item => item && (item.ownerId === charId || (isPlayer && item.ownerId === "player"))
  );

  // Link existing items to equipment slots if they match slot
  for (const item of existingOwnedItems) {
    let slot = (item.equipSlot || item.slot) as EquipSlot | undefined;
    if (!slot) {
      for (const pattern of EQUIPMENT_PATTERNS) {
        if (pattern.keywords.test(item.name.toLowerCase())) {
          slot = pattern.slot;
          item.equipSlot = slot;
          item.slot = slot;
          break;
        }
      }
    }

    // Equip if slot is free and item wasn't explicitly unequipped
    if (slot && !character.equipment[slot] && item.isEquipped !== false) {
      character.equipment[slot] = item.id;
      item.isEquipped = true;
      item.ownerId = charId;
    }
  }

  // 2. For each equipment slot pattern, ensure proper equipping or materialization
  for (const pattern of EQUIPMENT_PATTERNS) {
    const currentEquippedId = character.equipment[pattern.slot];
    if (currentEquippedId && itemsDict[currentEquippedId]) {
      itemsDict[currentEquippedId].isEquipped = true;
      itemsDict[currentEquippedId].ownerId = charId;
      continue;
    }

    // If character owns an item for this slot in inventory that wasn't wired into equipment, wire it now!
    const matchingOwnedItem = existingOwnedItems.find(
      i => i.isEquipped !== false && ((i.equipSlot || i.slot) === pattern.slot || pattern.keywords.test((i.name || "").toLowerCase()))
    );
    if (matchingOwnedItem) {
      character.equipment[pattern.slot] = matchingOwnedItem.id;
      matchingOwnedItem.isEquipped = true;
      matchingOwnedItem.ownerId = charId;
      matchingOwnedItem.equipSlot = pattern.slot;
      matchingOwnedItem.slot = pattern.slot;
      continue;
    }

    // If character already has an item for this slot in inventory (even if unequipped), do not materialize a new one
    const ownsItemForSlot = existingOwnedItems.some(
      i => (i.equipSlot || i.slot) === pattern.slot || pattern.keywords.test((i.name || "").toLowerCase())
    );
    if (ownsItemForSlot) {
      continue;
    }

    // Check if the text explicitly mentions this category of gear
    const isMentioned = pattern.keywords.test(combinedText);
    
    // Core slots: chest, legs, feet, mainHand are guaranteed for players and combatants
    const isCombatant = /страж|воин|караул|гвардей|разбойник|бандит|наемник|капитан|рыцарь|солдат/i.test(combinedText);
    const isCoreSlot = ["chest", "legs", "feet", "mainHand"].includes(pattern.slot);
    const shouldMaterialize = isMentioned || (isPlayer && isCoreSlot) || (isCombatant && isCoreSlot);

    if (shouldMaterialize) {
      const itemName = extractSpecificGearName(combinedText, pattern) || pattern.defaultName(character);
      const itemId = `item_${pattern.slot}_${charId}_${Math.random().toString(36).slice(2, 7)}`;

      const newItem: Item = {
        id: itemId,
        name: itemName,
        description: pattern.defaultDesc(character, itemName),
        type: pattern.defaultType,
        equipSlot: pattern.slot,
        slot: pattern.slot,
        ownerId: charId,
        isEquipped: true,
        quantity: 1,
        statModifiers: pattern.defaultStats || { armor: 1 }
      };

      itemsDict[itemId] = newItem;
      character.equipment[pattern.slot] = itemId;
    }
  }

  return character;
}

/**
 * Helper to extract specific equipment names from Russian text if present.
 * Handles Russian inflections (declensions) and normalizes to nominative case.
 */
function extractSpecificGearName(text: string, pattern: SlotPattern): string | null {
  if (pattern.slot === "cloak") {
    const match = text.match(/(?:темн|черн|сер|тяжел|легк|походн|эльфийск|дорожн|рван|шелков|шерстян|ал|красн|грязн|глубок)\w*\s*(?:походн\w*\s*)?(?:плащ|накидк|манти|пелерин)\w*(?:\s+с\s+капюшоном)?/i);
    if (match) {
      const raw = match[0].trim();
      const hasHood = /капюшон/i.test(raw);
      if (/темн|черн/i.test(raw)) return hasHood ? "Темный плащ с капюшоном" : "Темный походный плащ";
      if (/сер/i.test(raw)) return hasHood ? "Серый плащ с капюшоном" : "Серый дорожный плащ";
      if (/красн|ал/i.test(raw)) return "Алый дорожный плащ";
      if (/эльфийск/i.test(raw)) return "Эльфийский маскировочный плащ";
      if (/манти/i.test(raw)) return "Мантия с вышивкой";
      return "Походный дорожный плащ";
    }
  }

  if (pattern.slot === "chest") {
    const match = text.match(/(?:кожан|стальн|железн|кольчужн|латн|прочн|легк|тяжел|чешуйчат|кован|укреплен|походн)\w*\s*(?:доспех|панцир|кирас|рубах|куртк|камзол|брон|нагрудник|колет|ватник|роб|одеян)\w*/i);
    if (match) {
      const raw = match[0].trim().toLowerCase();
      if (raw.includes("кольчуг") || raw.includes("кольчужн")) return "Кольчужная рубаха";
      if (raw.includes("лат") || raw.includes("панцир") || raw.includes("кирас")) return "Стальная кираса";
      if (raw.includes("кожан")) return "Укрепленный кожаный доспех";
      if (raw.includes("чешуйчат")) return "Чешуйчатый доспех";
      if (raw.includes("манти") || raw.includes("роб")) return "Одеяние ученого мага";
      return "Укрепленный доспех странника";
    }
  }

  if (pattern.slot === "head") {
    const match = text.match(/(?:стальн|кожан|железн|боево|тяжел|глубок|темн|серебрян|золочен)\w*\s*(?:капюшон|шлем|венец|диадем|повязк|шляп|колпак|маск|корон|обруч)\w*/i);
    if (match) {
      const raw = match[0].trim().toLowerCase();
      if (raw.includes("капюшон")) return "Глубокий защитный капюшон";
      if (raw.includes("шлем")) return "Стальной боевой шлем";
      if (raw.includes("диадем") || raw.includes("венец")) return "Тонкая серебряная диадема";
      if (raw.includes("маск")) return "Кожаная полумаска";
      return "Защитный головной убор";
    }
  }

  if (pattern.slot === "mainHand") {
    const match = text.match(/(?:остр|стальн|фамильн|охотничь|длинн|коротк|тяжел|боево|кован|серебрян|резн)\w*\s*(?:кинжал|клинок|меч|топор|секир|лук|арбалет|посох|шпаг|сабл|булав|молот|копь|палаш|рапир|нож)\w*/i);
    if (match) {
      const raw = match[0].trim().toLowerCase();
      if (raw.includes("кинжал")) {
        if (raw.includes("фамильн")) return "Фамильный стальной кинжал";
        if (raw.includes("охотничь")) return "Охотничий кинжал";
        return "Острый стальной кинжал";
      }
      if (raw.includes("меч") || raw.includes("клинок")) {
        if (raw.includes("фамильн")) return "Фамильный стальной меч";
        return "Добротный полуторный меч";
      }
      if (raw.includes("топор") || raw.includes("секир")) return "Боевой кованый топор";
      if (raw.includes("лук") || raw.includes("арбалет")) return "Охотничий составной лук";
      if (raw.includes("посох")) return "Резной ясеневый посох";
      return "Стальной клинок";
    }
  }

  if (pattern.slot === "offHand") {
    const match = text.match(/(?:кругр|кован|стальн|деревян|тяжел|малы|парирующ|окован)\w*\s*(?:щит|баклер|факел|фонар|гримуар|свиток)\w*/i);
    if (match) {
      const raw = match[0].trim().toLowerCase();
      if (raw.includes("щит") || raw.includes("баклер")) return "Окованный железом щит";
      if (raw.includes("факел")) return "Смоляной факел";
      return "Малый парирующий щит";
    }
  }

  if (pattern.slot === "feet") {
    const match = text.match(/(?:высок|кожан|походн|тяжел|стальн|кован|добротн)\w*\s*(?:сапог|ботфорт|башмак|ботинк|обув)\w*/i);
    if (match) {
      return "Высокие походные кожаные сапоги";
    }
  }

  return null;
}

