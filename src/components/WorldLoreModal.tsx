import React, { useState } from "react";
import { WorldLore, WorldDate, Quest, RaceInfo, Deity, GameState, Era, Faction, TimelineEvent } from "../types/game";
import { useGameStore } from "../store/gameStore";
import { 
  BookOpen, 
  Shield, 
  Users, 
  Clock, 
  Compass, 
  X, 
  ScrollText, 
  Search, 
  CheckCircle2, 
  CircleDot, 
  Sparkles, 
  HelpCircle, 
  Dna, 
  Flame, 
  Network,
  Check,
  Ban,
  Award,
  ChevronRight,
  Calendar,
  Crown,
  Flag,
  History,
  Layers,
  ArrowRight
} from "lucide-react";
import { cn } from "../utils/cn";
import HighlightedText from "./HighlightedText";

interface Props {
  lore: WorldLore;
  worldContext: string;
  worldDate?: WorldDate;
  onClose: () => void;
  onOpenRelationalWiki?: () => void;
  onOpenQuestJournal?: (questId?: string) => void;
  gameState?: GameState;
}

export default function WorldLoreModal({ 
  lore, 
  worldContext, 
  worldDate, 
  onClose, 
  onOpenRelationalWiki, 
  onOpenQuestJournal,
  gameState 
}: Props) {
  const [activeTab, setActiveTab] = useState<"overview" | "quests" | "deities" | "glossary" | "history" | "factions" | "races">("overview");
  const [glossarySearch, setGlossarySearch] = useState("");
  const [selectedEraId, setSelectedEraId] = useState<string>("all");
  const onAcceptQuest = useGameStore(state => state.onAcceptQuest);
  const onDeclineQuest = useGameStore(state => state.onDeclineQuest);

  const { 
    lore: loreText, 
    characterRelations, 
    preHistory, 
    history,
    originalPrompt,
    specialMechanics,
    worldDangers,
    commonKnowledge,
    publicPreferences
  } = lore;

  const factions = lore.factions || {};
  const factionEntries = Object.entries(factions);
  const glossaryEntries = Object.entries(lore.glossary || {});
  const quests: Quest[] = lore.quests || [];
  const deities: Deity[] = lore.deities || [];
  const eras: Era[] = lore.eras || [];
  const timelineEvents: TimelineEvent[] = lore.timelineEvents || [];
  
  // Parse races
  const racesList: RaceInfo[] = Array.isArray(lore.races) 
    ? lore.races 
    : (lore.races ? Object.values(lore.races) : []);

  const filteredGlossary = glossaryEntries.filter(([term, def]) => 
    term.toLowerCase().includes(glossarySearch.toLowerCase()) || 
    def.toLowerCase().includes(glossarySearch.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 font-sans select-none">
      <div className="bg-[#101013] border border-stone-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-stone-200">
        
        {/* Modal Header */}
        <div className="p-5 border-b border-stone-800 flex items-center justify-between bg-[#141418] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-950/80 border border-indigo-700/60 flex items-center justify-center text-indigo-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-xl text-white font-bold tracking-wide">
                  {lore.worldName ? `Летописи: ${lore.worldName}` : "Летописи, Лор и Законы Мира"}
                </h2>
              </div>
              {worldDate && (
                <p className="text-xs text-stone-400 flex items-center gap-2 mt-0.5 font-mono">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{worldDate.era}, {worldDate.year} г. ({worldDate.monthName}, день {worldDate.day}) — {worldDate.timeOfDay}</span>
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenRelationalWiki && (
              <button
                onClick={onOpenRelationalWiki}
                className="px-3 py-1.5 bg-indigo-950 hover:bg-indigo-900 border border-indigo-700/60 text-indigo-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Network className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Граф Лора (Obsidian / Wiki)</span>
              </button>
            )}
            <button 
              onClick={onClose}
              className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
              title="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-stone-800 bg-[#121216] px-4 gap-2 overflow-x-auto scrollbar-hide shrink-0">
          {[
            { id: "overview", label: "Картина Мира", icon: Compass },
            { id: "quests", label: `Квесты (${quests.length})`, icon: ScrollText },
            { id: "deities", label: `Пантеон и Боги (${deities.length})`, icon: Flame },
            { id: "races", label: `Расы и Народы (${racesList.length})`, icon: Dna },
            { id: "factions", label: `Фракции (${factionEntries.length})`, icon: Shield },
            { id: "glossary", label: `Словарь (${glossaryEntries.length})`, icon: Sparkles },
            { id: "history", label: "Хроника и Эпохи", icon: BookOpen },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "flex items-center gap-2 py-3 px-3.5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all whitespace-nowrap",
                  isActive ? "border-indigo-500 text-indigo-400 bg-indigo-950/20" : "border-transparent text-stone-400 hover:text-stone-200"
                )}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm bg-[#0B0B0D]">
          
          {/* TAB 1: OVERVIEW & LAWS */}
          {activeTab === "overview" && (
            <div className="space-y-6 max-w-3xl mx-auto">
              {/* Original User Prompt Card */}
              {originalPrompt && (
                <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-950/40 via-indigo-950/30 to-[#141418] border border-amber-700/50 space-y-3 shadow-lg">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs uppercase font-mono font-bold text-amber-300 tracking-wider flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Исходное Описание Мира и Завязка Сюжета (Промпт Игрока)</span>
                    </h3>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/80 border border-amber-800/60 text-amber-300 font-semibold">
                      Сохранено без изменений
                    </span>
                  </div>
                  <div className="text-stone-200 font-serif text-sm leading-relaxed whitespace-pre-line p-4 bg-[#0a0a0c] rounded-xl border border-stone-800 shadow-inner">
                    {originalPrompt}
                  </div>
                </div>
              )}

              <div className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-2">
                <h3 className="text-xs uppercase font-bold text-indigo-400 tracking-wider flex items-center gap-1.5">
                  <Compass className="w-4 h-4" />
                  Общая обстановка и сюжетная ситуация
                </h3>
                <div className="text-stone-300">
                  {gameState ? (
                    <HighlightedText text={worldContext || "Информация отсутствует."} gameState={gameState} />
                  ) : (
                    <div className="font-serif leading-relaxed whitespace-pre-line text-sm">
                      {worldContext || "Информация отсутствует."}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {commonKnowledge && (
                  <div className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-2">
                    <h3 className="text-xs uppercase font-bold text-emerald-400 tracking-wider flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      Общеизвестные факты
                    </h3>
                    <div className="text-stone-300 text-xs leading-relaxed">
                      {commonKnowledge}
                    </div>
                  </div>
                )}
                {publicPreferences && (
                  <div className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-2">
                    <h3 className="text-xs uppercase font-bold text-amber-400 tracking-wider flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      Ценности и предпочтения
                    </h3>
                    <div className="text-stone-300 text-xs leading-relaxed">
                      {publicPreferences}
                    </div>
                  </div>
                )}
              </div>

              {specialMechanics && (
                <div className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-2">
                  <h3 className="text-xs uppercase font-bold text-indigo-400 tracking-wider flex items-center gap-1.5">
                    <Network className="w-4 h-4" />
                    Особенности и быт этого мира
                  </h3>
                  <div className="text-stone-300 text-xs leading-relaxed">
                    {specialMechanics}
                  </div>
                </div>
              )}

              {worldDangers && (
                <div className="p-5 rounded-2xl bg-red-950/10 border border-red-900/30 space-y-2">
                  <h3 className="text-xs uppercase font-bold text-red-400 tracking-wider flex items-center gap-1.5">
                    <Flame className="w-4 h-4" />
                    Опасности и угрозы
                  </h3>
                  <div className="text-stone-300 text-xs leading-relaxed">
                    {worldDangers}
                  </div>
                </div>
              )}

              {loreText && (
                <div className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-2">
                  <h3 className="text-xs uppercase font-bold text-indigo-400 tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    Законы и порядки
                  </h3>
                  <div className="text-stone-300">
                    {gameState ? (
                      <HighlightedText text={loreText} gameState={gameState} />
                    ) : (
                      <div className="font-serif leading-relaxed whitespace-pre-line text-sm">
                        {loreText}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {characterRelations && (
                <div className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-2">
                  <h3 className="text-xs uppercase font-bold text-amber-400 tracking-wider flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    Сеть взаимоотношений и тайные интриги
                  </h3>
                  <div className="text-stone-300 font-serif leading-relaxed whitespace-pre-line text-sm">
                    {characterRelations}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: QUESTS */}
          {activeTab === "quests" && (
            <div className="space-y-4 max-w-3xl mx-auto">
              {onOpenQuestJournal && (
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-amber-950/20 border border-amber-800/40">
                  <div className="text-xs text-amber-200">
                    Доступен расширенный интерактивный Skyrim-журнал с хрониками и целями.
                  </div>
                  <button
                    onClick={() => onOpenQuestJournal()}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shrink-0 font-sans"
                  >
                    <ScrollText className="w-3.5 h-3.5" />
                    <span>Открыть Skyrim-Журнал</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {quests.length === 0 ? (
                <div className="text-center py-16 bg-[#141418] border border-stone-800 rounded-2xl">
                  <ScrollText className="w-10 h-10 text-stone-600 mx-auto mb-2" />
                  <p className="text-stone-400">У вас пока нет активных квестов.</p>
                  <p className="text-xs text-stone-600 mt-1">Говорите с персонажами в локациях, чтобы получать задания.</p>
                </div>
              ) : (
                quests.map(q => {
                  const isCompleted = q.status === "completed";
                  const isFailed = q.status === "failed" || q.status === "declined";
                  const isOffered = q.status === "offered";

                  return (
                    <div
                      key={q.id}
                      className={cn(
                        "p-5 rounded-2xl border transition-all space-y-3",
                        isCompleted 
                          ? "bg-emerald-950/20 border-emerald-800/40" 
                          : isOffered
                            ? "bg-amber-950/25 border-amber-600/60 shadow-lg shadow-black/30"
                            : isFailed 
                              ? "bg-rose-950/20 border-rose-800/40" 
                              : "bg-[#141418] border-stone-800"
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          {isCompleted ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                          ) : isOffered ? (
                            <Sparkles className="w-5 h-5 text-amber-400 shrink-0 animate-pulse" />
                          ) : isFailed ? (
                            <Ban className="w-5 h-5 text-rose-400 shrink-0" />
                          ) : (
                            <CircleDot className="w-5 h-5 text-indigo-400 shrink-0" />
                          )}
                          <div>
                            <h4 className="font-serif font-bold text-white text-base">{q.title}</h4>
                            {q.giverName && (
                              <div className="text-[11px] text-stone-400">
                                Заказчик: <span className="text-stone-300 font-medium">{q.giverName}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-stone-400 font-mono">
                            {q.category === "main" ? "Главный сюжет" : q.category === "faction" ? "Фракция" : "Побочный"}
                          </span>
                          <span className={cn(
                            "text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full border",
                            isCompleted && "bg-emerald-950 text-emerald-300 border-emerald-700",
                            isOffered && "bg-amber-950 text-amber-300 border-amber-600 font-bold",
                            isFailed && "bg-rose-950 text-rose-300 border-rose-700",
                            !isCompleted && !isOffered && !isFailed && "bg-indigo-950 text-indigo-300 border-indigo-800"
                          )}>
                            {isCompleted ? "Завершено" : isOffered ? "Предложено" : isFailed ? "Провалено" : "В процессе"}
                          </span>
                        </div>
                      </div>

                      {gameState ? (
                        <div className="text-xs text-stone-300 leading-relaxed font-serif">
                          <HighlightedText text={q.description} gameState={gameState} />
                        </div>
                      ) : (
                        <p className="text-xs text-stone-300 font-serif leading-relaxed">{q.description}</p>
                      )}

                      {/* Offered Action Buttons */}
                      {isOffered && (
                        <div className="p-3 bg-amber-950/40 rounded-xl border border-amber-700/60 flex items-center justify-between gap-3">
                          <span className="text-xs text-amber-200">
                            Вам предложено поручение. Согласиться?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => onDeclineQuest(q.id)}
                              className="px-3 py-1 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg text-xs font-semibold flex items-center gap-1"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Отклонить
                            </button>
                            <button
                              onClick={() => onAcceptQuest(q.id)}
                              className="px-3.5 py-1 bg-amber-600 hover:bg-amber-500 text-black font-bold rounded-lg text-xs flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Принять
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Objectives Checklist if present */}
                      {q.objectives && q.objectives.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-stone-800/60">
                          <div className="text-[10px] uppercase font-bold text-stone-400 font-mono tracking-wider">
                            Цели:
                          </div>
                          <div className="space-y-1">
                            {q.objectives.map((obj, oIdx) => (
                              <div key={obj.id || oIdx} className="text-xs flex items-center gap-2 text-stone-300">
                                {obj.isCompleted ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                ) : (
                                  <div className="w-3.5 h-3.5 rounded border border-indigo-400/60 shrink-0 flex items-center justify-center bg-indigo-950/30 text-[9px] text-indigo-300 font-mono">
                                    {oIdx + 1}
                                  </div>
                                )}
                                <span className={cn(obj.isCompleted && "line-through text-stone-500")}>
                                  {obj.text}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Journal Stages preview if present */}
                      {q.stages && q.stages.length > 0 && (
                        <div className="space-y-1 pt-2 border-t border-stone-800/40 text-[11px] text-stone-400 font-serif italic">
                          <span className="font-mono text-[10px] text-amber-500/80 not-italic block uppercase font-bold">
                            Последняя запись в дневнике (Этап {q.currentStage || q.stages[q.stages.length - 1].stageId}):
                          </span>
                          "{q.stages[q.stages.length - 1].journalEntry}"
                        </div>
                      )}

                      {/* Reward */}
                      {q.reward && (
                        <div className="text-xs text-amber-300 font-mono pt-2 border-t border-stone-800/60 flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>Награда: {q.reward}</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: DEITIES & PANTHEON */}
          {activeTab === "deities" && (
            <div className="space-y-4 max-w-3xl mx-auto">
              {deities.length === 0 ? (
                <div className="text-center py-16 bg-[#141418] border border-stone-800 rounded-2xl">
                  <Flame className="w-10 h-10 text-stone-600 mx-auto mb-2" />
                  <p className="text-stone-400">Пантеон мира в данный момент не задокументирован.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {deities.map((deity, idx) => (
                    <div key={deity.id || idx} className="p-5 bg-[#141418] border border-stone-800 rounded-2xl space-y-3 relative overflow-hidden group hover:border-amber-500/40 transition-all">
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-serif font-bold text-amber-300 text-base flex items-center gap-2">
                            <Flame className="w-4 h-4 text-amber-500" />
                            {deity.name}
                          </h4>
                          {deity.title && (
                            <div className="text-xs text-stone-400 font-serif italic mt-0.5">
                              «{deity.title}»
                            </div>
                          )}
                        </div>
                        {deity.alignment && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-stone-400 font-mono">
                            {deity.alignment}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-stone-300 font-serif leading-relaxed">
                        {deity.description}
                      </p>

                      <div className="space-y-1.5 pt-2 border-t border-stone-800/80 text-xs">
                        {deity.domain && (
                          <div className="flex items-center gap-2 text-stone-400">
                            <span className="text-[10px] uppercase font-bold text-amber-500/80 tracking-wider">Сфера влияния:</span>
                            <span className="text-stone-200">{deity.domain}</span>
                          </div>
                        )}
                        {deity.symbol && (
                          <div className="flex items-center gap-2 text-stone-400">
                            <span className="text-[10px] uppercase font-bold text-amber-500/80 tracking-wider">Символ:</span>
                            <span className="text-stone-200">{deity.symbol}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: RACES & LINEAGES */}
          {activeTab === "races" && (
            <div className="space-y-4 max-w-3xl mx-auto">
              {racesList.length === 0 ? (
                <div className="text-center py-12 bg-[#141418] border border-stone-800 rounded-2xl">
                  <Dna className="w-8 h-8 text-stone-600 mx-auto mb-2" />
                  <p className="text-stone-400 text-xs">Информация о расах формируется на основе летописей мира.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {racesList.map((race, idx) => (
                    <div key={idx} className="p-5 bg-[#141418] border border-stone-800 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-serif font-bold text-white text-base text-indigo-300">{race.name}</h4>
                      </div>
                      <p className="text-xs text-stone-300 font-serif leading-relaxed">{race.description}</p>
                      {race.physicalTraits && (
                        <div className="text-xs text-stone-400 bg-stone-900/60 p-2 rounded-xl border border-stone-800/80">
                          <span className="text-[10px] uppercase font-bold text-stone-500 block mb-0.5">Внешние особенности:</span>
                          {race.physicalTraits}
                        </div>
                      )}
                      {race.traits && race.traits.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {race.traits.map((trait, tIdx) => (
                            <span key={tIdx} className="px-2 py-0.5 bg-indigo-950/60 border border-indigo-800/40 text-indigo-300 rounded text-[10px] font-medium">
                              {trait}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: FACTIONS */}
          {activeTab === "factions" && (
            <div className="space-y-4 max-w-3xl mx-auto">
              {factionEntries.length === 0 ? (
                <p className="text-stone-500 italic text-center py-8">Сведения о фракциях пока не зарегистрированы.</p>
              ) : (
                factionEntries.map(([key, f]) => {
                  const isObj = typeof f === "object" && f !== null;
                  const name = isObj ? (f as any).name || key : key;
                  const desc = isObj ? (f as any).description || "" : String(f);
                  const rep = isObj ? (f as any).reputationWithPlayer ?? 0 : 0;
                  const alignment = isObj ? (f as any).alignment : undefined;
                  
                  return (
                    <div key={key} className="bg-[#141418] p-5 rounded-2xl border border-stone-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Shield className="w-5 h-5 text-indigo-400" />
                          <h4 className="font-serif font-bold text-white text-base">{name}</h4>
                        </div>
                        <span className={cn(
                          "text-xs px-2.5 py-0.5 rounded-full font-mono border font-semibold",
                          rep > 20 ? "bg-emerald-950/60 text-emerald-300 border-emerald-800/40" :
                          rep < -20 ? "bg-red-950/60 text-red-300 border-red-800/40" :
                          "bg-stone-900 text-stone-400 border-stone-800"
                        )}>
                          Репутация: {rep >= 0 ? `+${rep}` : rep}
                        </span>
                      </div>
                      <p className="text-stone-300 text-xs font-serif leading-relaxed">{desc}</p>
                      {alignment && (
                        <div className="text-[11px] text-stone-400 pt-1 font-mono">
                          Мировоззрение: <span className="text-stone-200">{alignment}</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 5: GLOSSARY */}
          {activeTab === "glossary" && (
            <div className="space-y-4 max-w-3xl mx-auto">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-stone-500" />
                <input
                  type="text"
                  value={glossarySearch}
                  onChange={(e) => setGlossarySearch(e.target.value)}
                  placeholder="Поиск по вымышленным терминам, артефактам, заклинаниям..."
                  className="w-full bg-[#141418] border border-stone-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-stone-600 outline-none focus:border-indigo-500/50"
                />
              </div>

              {filteredGlossary.length === 0 ? (
                <div className="text-center py-12 bg-[#141418] border border-stone-800 rounded-2xl">
                  <HelpCircle className="w-8 h-8 text-stone-600 mx-auto mb-2" />
                  <p className="text-stone-400 text-xs">Терминов по запросу не найдено.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredGlossary.map(([term, definition]) => {
                    return (
                      <div key={term} className="p-4 bg-[#141418] border border-stone-800 rounded-xl space-y-1.5">
                        <div className="font-semibold text-sm text-indigo-300 font-serif">{term}</div>
                        <p className="text-xs text-stone-300 leading-relaxed font-serif">{definition}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: INTERACTIVE TIMELINE & ERAS WINDOW */}
          {activeTab === "history" && (
            <div className="space-y-6 max-w-4xl mx-auto">
              {/* Timeline Header Banner */}
              <div className="bg-gradient-to-r from-amber-950/40 via-[#141418] to-indigo-950/40 p-5 rounded-2xl border border-amber-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-amber-950/80 border border-amber-700/60 flex items-center justify-center text-amber-400 shrink-0 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                    <History className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-amber-200">
                      Интерактивная Хроника и Хронология Эпох
                    </h3>
                    <p className="text-xs text-stone-400">
                      Выберите эпоху для детального изучения происходивших событий, основанных фракций и зародившихся божеств.
                    </p>
                  </div>
                </div>
                {onOpenRelationalWiki && (
                  <button
                    onClick={onOpenRelationalWiki}
                    className="px-3.5 py-2 bg-amber-950/60 hover:bg-amber-900/60 text-amber-300 border border-amber-700/50 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all shrink-0 self-start sm:self-auto"
                  >
                    <Network className="w-4 h-4 text-amber-400" />
                    <span>Связи лора в Графе</span>
                  </button>
                )}
              </div>

              {/* Era Timeline Navigator Controls */}
              <div className="space-y-2">
                <div className="text-xs uppercase font-mono tracking-wider text-stone-400 flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span>Хронологическая шкала эпох мира ({eras.length} эпох)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  <button
                    onClick={() => setSelectedEraId("all")}
                    className={cn(
                      "p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1",
                      selectedEraId === "all"
                        ? "bg-amber-950/50 border-amber-500/80 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.25)]"
                        : "bg-[#141418] border-stone-800 text-stone-400 hover:border-stone-700 hover:text-stone-300"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold font-mono uppercase">Все Эпохи</span>
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    </div>
                    <span className="text-[11px] opacity-80">Полный обзор истории</span>
                  </button>

                  {eras.map((era) => {
                    const isSelected = selectedEraId === era.id;
                    const eraEventsCount = timelineEvents.filter(e => e.eraId === era.id || e.era === era.name).length;
                    
                    return (
                      <button
                        key={era.id}
                        onClick={() => setSelectedEraId(era.id)}
                        className={cn(
                          "p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 relative overflow-hidden",
                          isSelected
                            ? "bg-amber-950/60 border-amber-500 text-amber-100 shadow-[0_0_15px_rgba(245,158,11,0.3)]"
                            : "bg-[#141418] border-stone-800 text-stone-300 hover:border-stone-700"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold font-serif truncate">{era.name}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-800/50 text-amber-400 shrink-0">
                            #{era.order}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-stone-400 font-mono mt-1">
                          <span>
                            {era.startYear ? (era.endYear ? `${era.startYear}-${era.endYear} гг.` : `С ${era.startYear} г.`) : "Древность"}
                          </span>
                          <span className="text-amber-400/80">{eraEventsCount} событий</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Era Detail View */}
              {selectedEraId !== "all" && (() => {
                const currentEra = eras.find(e => e.id === selectedEraId);
                if (!currentEra) return null;

                const eraEvents = timelineEvents.filter(e => e.eraId === currentEra.id || e.era === currentEra.name);
                
                const eraFactions = factionEntries.filter(([k, f]) => {
                  if (typeof f === "object" && f !== null) {
                    return f.foundingEraId === currentEra.id || f.foundingEraName === currentEra.name;
                  }
                  return false;
                });

                const eraDeities = deities.filter(d => d.originEraId === currentEra.id || d.originEraName === currentEra.name);

                return (
                  <div className="bg-[#141418] border border-amber-900/50 rounded-2xl p-6 space-y-6 shadow-xl relative">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-stone-800 pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-amber-950 border border-amber-800 text-amber-400 text-xs font-mono font-bold">
                            Эпоха #{currentEra.order}
                          </span>
                          <h2 className="text-lg font-serif font-bold text-amber-100">{currentEra.name}</h2>
                        </div>
                        {currentEra.theme && (
                          <p className="text-xs text-amber-400/80 font-mono mt-1">
                            Дух Эпохи: <span className="text-stone-300 font-serif italic">{currentEra.theme}</span>
                          </p>
                        )}
                      </div>

                      <div className="text-xs font-mono text-stone-400 bg-stone-900/80 border border-stone-800 px-3 py-1.5 rounded-xl self-start md:self-auto">
                        <Clock className="w-3.5 h-3.5 inline-block text-amber-400 mr-1.5" />
                        {currentEra.startYear ? (currentEra.endYear ? `Период: ${currentEra.startYear} — ${currentEra.endYear} гг.` : `Временные рамки: с ${currentEra.startYear} г. по настоящее время`) : "Древний период"}
                      </div>
                    </div>

                    {/* Era Overview Description */}
                    <div className="space-y-2">
                      <h4 className="text-xs uppercase font-mono tracking-wider text-stone-400">Описание Эпохи</h4>
                      <div className="text-stone-300 text-sm font-serif leading-relaxed bg-stone-950/50 p-4 rounded-xl border border-stone-800/80">
                        {gameState ? (
                          <HighlightedText text={currentEra.description} gameState={gameState} />
                        ) : (
                          currentEra.description
                        )}
                      </div>
                    </div>

                    {/* Era Events */}
                    <div className="space-y-3">
                      <h4 className="text-xs uppercase font-mono tracking-wider text-amber-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        События, произошедшие в эту эпоху ({eraEvents.length})
                      </h4>
                      {eraEvents.length === 0 ? (
                        <p className="text-xs text-stone-500 italic py-2">Специфических летописных событий для этой эпохи не зарегистрировано.</p>
                      ) : (
                        <div className="relative border-l-2 border-amber-900/50 ml-3 space-y-4">
                          {eraEvents.map((evt, idx) => (
                            <div key={idx} className="relative pl-6">
                              <div className="absolute w-3 h-3 bg-amber-500 rounded-full -left-[7px] top-1.5 shadow-[0_0_8px_rgba(245,158,11,0.5)]"></div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-[10px] font-mono text-amber-400 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-900/50 font-bold">
                                  Год {evt.year}
                                </span>
                                {evt.title && (
                                  <span className="text-xs font-serif font-bold text-amber-200">{evt.title}</span>
                                )}
                              </div>
                              <div className="text-stone-300 text-xs font-serif leading-relaxed">
                                {gameState ? (
                                  <HighlightedText text={evt.description} gameState={gameState} />
                                ) : (
                                  evt.description
                                )}
                              </div>
                              {evt.participants && evt.participants.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {evt.participants.map(p => (
                                    <span key={p} className="text-[10px] px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-stone-400 font-mono">
                                      Участник: {p}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Factions Founded in this Era */}
                    <div className="space-y-3 pt-2">
                      <h4 className="text-xs uppercase font-mono tracking-wider text-indigo-400 flex items-center gap-1.5">
                        <Flag className="w-3.5 h-3.5" />
                        Фракции, основанные в эту эпоху ({eraFactions.length})
                      </h4>
                      {eraFactions.length === 0 ? (
                        <p className="text-xs text-stone-500 italic py-2">Фракций, основанных строго в эту эпоху, в летописях нет.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {eraFactions.map(([k, f]) => {
                            const fac = f as Faction;
                            return (
                              <div key={k} className="p-3.5 bg-stone-900/80 border border-indigo-900/40 rounded-xl space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-serif font-bold text-indigo-200 text-xs">{fac.name}</span>
                                  {fac.foundingYear && (
                                    <span className="text-[10px] font-mono text-stone-400 bg-stone-950 px-2 py-0.5 rounded border border-stone-800">
                                      Осн. {fac.foundingYear} г.
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-stone-300 font-serif leading-relaxed line-clamp-2">{fac.description}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Deities Belonging to this Era */}
                    <div className="space-y-3 pt-2">
                      <h4 className="text-xs uppercase font-mono tracking-wider text-purple-400 flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5" />
                        Боги и Пантеон этой эпохи ({eraDeities.length})
                      </h4>
                      {eraDeities.length === 0 ? (
                        <p className="text-xs text-stone-500 italic py-2">Зародившихся божеств в эту эпоху не зафиксировано.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {eraDeities.map(deity => (
                            <div key={deity.id} className="p-3.5 bg-stone-900/80 border border-purple-900/40 rounded-xl space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-serif font-bold text-purple-200 text-xs">{deity.name}</span>
                                <span className="text-[10px] text-purple-400/90 font-mono bg-purple-950/60 px-2 py-0.5 rounded border border-purple-800/40">
                                  {deity.domain}
                                </span>
                              </div>
                              <p className="text-xs text-stone-300 font-serif leading-relaxed line-clamp-2">{deity.description}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* All Eras Full Timeline View */}
              {selectedEraId === "all" && (
                <div className="space-y-6">
                  {preHistory && (
                    <div className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-2">
                      <h3 className="text-xs uppercase font-mono font-bold text-indigo-400 tracking-wider">
                        Древняя Предыстория и Мифы Мира
                      </h3>
                      <div className="text-stone-300">
                        {gameState ? (
                          <HighlightedText text={preHistory} gameState={gameState} />
                        ) : (
                          <div className="font-serif leading-relaxed whitespace-pre-line text-sm">
                            {preHistory}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Complete Chronological Era Stack */}
                  <div className="space-y-4">
                    <h3 className="text-xs uppercase font-mono font-bold text-amber-400 tracking-wider flex items-center gap-2">
                      <Calendar className="w-4 h-4" />
                      Непрерывная Хроника по Эпохам
                    </h3>

                    {eras.map((era) => {
                      const eraEvents = timelineEvents.filter(e => e.eraId === era.id || e.era === era.name);
                      
                      return (
                        <div key={era.id} className="p-5 rounded-2xl bg-[#141418] border border-stone-800 space-y-3 hover:border-amber-900/40 transition-colors">
                          <div className="flex items-center justify-between border-b border-stone-800/80 pb-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="px-2 py-0.5 rounded bg-amber-950 border border-amber-800 text-amber-400 text-xs font-mono font-bold">
                                Эпоха #{era.order}
                              </span>
                              <h4 className="font-serif font-bold text-amber-200 text-sm">{era.name}</h4>
                            </div>
                            <button
                              onClick={() => setSelectedEraId(era.id)}
                              className="text-xs text-amber-400 hover:text-amber-300 font-mono flex items-center gap-1"
                            >
                              <span>Открыть детали</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <p className="text-xs text-stone-300 font-serif leading-relaxed">{era.description}</p>

                          {eraEvents.length > 0 && (
                            <div className="relative border-l-2 border-stone-800 ml-2 pl-4 space-y-2 pt-1">
                              {eraEvents.map((evt, idx) => (
                                <div key={idx} className="relative">
                                  <div className="absolute w-2 h-2 bg-amber-500 rounded-full -left-[21px] top-1.5"></div>
                                  <div className="text-xs text-stone-300 font-serif">
                                    <span className="text-[10px] font-mono text-amber-400 font-bold mr-2">[{evt.year} г.]</span>
                                    {evt.title ? <strong className="text-amber-200 font-bold mr-1">{evt.title}:</strong> : null}
                                    {evt.description}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-stone-800 flex justify-end bg-[#141418] shrink-0">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-stone-800 hover:bg-stone-700 text-white rounded-xl text-xs font-medium transition-colors"
          >
            Закрыть
          </button>
        </div>

      </div>
    </div>
  );
}
