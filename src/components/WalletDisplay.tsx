import React from "react";
import { Coins, TrendingUp, Wallet as WalletIcon, ExternalLink } from "lucide-react";
import { GameState, Currency } from "../types/game";
import { getPlayerTotalNetWorthRSU } from "../core/economy";

interface WalletDisplayProps {
  gameState: GameState;
  onOpenEconomyDashboard?: () => void;
  onOpenWalletModal?: () => void;
  compact?: boolean;
}

export const WalletDisplay: React.FC<WalletDisplayProps> = ({
  gameState,
  onOpenEconomyDashboard,
  onOpenWalletModal,
  compact = false
}) => {
  const economy = gameState.economy;
  const player = gameState.player;
  const currencies: Record<string, Currency> = economy?.currencies || {};
  const wallet: Record<string, number> = player?.wallet || {};

  const totalRSU = getPlayerTotalNetWorthRSU(player, currencies);
  const currencyEntries = Object.entries(wallet).filter(([_, amount]) => amount > 0);

  const handleWalletClick = () => {
    if (onOpenWalletModal) {
      onOpenWalletModal();
    }
  };

  const handleEconomyClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onOpenEconomyDashboard) {
      onOpenEconomyDashboard();
    }
  };

  if (compact) {
    return (
      <button 
        id="player-compact-wallet"
        onClick={handleWalletClick}
        className="flex items-center gap-2 px-2.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 hover:border-amber-500/50 rounded-xl cursor-pointer transition-all shadow-sm group shrink-0"
        title="Кошелёк героя. Нажмите для детального просмотра."
      >
        <div className="p-1 bg-amber-500/20 text-amber-400 rounded-lg group-hover:scale-105 transition-transform shrink-0">
          <Coins className="w-3.5 h-3.5" />
        </div>
        <div className="flex items-center gap-1.5 text-xs font-mono font-bold whitespace-nowrap">
          {currencyEntries.length === 0 ? (
            <span className="text-zinc-400 font-normal">0 монет</span>
          ) : (
            currencyEntries.slice(0, 2).map(([currId, amount]) => {
              const curr = currencies[currId];
              return (
                <span key={currId} className="flex items-center gap-0.5 text-amber-200 shrink-0">
                  <span>{amount}</span>
                  <span className="text-amber-400 font-bold shrink-0">{curr?.symbol || "¤"}</span>
                </span>
              );
            })
          )}
          {currencyEntries.length > 2 && (
            <span className="text-[10px] text-zinc-400 font-normal shrink-0">+{currencyEntries.length - 2}</span>
          )}
        </div>
      </button>
    );
  }

  return (
    <div 
      id="player-full-wallet-card" 
      className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#141418] border border-stone-800 rounded-xl shadow-sm overflow-hidden"
    >
      <div 
        onClick={handleWalletClick}
        className="flex items-center gap-3 cursor-pointer group flex-1 min-w-[140px]"
      >
        <div className="p-2 bg-amber-500/10 rounded-xl text-amber-400 border border-amber-500/20 group-hover:bg-amber-500/20 group-hover:scale-105 transition-all shrink-0">
          <WalletIcon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-stone-200 uppercase tracking-wider group-hover:text-amber-300 transition-colors flex items-center gap-1 truncate">
            Кошелёк Героя
            <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </h4>
          <p className="text-[11px] text-amber-300/80 font-mono flex items-center gap-1.5 mt-0.5 truncate">
            Капитал: <strong className="text-amber-400">~{totalRSU}</strong> <span className="text-stone-500 font-sans text-[10px]">RSU эталон</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t sm:border-t-0 sm:border-l border-stone-800/60 pt-2 sm:pt-0 sm:pl-3 w-full sm:w-auto">
        {onOpenWalletModal && (
          <button
            id="btn-open-wallet-modal-inline"
            onClick={handleWalletClick}
            className="flex-1 sm:flex-none px-3 py-1.5 text-xs font-medium text-amber-200 hover:text-amber-100 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition-colors text-center truncate"
          >
            Сбережения
          </button>
        )}

        {onOpenEconomyDashboard && (
          <button
            id="btn-open-economy-overview"
            onClick={handleEconomyClick}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-lg transition-all truncate"
            title="Мировая биржа и котировки"
          >
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Биржа</span>
          </button>
        )}
      </div>
    </div>
  );
};

