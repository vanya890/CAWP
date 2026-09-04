import React from "react";
import { Quest } from "../types/game";
import { useGameStore } from "../store/gameStore";
import { Sparkles, Check, Ban, ScrollText, ChevronRight } from "lucide-react";
import { cn } from "../utils/cn";

interface Props {
  onOpenJournal: (questId?: string) => void;
}

export default function QuestOfferAlert({ onOpenJournal }: Props) {
  const gameState = useGameStore(state => state.gameState);
  const onAcceptQuest = useGameStore(state => state.onAcceptQuest);
  const onDeclineQuest = useGameStore(state => state.onDeclineQuest);

  const offeredQuests: Quest[] = gameState?.lore?.quests?.filter(q => q.status === "offered") || [];

  if (offeredQuests.length === 0) return null;

  return (
    <div className="space-y-2 mb-3">
      {offeredQuests.map((quest) => (
        <div
          key={quest.id}
          className="p-3 sm:p-4 rounded-xl bg-gradient-to-r from-amber-950/40 via-[#18151e] to-amber-950/20 border border-amber-600/60 shadow-lg shadow-black/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-stone-200 animate-fadeIn"
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/50 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 animate-pulse" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700 font-bold">
                  Новое предложение
                </span>
                <span className="font-serif font-bold text-white text-sm truncate">
                  {quest.title}
                </span>
                {quest.giverName && (
                  <span className="text-xs text-stone-400 font-sans">
                    (от {quest.giverName})
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-300 line-clamp-1 leading-relaxed">
                {quest.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <button
              onClick={() => onOpenJournal(quest.id)}
              className="px-2.5 py-1.5 text-stone-400 hover:text-stone-200 text-xs hover:bg-stone-800/60 rounded-lg transition-colors flex items-center gap-1 font-mono"
              title="Посмотреть в журнале"
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Журнал</span>
            </button>
            <button
              onClick={() => onDeclineQuest(quest.id)}
              className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-white border border-stone-700/80 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Ban className="w-3.5 h-3.5 text-stone-400" />
              Отклонить
            </button>
            <button
              onClick={() => onAcceptQuest(quest.id)}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-md shadow-amber-950/60"
            >
              <Check className="w-3.5 h-3.5" />
              Принять
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
