import React from "react";
import { useGameStore } from "../store/gameStore";
import { Navigation, Users, Clock, Check, MapPin, Footprints, Compass, ShieldAlert, User } from "lucide-react";
import { cn } from "../utils/cn";

export default function LocationTransitionAlert() {
  const gameState = useGameStore((state) => state.gameState);
  const onAcceptLocationProposal = useGameStore((state) => state.onAcceptLocationProposal);
  const onDeclineLocationProposal = useGameStore((state) => state.onDeclineLocationProposal);

  const proposal = gameState?.pendingLocationProposal;
  if (!proposal) return null;

  // Resolve inviter character
  const inviterChar = proposal.inviterCharacterId && gameState.characters 
    ? gameState.characters[proposal.inviterCharacterId] 
    : null;
  const inviterName = proposal.inviterCharacterName || inviterChar?.name || null;
  const isStranger = proposal.isStranger ?? (inviterChar ? !inviterChar.isCompanion : false);
  const inviterRole = proposal.inviterRole || (isStranger ? "stranger" : "companion");

  const companions = Array.isArray(proposal.accompanyingCharacterNames) && proposal.accompanyingCharacterNames.length > 0
    ? proposal.accompanyingCharacterNames.filter(name => name !== inviterName)
    : [];

  const companionsText = companions.length > 0 
    ? companions.join(", ") 
    : null;

  // Derive badge styling and text
  let badgeLabel = "Предложение пути";
  let badgeClasses = "bg-indigo-950 text-indigo-300 border-indigo-700/80";
  let IconComponent = Navigation;
  let iconContainerClasses = "bg-indigo-500/20 border-indigo-500/50 text-indigo-300";

  if (isStranger || inviterRole === "stranger") {
    badgeLabel = "Приглашение незнакомца";
    badgeClasses = "bg-amber-950 text-amber-300 border-amber-700/80";
    IconComponent = Footprints;
    iconContainerClasses = "bg-amber-500/20 border-amber-500/50 text-amber-300";
  } else if (inviterRole === "guide" || inviterRole === "scout") {
    badgeLabel = "Проводник зовет вперед";
    badgeClasses = "bg-emerald-950 text-emerald-300 border-emerald-700/80";
    IconComponent = Compass;
    iconContainerClasses = "bg-emerald-500/20 border-emerald-500/50 text-emerald-300";
  } else if (inviterRole === "guard" || inviterRole === "captor") {
    badgeLabel = "Требование стражи";
    badgeClasses = "bg-rose-950 text-rose-300 border-rose-700/80";
    IconComponent = ShieldAlert;
    iconContainerClasses = "bg-rose-500/20 border-rose-500/50 text-rose-300";
  } else if (inviterRole === "companion") {
    badgeLabel = "Совет спутника";
    badgeClasses = "bg-indigo-950 text-indigo-300 border-indigo-700/80";
    IconComponent = Users;
    iconContainerClasses = "bg-indigo-500/20 border-indigo-500/50 text-indigo-300";
  }

  const destinationName = proposal.targetLocationName || "новую локацию";

  return (
    <div className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-stone-900/90 via-[#161524] to-stone-900/90 border border-indigo-500/50 shadow-xl shadow-black/50 flex flex-col md:flex-row md:items-center justify-between gap-3 text-stone-200 animate-fadeIn mb-3">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div className={cn("w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 shadow-inner", iconContainerClasses)}>
          <IconComponent className="w-5 h-5 animate-pulse" />
        </div>
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("text-[10px] uppercase font-mono px-2 py-0.5 rounded border font-bold tracking-wider", badgeClasses)}>
              {badgeLabel}
            </span>
            <span className="font-serif font-bold text-white text-xs sm:text-sm md:text-base flex items-center gap-1.5 break-words leading-snug">
              <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              {isStranger && inviterName 
                ? `Последовать за ${inviterName} в: ${destinationName}`
                : `Направиться в: ${destinationName}`}
            </span>
          </div>

          {/* Inviter Role & Details */}
          {inviterName && (
            <div className="flex items-center gap-1.5 text-xs text-amber-300/90 font-medium flex-wrap">
              <User className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                Предложил: <strong className="text-white">{inviterName}</strong>
                {isStranger && <span className="text-[11px] text-stone-400 ml-1">(не состоит в отряде)</span>}
              </span>
            </div>
          )}

          {/* Accompanying party companions */}
          {companionsText && (
            <div className="flex items-center gap-1.5 text-xs text-indigo-200/90 font-medium flex-wrap">
              <Users className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>Ваши спутники рядом: <strong className="text-white">{companionsText}</strong></span>
            </div>
          )}

          {/* Proposal Narrative Text */}
          {proposal.proposalText && (
            <p className="text-xs sm:text-sm text-stone-300 font-serif break-words leading-relaxed bg-black/20 p-2.5 rounded-lg border border-stone-800/60">
              {proposal.proposalText}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 self-end md:self-center shrink-0 pt-2 md:pt-0">
        <button
          onClick={() => onDeclineLocationProposal(proposal.id)}
          className="px-3 py-2 bg-stone-900/90 hover:bg-stone-800 text-stone-300 hover:text-white border border-stone-700/80 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          title="Отказаться от предложения и остаться на текущем месте"
        >
          <Clock className="w-3.5 h-3.5 text-stone-400" />
          Остаться на месте
        </button>
        <button
          onClick={() => onAcceptLocationProposal(proposal.id)}
          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-950/60 whitespace-nowrap"
          title="Принять предложение и отправиться в локацию"
        >
          <Check className="w-3.5 h-3.5" />
          {isStranger ? "Последовать за ним" : "Направиться туда"}
        </button>
      </div>
    </div>
  );
}
