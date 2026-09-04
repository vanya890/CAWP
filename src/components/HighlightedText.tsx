import React, { useState, useMemo } from "react";
import { GameState, Location, Character, Item } from "../types/game";
import { 
  BookOpen, 
  MapPin, 
  User, 
  Shield, 
  Sparkles, 
  X, 
  Info, 
  Package, 
  Globe, 
  Tag, 
  Activity, 
  Swords, 
  Flame,
  ArrowRight,
  Network
} from "lucide-react";
import { cn } from "../utils/cn";

interface Props {
  text: string;
  gameState: GameState;
  onInspectNpc?: (npcId: string) => void;
  onInspectLocation?: (locationId: string) => void;
  onInspectItem?: (item: Item) => void;
  onInspectLore?: () => void;
  onOpenWiki?: (entityId?: string) => void;
}

interface TermModalData {
  type: "lore" | "faction" | "character" | "location" | "item" | "world";
  id?: string;
  title: string;
  subtitle?: string;
  description: string;
  tags?: string[];
  extraInfo?: string;
  itemRef?: Item;
  characterRef?: Character;
  locationRef?: Location;
}

interface MatchEntity {
  name: string;
  type: "lore" | "faction" | "character" | "location" | "item" | "world";
  data: any;
}

export default function HighlightedText({
  text,
  gameState,
  onInspectNpc,
  onInspectLocation,
  onInspectItem,
  onInspectLore,
  onOpenWiki
}: Props) {
  const [activeModal, setActiveModal] = useState<TermModalData | null>(null);

  // Build searchable entity dictionary sorted by name length descending (longest match priority)
  const entities = useMemo(() => {
    const list: MatchEntity[] = [];

    // 1. World Name
    const worldName = gameState.lore?.worldName;
    if (worldName && worldName.trim().length > 2) {
      list.push({
        name: worldName.trim(),
        type: "world",
        data: { title: worldName, description: gameState.worldContext || gameState.lore?.history }
      });
    }

    // 2. Locations
    Object.values(gameState.locations || {}).forEach((loc) => {
      if (loc.name && loc.name.trim().length > 2) {
        list.push({
          name: loc.name.trim(),
          type: "location",
          data: loc
        });
      }
    });

    // 3. Characters
    Object.values(gameState.characters || {}).forEach((char) => {
      if (char.name && char.name.trim().length > 2) {
        list.push({
          name: char.name.trim(),
          type: "character",
          data: char
        });
      }
    });

    // 4. Factions
    Object.entries(gameState.lore?.factions || {}).forEach(([k, v]) => {
      const fName = typeof v === "string" ? k : v.name;
      if (fName && fName.trim().length > 2) {
        list.push({
          name: fName.trim(),
          type: "faction",
          data: typeof v === "string" ? { name: k, description: v, reputationWithPlayer: 0 } : v
        });
      }
    });

    // 5. Items
    Object.values(gameState.items || {}).forEach((item) => {
      if (item.name && item.name.trim().length > 2) {
        list.push({
          name: item.name.trim(),
          type: "item",
          data: item
        });
      }
    });

    // 6. Glossary Lore terms
    Object.entries(gameState.lore?.glossary || {}).forEach(([term, def]) => {
      if (term && term.trim().length > 2) {
        list.push({
          name: term.trim(),
          type: "lore",
          data: { term, definition: def }
        });
      }
    });

    // Sort by phrase length descending
    return list.sort((a, b) => b.name.length - a.name.length);
  }, [gameState]);

  if (!text) return null;

  const handleEntityClick = (entity: MatchEntity, e: React.MouseEvent) => {
    e.stopPropagation();
    switch (entity.type) {
      case "character": {
        const char = entity.data as Character;
        if (onInspectNpc && char.id) {
          onInspectNpc(char.id);
        } else {
          const rawTags = char.booruTags;
          const parsedTags = Array.isArray(rawTags) 
            ? rawTags 
            : (typeof rawTags === "string" ? rawTags.split(",").map(t => t.trim()).filter(Boolean) : []);

          setActiveModal({
            type: "character",
            id: char.id,
            title: char.name,
            subtitle: `${char.archetype || char.personalityArchetype || "Персонаж"} • ${char.dialogueStyle ? `Стиль: ${char.dialogueStyle}` : ""}`,
            description: char.description || "Особые приметы отсутствуют.",
            tags: parsedTags,
            characterRef: char
          });
        }
        break;
      }
      case "location": {
        const loc = entity.data as Location;
        if (onInspectLocation && loc.id) {
          onInspectLocation(loc.id);
        } else {
          setActiveModal({
            type: "location",
            id: loc.id,
            title: loc.name,
            subtitle: loc.weather ? `Погода: ${loc.weather}` : "Локация",
            description: loc.description,
            extraInfo: loc.laws && loc.laws.length > 0 ? `Законы места: ${loc.laws.join("; ")}` : undefined,
            locationRef: loc
          });
        }
        break;
      }
      case "item": {
        const item = entity.data as Item;
        if (onInspectItem) {
          onInspectItem(item);
        } else {
          setActiveModal({
            type: "item",
            id: item.id,
            title: item.name,
            subtitle: `Предмет (${item.type}) ${item.equipSlot ? `• Слот: ${item.equipSlot}` : ""}`,
            description: item.description,
            extraInfo: item.effects ? `Эффекты: ${JSON.stringify(item.effects)}` : undefined,
            itemRef: item
          });
        }
        break;
      }
      case "faction": {
        const f = entity.data;
        const rep = f.reputationWithPlayer ?? 0;
        setActiveModal({
          type: "faction",
          title: f.name,
          subtitle: `Фракция (Репутация: ${rep >= 0 ? `+${rep}` : rep})`,
          description: f.description,
          extraInfo: f.alignment ? `Мировоззрение: ${f.alignment}` : undefined
        });
        break;
      }
      case "lore": {
        setActiveModal({
          type: "lore",
          title: entity.data.term,
          subtitle: "Термин лора и хроник мира",
          description: entity.data.definition || "Описание термина лора отсутствует."
        });
        break;
      }
      case "world": {
        if (onInspectLore) {
          onInspectLore();
        } else {
          setActiveModal({
            type: "world",
            title: entity.data.title,
            subtitle: "Вселенная и Сеттинг",
            description: entity.data.description || "Древний мир с богатой историей."
          });
        }
        break;
      }
    }
  };

  const getEntityStyle = (type: string) => {
    switch (type) {
      case "world":
        return "text-fuchsia-300 font-bold border-b border-fuchsia-500/50 hover:text-white hover:bg-fuchsia-950/40";
      case "location":
        return "text-cyan-300 font-semibold border-b border-cyan-500/50 hover:text-white hover:bg-cyan-950/40";
      case "character":
        return "text-amber-300 font-semibold border-b border-amber-500/50 hover:text-white hover:bg-amber-950/40";
      case "faction":
        return "text-emerald-300 font-semibold border-b border-emerald-500/50 hover:text-white hover:bg-emerald-950/40";
      case "item":
        return "text-orange-300 font-semibold border-b border-orange-500/50 hover:text-white hover:bg-orange-950/40";
      case "lore":
        return "text-indigo-300 font-semibold border-b border-indigo-500/50 hover:text-white hover:bg-indigo-950/40";
      default:
        return "text-amber-300 font-semibold border-b border-amber-500/50";
    }
  };

  // Helper to render bold inner content, resolving any entity references inside bold text
  const renderBoldInner = (content: string, pIdx: number, baseKey: number): React.ReactNode => {
    for (const ent of entities) {
      const regex = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegExp(ent.name)})([^\\p{L}\\p{N}]|$)`, "iu");
      const match = content.match(regex);
      if (match && match.index !== undefined) {
        const prefixLen = match[1].length;
        const matchIndex = match.index + prefixLen;
        const matchedText = match[2];
        const before = content.slice(0, matchIndex);
        const after = content.slice(matchIndex + matchedText.length);
        return (
          <React.Fragment key={`bold-ent-${pIdx}-${baseKey}`}>
            {before}
            <span
              onClick={(e) => handleEntityClick(ent, e)}
              className={cn("cursor-pointer select-text underline underline-offset-2 decoration-amber-500/50 hover:text-white", getEntityStyle(ent.type))}
              title={`Кликните для подробностей: ${ent.name}`}
            >
              {matchedText}
            </span>
            {renderBoldInner(after, pIdx, baseKey + 1)}
          </React.Fragment>
        );
      }
    }
    return content;
  };

  // Render individual paragraph with multi-word phrase matching, markdown formatting, and interactive entities
  const renderParagraph = (paragraph: string, pIdx: number) => {
    if (!paragraph.trim()) return <div key={pIdx} className="h-3" />;

    // Detect spoken dialogue
    const isSpoken = paragraph.trim().startsWith("—") || paragraph.trim().startsWith("- ") || paragraph.trim().startsWith('"') || paragraph.trim().startsWith("«");

    // Tokenize text into segments by finding the earliest candidate token across bold, italic, dice/brackets, and entities
    const segments: React.ReactNode[] = [];
    let remaining = paragraph;
    let segKey = 0;

    while (remaining.length > 0) {
      // 1. Check for bold formatting anywhere: **bold text** or __bold text__
      const boldMatch = remaining.match(/(\*\*(.+?)\*\*|__(.+?)__)/);

      // 2. Check for action / italic formatting anywhere: *italic* or _italic_ (not double asterisk)
      const italicMatch = remaining.match(/(?<!\*)\*([^*\n]+)\*(?!\*)|(?<!_)_([^_\n]+)_(?!_)/);

      // 3. Check for dice roll or system bracket [D20: ...]
      const diceMatch = remaining.match(/\[([^\[\]\n]+)\]/);

      // 4. Search for known entities in remaining text
      let bestEntity: { entity: MatchEntity; index: number; matchedLength: number; matchedText: string } | null = null;
      for (const ent of entities) {
        const regex = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegExp(ent.name)})([^\\p{L}\\p{N}]|$)`, "iu");
        const match = remaining.match(regex);
        if (match && match.index !== undefined) {
          const prefixLen = match[1].length;
          const matchIndex = match.index + prefixLen;
          const matchedText = match[2];
          
          if (!bestEntity || matchIndex < bestEntity.index) {
            bestEntity = { entity: ent, index: matchIndex, matchedLength: matchedText.length, matchedText };
            if (matchIndex === 0) break;
          }
        }
      }

      // Collect all matched candidates
      type Candidate = 
        | { type: "bold"; index: number; length: number; text: string; full: string }
        | { type: "italic"; index: number; length: number; text: string; full: string }
        | { type: "dice"; index: number; length: number; text: string; full: string }
        | { type: "entity"; index: number; length: number; matchedText: string; entity: MatchEntity };

      const candidates: Candidate[] = [];
      if (boldMatch && boldMatch.index !== undefined) {
        candidates.push({
          type: "bold",
          index: boldMatch.index,
          length: boldMatch[0].length,
          text: boldMatch[2] || boldMatch[3],
          full: boldMatch[0]
        });
      }
      if (italicMatch && italicMatch.index !== undefined) {
        candidates.push({
          type: "italic",
          index: italicMatch.index,
          length: italicMatch[0].length,
          text: italicMatch[1] || italicMatch[2],
          full: italicMatch[0]
        });
      }
      if (diceMatch && diceMatch.index !== undefined) {
        candidates.push({
          type: "dice",
          index: diceMatch.index,
          length: diceMatch[0].length,
          text: diceMatch[1],
          full: diceMatch[0]
        });
      }
      if (bestEntity) {
        candidates.push({
          type: "entity",
          index: bestEntity.index,
          length: bestEntity.matchedLength,
          matchedText: bestEntity.matchedText,
          entity: bestEntity.entity
        });
      }

      // If no candidates anywhere, emit the rest as plain text
      if (candidates.length === 0) {
        // Strip any residual unclosed asterisks so raw symbols never display in UI
        const cleanRemaining = remaining.replace(/\*\*/g, "");
        segments.push(<span key={`txt-${pIdx}-${segKey++}`}>{cleanRemaining}</span>);
        remaining = "";
        break;
      }

      // Sort candidates by index ascending; if tied, bold > italic > entity > dice
      const priorityOrder = { bold: 0, italic: 1, entity: 2, dice: 3 };
      candidates.sort((a, b) => {
        if (a.index !== b.index) return a.index - b.index;
        return priorityOrder[a.type] - priorityOrder[b.type];
      });

      const best = candidates[0];

      // If the earliest candidate starts after index 0, emit the preceding text as plain text
      if (best.index > 0) {
        const plainText = remaining.slice(0, best.index).replace(/\*\*/g, "");
        segments.push(<span key={`txt-${pIdx}-${segKey++}`}>{plainText}</span>);
        remaining = remaining.slice(best.index);
        continue;
      }

      // Candidate is at index 0: render it!
      if (best.type === "bold") {
        let boldText = best.text;
        // Clean redundant outer brackets if notification was **[Quest Title]**
        if (boldText.startsWith("[") && boldText.endsWith("]")) {
          boldText = boldText.slice(1, -1).trim();
        }
        segments.push(
          <strong 
            key={`bold-${pIdx}-${segKey++}`} 
            className="font-bold text-amber-100 font-serif mx-0.5 tracking-wide"
          >
            {renderBoldInner(boldText, pIdx, segKey++)}
          </strong>
        );
        remaining = remaining.slice(best.length);
      } else if (best.type === "italic") {
        segments.push(
          <em 
            key={`action-${pIdx}-${segKey++}`} 
            className="text-indigo-300 italic font-serif px-0.5"
          >
            {best.text}
          </em>
        );
        remaining = remaining.slice(best.length);
      } else if (best.type === "dice") {
        segments.push(
          <span 
            key={`dice-${pIdx}-${segKey++}`} 
            className="text-amber-300 font-mono text-xs px-1.5 py-0.5 rounded bg-amber-950/30 border border-amber-800/40 inline-block my-0.5 font-normal"
          >
            {best.full}
          </span>
        );
        remaining = remaining.slice(best.length);
      } else if (best.type === "entity") {
        const ent = best.entity;
        const matchedText = best.matchedText;
        const styleClass = getEntityStyle(ent.type);

        segments.push(
          <span
            key={`ent-${pIdx}-${segKey++}`}
            onClick={(e) => handleEntityClick(ent, e)}
            className={cn(
              "inline-block cursor-pointer px-1 py-0.5 rounded transition-all select-text",
              styleClass
            )}
            title={`Кликните для подробностей: ${ent.name}`}
          >
            {matchedText}
          </span>
        );
        remaining = remaining.slice(matchedText.length);
      }
    }

    return (
      <p 
        key={pIdx} 
        className={cn(
          "leading-relaxed my-2 transition-colors text-sm sm:text-base",
          isSpoken 
            ? "text-amber-100/95 pl-3.5 border-l-2 border-amber-500/50 font-serif italic bg-amber-950/15 py-1.5 rounded-r-xl" 
            : "text-stone-200 font-serif"
        )}
      >
        {segments}
      </p>
    );
  };

  return (
    <>
      <div className="space-y-1.5">
        {text.split("\n").map((p, idx) => renderParagraph(p, idx))}
      </div>

      {/* Interactive Entity Inspection Modal */}
      {activeModal && (
        <div 
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-[#131317] border border-stone-800 p-5 rounded-2xl max-w-md w-full max-h-[85vh] overflow-y-auto space-y-3.5 shadow-2xl animate-in zoom-in-95 duration-150 text-stone-200 custom-scrollbar"
          >
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <div className="flex items-center gap-2.5">
                {activeModal.type === "world" && <Globe className="w-5 h-5 text-fuchsia-400" />}
                {activeModal.type === "lore" && <BookOpen className="w-5 h-5 text-indigo-400" />}
                {activeModal.type === "faction" && <Shield className="w-5 h-5 text-emerald-400" />}
                {activeModal.type === "character" && <User className="w-5 h-5 text-amber-400" />}
                {activeModal.type === "location" && <MapPin className="w-5 h-5 text-cyan-400" />}
                {activeModal.type === "item" && <Package className="w-5 h-5 text-orange-400" />}
                <div>
                  <h3 className="text-base font-bold text-white font-serif">{activeModal.title}</h3>
                  {activeModal.subtitle && (
                    <div className="text-xs text-stone-400 font-medium">{activeModal.subtitle}</div>
                  )}
                </div>
              </div>
              <button 
                onClick={() => setActiveModal(null)}
                className="p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-stone-300 font-serif leading-relaxed whitespace-pre-line">
              {activeModal.description}
            </p>

            {activeModal.extraInfo && (
              <div className="text-xs text-stone-300 bg-stone-900/80 p-3 rounded-xl border border-stone-800 font-sans">
                {activeModal.extraInfo}
              </div>
            )}

            {activeModal.tags && activeModal.tags.length > 0 && (
              <div className="pt-2 border-t border-stone-800/60 space-y-1">
                <div className="text-[10px] uppercase font-bold text-stone-500">Внешность (Booru Tags):</div>
                <div className="flex flex-wrap gap-1">
                  {activeModal.tags.map((tag, idx) => (
                    <span key={idx} className="px-2 py-0.5 bg-stone-900 text-stone-400 border border-stone-800 rounded-md text-[10px] font-mono">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Action Navigation buttons */}
            <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-stone-800/60">
              {onOpenWiki && (
                <button
                  onClick={() => {
                    const id = activeModal.id || activeModal.title;
                    setActiveModal(null);
                    onOpenWiki(id);
                  }}
                  className="px-3 py-1.5 bg-indigo-950 hover:bg-indigo-900 border border-indigo-700/60 text-indigo-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Network className="w-3.5 h-3.5 text-indigo-400" />
                  <span>База Знаний (Wiki)</span>
                </button>
              )}
              {activeModal.type === "character" && activeModal.id && onInspectNpc && (
                <button
                  onClick={() => {
                    const id = activeModal.id!;
                    setActiveModal(null);
                    onInspectNpc(id);
                  }}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <span>Заговорить / Осмотреть</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {activeModal.type === "location" && activeModal.id && onInspectLocation && (
                <button
                  onClick={() => {
                    const id = activeModal.id!;
                    setActiveModal(null);
                    onInspectLocation(id);
                  }}
                  className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <span>Карта и Переход</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

          </div>
        </div>
      )}
    </>
  );
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
