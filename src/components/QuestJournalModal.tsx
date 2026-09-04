import React, { useState } from "react";
import { Quest, GameState, QuestObjective, QuestStage } from "../types/game";
import { useGameStore } from "../store/gameStore";
import { 
  ScrollText, 
  CheckCircle2, 
  CircleDot, 
  X, 
  Award, 
  MapPin, 
  User, 
  Shield, 
  Clock, 
  Check, 
  Ban, 
  Sparkles, 
  BookOpen,
  ChevronRight,
  HelpCircle,
  Sword
} from "lucide-react";
import { cn } from "../utils/cn";
import HighlightedText from "./HighlightedText";

interface Props {
  onClose: () => void;
  initialQuestId?: string;
}

type QuestFilter = "all" | "offered" | "active" | "completed" | "failed";

export default function QuestJournalModal({ onClose, initialQuestId }: Props) {
  const gameState = useGameStore(state => state.gameState);
  const onAcceptQuest = useGameStore(state => state.onAcceptQuest);
  const onDeclineQuest = useGameStore(state => state.onDeclineQuest);

  const quests: Quest[] = gameState?.lore?.quests || [];
  
  const [filter, setFilter] = useState<QuestFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedQuestId, setSelectedQuestId] = useState<string>(
    initialQuestId || quests[0]?.id || ""
  );

  const filteredQuests = quests.filter(q => {
    if (filter === "offered" && q.status !== "offered") return false;
    if (filter === "active" && q.status !== "active") return false;
    if (filter === "completed" && q.status !== "completed") return false;
    if (filter === "failed" && q.status !== "failed" && q.status !== "declined") return false;

    if (categoryFilter !== "all") {
      const qCat = q.category || (q.type === "main" ? "main" : "side");
      if (qCat !== categoryFilter) return false;
    }

    return true;
  });

  const selectedQuest = quests.find(q => q.id === selectedQuestId) || filteredQuests[0] || null;

  const offeredCount = quests.filter(q => q.status === "offered").length;
  const activeCount = quests.filter(q => q.status === "active").length;
  const completedCount = quests.filter(q => q.status === "completed").length;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 font-sans select-none">
      <div className="bg-[#0f1015] border border-stone-800 rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden text-stone-200">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-800 flex items-center justify-between bg-[#14151c] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-950/50 border border-amber-700/60 flex items-center justify-center text-amber-400">
              <ScrollText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-xl text-white font-bold tracking-wide">
                  Журнал Заданий и Хроники
                </h2>
                <span className="text-[11px] font-mono uppercase bg-amber-950/80 text-amber-300 px-2 py-0.5 rounded border border-amber-800/60">
                  {quests.length} {quests.length === 1 ? "запись" : "записей"}
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Летопись ваших странствий, поручений и сюжетных вех
              </p>
            </div>
          </div>

          <button 
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
            title="Закрыть (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#121319] border-b border-stone-800/80 text-xs shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setFilter("all")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all",
                filter === "all" ? "bg-stone-800 text-white font-bold shadow" : "text-stone-400 hover:text-stone-200 hover:bg-stone-900"
              )}
            >
              Все ({quests.length})
            </button>
            <button
              onClick={() => setFilter("offered")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                filter === "offered" ? "bg-amber-600 text-white font-bold shadow" : "text-amber-400 hover:bg-amber-950/40"
              )}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Предложенные {offeredCount > 0 && `(${offeredCount})`}
            </button>
            <button
              onClick={() => setFilter("active")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                filter === "active" ? "bg-indigo-600 text-white font-bold shadow" : "text-indigo-400 hover:bg-indigo-950/40"
              )}
            >
              <CircleDot className="w-3.5 h-3.5" />
              Активные ({activeCount})
            </button>
            <button
              onClick={() => setFilter("completed")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                filter === "completed" ? "bg-emerald-700 text-white font-bold shadow" : "text-emerald-400 hover:bg-emerald-950/40"
              )}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Выполненные ({completedCount})
            </button>
            <button
              onClick={() => setFilter("failed")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all",
                filter === "failed" ? "bg-rose-900/80 text-white font-bold shadow" : "text-rose-400 hover:bg-rose-950/40"
              )}
            >
              Проваленные / Отклоненные
            </button>
          </div>

          {/* Category Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-stone-500 font-mono text-[11px]">Категория:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-stone-900 border border-stone-800 text-stone-300 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:border-indigo-500 font-sans"
            >
              <option value="all">Все категории</option>
              <option value="main">Главный сюжет</option>
              <option value="faction">Фракции & Гильдии</option>
              <option value="side">Побочные истории</option>
              <option value="bounty">Контракты & Охота</option>
              <option value="misc">Разное</option>
            </select>
          </div>
        </div>

        {/* Main Content: Split Master-Detail */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-hidden bg-[#0a0a0d]">
          
          {/* Left Column: Quest List */}
          <div className="md:col-span-5 border-r border-stone-800/80 flex flex-col h-full overflow-y-auto p-3 space-y-2 bg-[#0e0f14]/60">
            {filteredQuests.length === 0 ? (
              <div className="text-center py-16 px-4 space-y-2">
                <ScrollText className="w-8 h-8 text-stone-700 mx-auto" />
                <p className="text-stone-400 text-xs">Заданий по выбранному фильтру не найдено.</p>
              </div>
            ) : (
              filteredQuests.map(q => {
                const isSelected = selectedQuest?.id === q.id;
                const isOffered = q.status === "offered";
                const isCompleted = q.status === "completed";
                const isFailed = q.status === "failed" || q.status === "declined";

                return (
                  <button
                    key={q.id}
                    onClick={() => setSelectedQuestId(q.id)}
                    className={cn(
                      "w-full text-left p-3 rounded-xl border transition-all flex flex-col gap-1.5 relative group",
                      isSelected
                        ? "bg-[#1c1d27] border-amber-600/70 shadow-lg shadow-black/40"
                        : "bg-[#13141b] border-stone-800/70 hover:bg-[#181922] hover:border-stone-700"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isCompleted && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                        {isOffered && <Sparkles className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />}
                        {isFailed && <Ban className="w-4 h-4 text-rose-400 shrink-0" />}
                        {!isCompleted && !isOffered && !isFailed && <CircleDot className="w-4 h-4 text-indigo-400 shrink-0" />}

                        <span className="font-serif font-bold text-stone-100 text-sm truncate group-hover:text-white">
                          {q.title}
                        </span>
                      </div>

                      {/* Status pill */}
                      <span className={cn(
                        "text-[9px] uppercase font-mono px-2 py-0.5 rounded-full shrink-0 border",
                        isCompleted && "bg-emerald-950 text-emerald-300 border-emerald-800",
                        isOffered && "bg-amber-950 text-amber-300 border-amber-700 font-bold",
                        isFailed && "bg-rose-950 text-rose-300 border-rose-800",
                        !isCompleted && !isOffered && !isFailed && "bg-indigo-950 text-indigo-300 border-indigo-800"
                      )}>
                        {isCompleted ? "Выполнен" : isOffered ? "Предложен" : isFailed ? "Провален" : "Активен"}
                      </span>
                    </div>

                    <p className="text-[11px] text-stone-400 line-clamp-2 leading-relaxed">
                      {q.description}
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-stone-500 font-mono pt-1">
                      <span className="capitalize">
                        {q.category === "main" ? "Главный сюжет" : q.category === "faction" ? "Фракция" : q.category === "bounty" ? "Контракт" : "Побочный"}
                      </span>
                      {q.currentStage !== undefined && (
                        <span>Этап {q.currentStage}</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Column: Selected Quest Detail */}
          <div className="md:col-span-7 flex flex-col h-full overflow-y-auto p-5 sm:p-6 bg-[#0a0a0e] space-y-6">
            {selectedQuest ? (
              <>
                {/* Detail Header */}
                <div className="space-y-3 pb-4 border-b border-stone-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase font-bold font-mono px-2.5 py-0.5 rounded bg-stone-900 border border-stone-800 text-amber-400">
                        {selectedQuest.category === "main" ? "Основная сюжетная линия" : selectedQuest.category === "faction" ? "Задание Фракции" : "Побочное приключение"}
                      </span>
                      {selectedQuest.currentStage !== undefined && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-stone-900/60 border border-stone-800 text-stone-400">
                          Этап #{selectedQuest.currentStage}
                        </span>
                      )}
                    </div>

                    {/* Status Badge */}
                    <span className={cn(
                      "text-xs uppercase font-bold px-3 py-1 rounded-full border",
                      selectedQuest.status === "completed" && "bg-emerald-950 text-emerald-300 border-emerald-700",
                      selectedQuest.status === "offered" && "bg-amber-950 text-amber-300 border-amber-600 animate-pulse",
                      selectedQuest.status === "failed" && "bg-rose-950 text-rose-300 border-rose-700",
                      selectedQuest.status === "active" && "bg-indigo-950 text-indigo-300 border-indigo-700"
                    )}>
                      {selectedQuest.status === "completed" ? "Завершено" : selectedQuest.status === "offered" ? "Ожидает вашего решения" : selectedQuest.status === "failed" ? "Провалено" : "В процессе выполнения"}
                    </span>
                  </div>

                  <h3 className="font-serif text-2xl text-white font-bold tracking-wide">
                    {selectedQuest.title}
                  </h3>

                  {/* Summary / Overview */}
                  <div className="p-3.5 rounded-xl bg-[#14151e] border border-stone-800/80 text-stone-300 text-xs leading-relaxed font-serif">
                    {gameState ? (
                      <HighlightedText text={selectedQuest.description} gameState={gameState} />
                    ) : (
                      selectedQuest.description
                    )}
                  </div>

                  {/* Action Buttons if Offered */}
                  {selectedQuest.status === "offered" && (
                    <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-600/50 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-inner">
                      <div className="space-y-0.5 text-left w-full sm:w-auto">
                        <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          Вам предлагают это поручение!
                        </div>
                        <div className="text-[11px] text-stone-400">
                          Вы можете согласиться взяться за него или отказаться.
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        <button
                          onClick={() => onDeclineQuest(selectedQuest.id)}
                          className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <Ban className="w-3.5 h-3.5 text-stone-400" />
                          Отклонить
                        </button>
                        <button
                          onClick={() => onAcceptQuest(selectedQuest.id)}
                          className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-black font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md shadow-amber-950/60"
                        >
                          <Check className="w-4 h-4" />
                          Принять задание
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Metadata Row */}
                  <div className="flex flex-wrap gap-4 text-xs text-stone-400 pt-1 font-mono">
                    {selectedQuest.giverName && (
                      <div className="flex items-center gap-1.5 bg-stone-900/60 px-2.5 py-1 rounded-lg border border-stone-800/60">
                        <User className="w-3.5 h-3.5 text-stone-400" />
                        <span>Заказчик: <strong className="text-stone-200">{selectedQuest.giverName}</strong></span>
                      </div>
                    )}
                    {selectedQuest.locationId && gameState?.locations[selectedQuest.locationId] && (
                      <div className="flex items-center gap-1.5 bg-stone-900/60 px-2.5 py-1 rounded-lg border border-stone-800/60">
                        <MapPin className="w-3.5 h-3.5 text-stone-400" />
                        <span>Место: <strong className="text-stone-200">{gameState.locations[selectedQuest.locationId].name}</strong></span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Section: Objectives Checklist */}
                <div className="space-y-2.5">
                  <h4 className="text-xs uppercase font-bold text-indigo-400 tracking-wider flex items-center gap-1.5">
                    <CircleDot className="w-4 h-4" />
                    Задачи и цели
                  </h4>

                  <div className="space-y-2">
                    {selectedQuest.objectives && selectedQuest.objectives.length > 0 ? (
                      selectedQuest.objectives.map((obj, idx) => (
                        <div
                          key={obj.id || idx}
                          className={cn(
                            "p-3 rounded-xl border flex items-start gap-3 text-xs transition-all",
                            obj.isCompleted
                              ? "bg-emerald-950/15 border-emerald-900/40 text-stone-400 line-through"
                              : "bg-[#13141c] border-stone-800 text-stone-200 shadow-sm"
                          )}
                        >
                          <div className="mt-0.5">
                            {obj.isCompleted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <div className="w-4 h-4 rounded border border-indigo-500/80 shrink-0 flex items-center justify-center bg-indigo-950/40 text-[10px] text-indigo-300 font-mono">
                                {idx + 1}
                              </div>
                            )}
                          </div>
                          <div className="flex-1">
                            <span className={cn(obj.isCompleted ? "text-stone-500" : "text-stone-200 font-medium")}>
                              {obj.text}
                            </span>
                            {obj.isOptional && (
                              <span className="ml-2 text-[10px] font-mono text-amber-400/80">(Опционально)</span>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-3 rounded-xl bg-[#13141c] border border-stone-800 text-stone-400 text-xs">
                        Нет детализированных подзадач. Следуйте общему описанию квеста.
                      </div>
                    )}
                  </div>
                </div>

                {/* Section: Skyrim Stage Journal / Chronicle */}
                <div className="space-y-2.5">
                  <h4 className="text-xs uppercase font-bold text-amber-400 tracking-wider flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    Хроника дневника (Этапы расследования)
                  </h4>

                  <div className="space-y-3 relative before:absolute before:left-3 before:top-3 before:bottom-3 before:w-0.5 before:bg-stone-800/80">
                    {selectedQuest.stages && selectedQuest.stages.length > 0 ? (
                      selectedQuest.stages.map((st, idx) => (
                        <div key={st.stageId || idx} className="relative pl-8 space-y-1">
                          <div className="absolute left-1.5 top-1.5 w-3.5 h-3.5 rounded-full bg-[#181924] border border-amber-500/80 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                          </div>
                          <div className="p-3.5 rounded-xl bg-[#12131b] border border-stone-800/70 text-xs space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-stone-500 font-mono">
                              <span>Запись этапа #{st.stageId}</span>
                              {st.dateRecorded && <span>{st.dateRecorded}</span>}
                            </div>
                            <p className="text-stone-300 font-serif leading-relaxed italic">
                              "{st.journalEntry}"
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="pl-8 text-xs text-stone-500 italic">
                        Начальная запись в летописи еще формируется.
                      </div>
                    )}
                  </div>
                </div>

                {/* Section: Rewards */}
                {(selectedQuest.reward || selectedQuest.rewards) && (
                  <div className="p-4 rounded-xl bg-amber-950/15 border border-amber-900/40 space-y-2">
                    <h4 className="text-xs uppercase font-bold text-amber-400 tracking-wider flex items-center gap-1.5">
                      <Award className="w-4 h-4" />
                      Награда за завершение
                    </h4>
                    <div className="text-xs text-amber-200 font-mono">
                      {selectedQuest.reward || selectedQuest.rewards?.description || "Опыт и признание в мире"}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-center p-8 text-stone-500 text-xs">
                Выберите квест из списка слева для просмотра деталей.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
