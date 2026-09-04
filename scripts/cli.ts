import readline from "readline";
import { GameState } from "../src/types/game";
import { applyStateChangesToGame, normalizeGameState } from "../src/core/engine";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const config = {
  provider: "gemini",
  model: "gemini-2.5-flash",
  language: "ru",
  showHiddenRolls: true,
};

let gameState: GameState | null = null;

const ask = (q: string) => new Promise<string>(resolve => rl.question(q, resolve));

async function main() {
  console.log("\n========================================");
  console.log("🎮 QSP.AI Terminal CLI Game Engine");
  console.log("========================================\n");
  
  const prompt = await ask("Введите описание мира (или нажмите Enter для фэнтези): ");
  const chosenPrompt = prompt.trim() || "Мрачный средневековый город Весперия, где бушует пепельная чума, инквизиция ищет еретиков, а в таверне собираются наемники.";
  
  console.log("\n⏳ Генерация мира через AI...");
  const res = await fetch("http://localhost:3000/api/generate/world", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: chosenPrompt, config })
  });

  if (!res.ok) {
    console.error("Ошибка создания мира:", await res.text());
    process.exit(1);
  }
  
  const raw = await res.json();
  const locationsRecord: Record<string, any> = {};
  if (Array.isArray(raw.locations)) {
    raw.locations.forEach((l: any) => { locationsRecord[l.id] = l; });
  }

  const charactersRecord: Record<string, any> = {};
  if (Array.isArray(raw.characters)) {
    raw.characters.forEach((c: any) => { charactersRecord[c.id] = c; });
  }
  
  const itemsRecord: Record<string, any> = {};
  if (Array.isArray(raw.items)) {
    raw.items.forEach((i: any) => { itemsRecord[i.id] = i; });
  }

  const startLocId = raw.player?.locationId || Object.keys(locationsRecord)[0] || "loc_1";

  gameState = normalizeGameState({
    player: {
      ...raw.player,
      locationId: startLocId,
      stats: raw.player?.stats || { hp: 100, maxHp: 100, stamina: 50 },
      statuses: raw.player?.statuses || ["Полный сил"]
    },
    locations: locationsRecord,
    characters: charactersRecord,
    items: itemsRecord,
    lore: raw.lore,
    worldContext: raw.worldContext,
    worldDate: raw.worldDate,
    history: [{
      role: "narrator",
      content: raw.worldContext || `Вы начинаете приключение в ${locationsRecord[startLocId]?.name || "неизвестной локации"}.`,
      timestamp: Date.now()
    }]
  })!;
  
  console.log("\n================ МИР СОЗДАН ================");
  console.log(`📍 Стартовая локация: ${gameState.locations[gameState.player.locationId]?.name}`);
  console.log(`👤 Герой: ${gameState.player.name} (HP: ${gameState.player.stats.hp}/${gameState.player.stats.maxHp || 100})`);
  console.log("\n" + gameState.history[0].content + "\n");
  console.log("============================================\n");

  while (true) {
    const curLoc = gameState.locations[gameState.player.locationId];
    const itemsHere = Object.values(gameState.items).filter(i => i.locationId === curLoc.id);
    const npcsHere = Object.values(gameState.characters).filter(c => c.locationId === curLoc.id && c.isAlive !== false);
    
    console.log(`\n📍 [${curLoc.name}] | HP: ${gameState.player.stats.hp} | Инвентарь: ${Object.values(gameState.items).filter(i => i.ownerId === gameState?.player.id).length} предм.`);
    if (npcsHere.length > 0) {
      console.log(`👥 Персонажи рядом: ${npcsHere.map(n => n.name).join(", ")}`);
    }
    if (itemsHere.length > 0) {
      console.log(`📦 На земле: ${itemsHere.map(i => i.name).join(", ")}`);
    }

    const action = await ask("\n👉 Действие (или 'quit', 'stats', 'inv'): ");
    if (action === "quit") break;
    if (!action.trim()) continue;

    if (action === "stats") {
      console.log("\n--- ЛИСТ ПЕРСОНАЖА ---");
      console.log("Имя:", gameState.player.name);
      console.log("Характеристики:", gameState.player.stats);
      console.log("Статусы:", gameState.player.statuses);
      console.log("----------------------");
      continue;
    }

    if (action === "inv") {
      const inv = Object.values(gameState.items).filter(i => i.ownerId === gameState?.player.id);
      console.log("\n--- ИНВЕНТАРЬ ---");
      if (inv.length === 0) console.log("Пусто");
      else inv.forEach(i => console.log(`• ${i.name} (${i.type}): ${i.description}`));
      console.log("-----------------");
      continue;
    }

    console.log("\n⏳ Обработка действия...");
    const actRes = await fetch("http://localhost:3000/api/generate/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, gameState, config })
    });
    
    if (!actRes.ok) {
       console.error("Ошибка действия:", await actRes.text());
       continue;
    }
    
    const result = await actRes.json();
    console.log("\n----------------------------------------");
    if (result.hiddenRolls && result.hiddenRolls.length > 0) {
       result.hiddenRolls.forEach((r: string) => console.log(r));
       console.log("");
    }
    console.log(result.narrative);
    console.log("----------------------------------------");

    // Apply delta state changes
    if (result.stateChanges) {
      gameState = applyStateChangesToGame(gameState, result.stateChanges);
    }
  }
  
  rl.close();
}

main().catch(console.error);
