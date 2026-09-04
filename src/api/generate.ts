import { AIConfig, GameState, Location, Character, Item, ActionResult } from "../types/game";
import { normalizeGameState } from "../core/engine";
import { logger } from "../utils/logger";
import { retrieveRAGContext, formatRAGContextForPrompt } from "../core/rag";

// Helper to make fetch requests with 1 automatic retry on network failure
async function resilientFetch(url: string, payload: any, options?: { signal?: AbortSignal }): Promise<Response> {
  let lastError: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (options?.signal?.aborted) {
      const abortErr = new DOMException("The request was aborted by user priority", "AbortError");
      throw abortErr;
    }
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: options?.signal
      });
      return res;
    } catch (err: any) {
      if (err.name === "AbortError" || options?.signal?.aborted) {
        throw err; // Do not retry aborted requests!
      }
      lastError = err;
      const msg = String(err?.message || err);
      console.warn(`[API] Fetch to ${url} attempt ${attempt + 1} failed: ${msg}`);
      if (attempt === 0) {
        await new Promise(r => setTimeout(r, 1200));
      }
    }
  }
  throw lastError || new Error("Сетевая ошибка при обращении к серверу генерации. Проверьте соединение.");
}

function parseErrorMessage(errText: string): string {
  try {
    const parsed = JSON.parse(errText);
    if (parsed.error) {
      if (typeof parsed.error === "string") return parsed.error;
      if (parsed.error.message) return parsed.error.message;
    }
  } catch {}
  return errText || "Неизвестная ошибка генерации";
}

export async function readNdjsonStream(
  response: Response,
  onToken?: (tokens: number) => void
): Promise<any> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("Не удалось получить поток ответа от сервера.");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: any = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const packet = JSON.parse(line);
        if (packet.type === "token" && onToken) {
          onToken(packet.count);
        } else if (packet.type === "result") {
          finalResult = packet.data;
        } else if (packet.type === "error") {
          throw new Error(packet.error || "Неизвестная ошибка на стороне сервера.");
        }
      } catch (err: any) {
        if (err.message && (err.message.includes("ошибка") || err.message.includes("Error") || err.message.includes("соединение") || err.message.includes("сервер"))) {
          throw err;
        }
      }
    }
  }

  if (buffer.trim()) {
    try {
      const packet = JSON.parse(buffer);
      if (packet.type === "result") {
        finalResult = packet.data;
      } else if (packet.type === "error") {
        throw new Error(packet.error || "Неизвестная ошибка на стороне сервера.");
      }
    } catch {}
  }

  if (!finalResult) {
    throw new Error("Сервер закрыл соединение без возврата итогового результата.");
  }

  return finalResult;
}

export async function generateWorld(
  prompt: string,
  config: AIConfig,
  onToken?: (tokens: number) => void
): Promise<GameState> {
  logger.info("Generating world with prompt:", prompt);
  const res = await resilientFetch("/api/generate/world", { prompt, config });

  if (!res.ok) {
    const errText = await res.text();
    const errorMsg = parseErrorMessage(errText);
    logger.error("Failed to generate world", errorMsg);
    throw new Error(errorMsg);
  }

  const raw = await readNdjsonStream(res, onToken);
  
  // Transform locations array to Record
  const locations: Record<string, Location> = {};
  if (Array.isArray(raw.locations)) {
    raw.locations.forEach((loc: any, idx: number) => {
      const id = loc.id || `loc_${idx + 1}`;
      locations[id] = {
        id,
        name: loc.name || `Локация ${idx + 1}`,
        description: loc.description || "",
        preHistory: loc.preHistory || "",
        connections: Array.isArray(loc.connections) ? loc.connections : [],
        coordinates: loc.coordinates || { x: (idx % 3) * 100, y: Math.floor(idx / 3) * 100 },
        visited: idx === 0,
        isEnriched: true
      };
    });
  }

  // Transform characters array to Record
  const characters: Record<string, Character> = {};
  if (Array.isArray(raw.characters)) {
    raw.characters.forEach((char: any, idx: number) => {
      const id = char.id || `char_${idx + 1}`;
      characters[id] = {
        id,
        name: char.name || `Персонаж ${idx + 1}`,
        description: char.description || "",
        appearance: char.appearance || "",
        faction: char.faction || "",
        stats: char.stats || { hp: 50 },
        statuses: Array.isArray(char.statuses) ? char.statuses : [],
        contextMemory: char.contextMemory || "",
        locationId: char.locationId || Object.keys(locations)[0] || "loc_1",
        dialogueHooks: Array.isArray(char.dialogueHooks) ? char.dialogueHooks : [],
        isAlive: true,
        isEnriched: true
      };
    });
  }

  // Transform items array to Record
  const items: Record<string, Item> = {};
  if (Array.isArray(raw.items)) {
    raw.items.forEach((item: any, idx: number) => {
      const id = item.id || `item_${idx + 1}`;
      items[id] = {
        id,
        name: item.name || `Предмет ${idx + 1}`,
        description: item.description || "",
        type: item.type || "misc",
        equipSlot: item.equipSlot,
        effects: item.effects || {},
        ownerId: item.ownerId,
        locationId: item.locationId || (item.ownerId ? undefined : Object.keys(locations)[0]),
        quantity: item.quantity || 1,
        value: item.value || 0
      };
    });
  }

  const startLocId = raw.player?.locationId || Object.keys(locations)[0] || "loc_1";
  if (locations[startLocId]) {
    locations[startLocId].visited = true;
  }

  const startingHistory = [{
    role: "narrator" as const,
    content: raw.worldContext || `Вы начинаете свое приключение в ${locations[startLocId]?.name || "неизведанных землях"}.`,
    timestamp: Date.now(),
    locationName: locations[startLocId]?.name
  }];

  const constructedState: GameState = {
    player: {
      ...raw.player,
      locationId: startLocId,
      stats: raw.player?.stats || { hp: 100, maxHp: 100, stamina: 50 },
      statuses: Array.isArray(raw.player?.statuses) ? raw.player.statuses : ["Готов к приключениям"],
      equipment: raw.player?.equipment || {}
    },
    locations,
    characters,
    items,
    lore: {
      id: "lore_main",
      history: "",
      preHistory: "",
      lore: "",
      factions: {},
      characterRelations: "",
      ...(raw.lore || {}),
      originalPrompt: raw.lore?.originalPrompt || prompt
    },
    worldContext: raw.worldContext || "",
    history: startingHistory,
    worldDate: raw.worldDate || raw.lore?.currentDate
  };

  const normalized = normalizeGameState(constructedState);
  if (!normalized) throw new Error("Failed to normalize generated game state");
  return normalized;
}

export async function processAction(
  action: string,
  gameState: GameState,
  config: AIConfig,
  onToken?: (tokens: number) => void
): Promise<ActionResult> {
  logger.info("Processing action with RAG retrieval:", action);
  const ragChunks = retrieveRAGContext({
    query: action,
    state: gameState,
    topK: 6
  });
  const formattedRAG = formatRAGContextForPrompt(ragChunks);

  const res = await resilientFetch("/api/generate/action", { 
    action, 
    gameState, 
    config, 
    ragContext: formattedRAG 
  });

  if (!res.ok) {
    const errText = await res.text();
    const errorMsg = parseErrorMessage(errText);
    logger.error("Failed to process action", errorMsg);
    throw new Error(errorMsg);
  }

  const data = await readNdjsonStream(res, onToken);
  logger.info("Action result received via stream", data);
  return data;
}

export async function enrichEntity(
  entityId: string,
  entityType: "character" | "faction" | "location" | "lore",
  entityName: string,
  gameState: GameState,
  config: AIConfig,
  options?: { signal?: AbortSignal }
): Promise<any> {
  const res = await resilientFetch(
    "/api/generate/enrich-entity",
    {
      entityId,
      entityType,
      entityName,
      gameState,
      config
    },
    options
  );

  if (!res.ok) {
    const errText = await res.text();
    const errorMsg = parseErrorMessage(errText);
    logger.error("Failed to enrich entity", errorMsg);
    throw new Error(errorMsg);
  }

  return await res.json();
}

