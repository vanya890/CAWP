import { Character, GameState, Location, Faction, WorldLore } from "../types/game";

export interface RAGContextChunk {
  id: string;
  sourceType: "npc_memory" | "location_law" | "faction_lore" | "quest" | "world_history" | "recent_dialogue";
  title: string;
  content: string;
  relevanceScore: number;
  tags?: string[];
}

export interface RAGRetrievalOptions {
  query: string;
  characterId?: string;
  locationId?: string;
  state: GameState;
  topK?: number;
}

/**
 * Calculates a lightweight token/keyword similarity score (BM25/Jaccard variant)
 * between query keywords and candidate text, boosted by semantic tags.
 */
function calculateRelevanceScore(query: string, text: string, tags: string[] = []): number {
  if (!text) return 0;
  const cleanQuery = query.toLowerCase().replace(/[.,!?;:"'()]/g, "");
  const queryTokens = cleanQuery.split(/\s+/).filter(t => t.length > 2);
  
  if (queryTokens.length === 0) return 0.5;

  const cleanText = text.toLowerCase();
  let matches = 0;
  let exactPhraseBonus = 0;

  if (cleanText.includes(cleanQuery)) {
    exactPhraseBonus += 0.5;
  }

  for (const token of queryTokens) {
    if (cleanText.includes(token)) {
      matches += 1;
    }
    for (const tag of tags) {
      if (tag.toLowerCase().includes(token)) {
        matches += 0.8;
      }
    }
  }

  const tokenOverlap = matches / queryTokens.length;
  return Math.min(1, tokenOverlap + exactPhraseBonus);
}

/**
 * RAG Context Retriever:
 * Extracts the most relevant context snippets from the relational game database
 * to provide a focused, high-precision prompt without token bloat or hallucinations.
 */
export function retrieveRAGContext({
  query,
  characterId,
  locationId,
  state,
  topK = 5
}: RAGRetrievalOptions): RAGContextChunk[] {
  const chunks: RAGContextChunk[] = [];
  const locId = locationId || state.player?.locationId;
  const loc: Location | undefined = locId ? state.locations[locId] : undefined;

  // 1. NPC Individual Memory RAG Chunks (Isolated Context)
  if (characterId && state.characters[characterId]) {
    const npc = state.characters[characterId];
    if (npc.memory && npc.memory.length > 0) {
      npc.memory.forEach((mem, idx) => {
        const score = calculateRelevanceScore(query, mem, [npc.name, npc.archetype || ""]);
        chunks.push({
          id: `npc_mem_${npc.id}_${idx}`,
          sourceType: "npc_memory",
          title: `Личная память ${npc.name}`,
          content: mem,
          relevanceScore: Math.max(score, 0.45) // Base guarantee for personal memory
        });
      });
    }

    if (npc.secretGoal) {
      chunks.push({
        id: `npc_goal_${npc.id}`,
        sourceType: "npc_memory",
        title: `Тайная цель ${npc.name}`,
        content: `Тайная цель: ${npc.secretGoal}. Характер: ${npc.personality || npc.archetype || "индивидуальный"}.`,
        relevanceScore: calculateRelevanceScore(query, npc.secretGoal, [npc.name]) + 0.3
      });
    }
  }

  // 2. Location Laws & Local Environment Context
  if (loc) {
    if (loc.laws && loc.laws.length > 0) {
      loc.laws.forEach((law, lIdx) => {
        const score = calculateRelevanceScore(query, law, [loc.name, "закон", "правило"]);
        chunks.push({
          id: `loc_law_${loc.id}_${lIdx}`,
          sourceType: "location_law",
          title: `Закон местности: ${loc.name}`,
          content: law,
          relevanceScore: Math.max(score, 0.35)
        });
      });
    }

    if (loc.description) {
      chunks.push({
        id: `loc_desc_${loc.id}`,
        sourceType: "location_law",
        title: `Атмосфера локации: ${loc.name}`,
        content: loc.description,
        relevanceScore: calculateRelevanceScore(query, loc.description, [loc.name, loc.weather || ""]) + 0.2
      });
    }
  }

  // 3. Faction Context & Alignment
  if (state.lore?.factions) {
    for (const [factionKey, factionData] of Object.entries(state.lore.factions)) {
      const fDesc = typeof factionData === "string" ? factionData : factionData.description;
      const fName = typeof factionData === "string" ? factionKey : factionData.name;
      const score = calculateRelevanceScore(query, fDesc, [fName, "фракция"]);
      if (score > 0.2) {
        chunks.push({
          id: `faction_${factionKey}`,
          sourceType: "faction_lore",
          title: `Фракция: ${fName}`,
          content: fDesc,
          relevanceScore: score
        });
      }
    }
  }

  // 4. World Lore & Glossary Dictionary
  if (state.lore?.glossary) {
    for (const [term, definition] of Object.entries(state.lore.glossary)) {
      const score = calculateRelevanceScore(query, `${term}: ${definition}`, [term]);
      if (score > 0.3 || query.toLowerCase().includes(term.toLowerCase())) {
        chunks.push({
          id: `glossary_${term}`,
          sourceType: "world_history",
          title: `Термин лора: ${term}`,
          content: `${term} — ${definition}`,
          relevanceScore: Math.max(score, 0.6)
        });
      }
    }
  }

  // 5. Active Quests
  if (state.lore?.quests) {
    state.lore.quests.filter(q => q.status === "active").forEach(q => {
      const score = calculateRelevanceScore(query, `${q.title} ${q.description}`, ["квест", "задание"]);
      if (score > 0.25) {
        chunks.push({
          id: `quest_${q.id}`,
          sourceType: "quest",
          title: `Квест: ${q.title}`,
          content: q.description,
          relevanceScore: score
        });
      }
    });
  }

  // Sort descending by relevance score and take topK
  chunks.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return chunks.slice(0, topK);
}

/**
 * Formats retrieved RAG chunks into a compact, structured prompt context section.
 */
export function formatRAGContextForPrompt(chunks: RAGContextChunk[]): string {
  if (chunks.length === 0) return "";
  
  return `=== ВЫБОРКА RAG (РЕЛЕВАНТНАЯ ПАМЯТЬ И ЛОР) ===\n` + 
    chunks.map(c => `• [${c.title}] (Score: ${(c.relevanceScore * 100).toFixed(0)}%): ${c.content}`).join("\n");
}
