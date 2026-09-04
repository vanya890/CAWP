import React from "react";
import { 
  X, 
  Coins, 
  TrendingUp, 
  Building2, 
  ExternalLink, 
  Wallet as WalletIcon, 
  ShieldCheck, 
  ArrowRightLeft
} from "lucide-react";
import { GameState, Currency } from "../types/game";
import { getPlayerTotalNetWorthRSU } from "../core/economy";
import { getCurrentLocation } from "../core/relational";
import { useGameStore } from "../store/gameStore";

interface WalletModalProps {
  gameState?: GameState;
  onClose: () => void;
  onOpenEconomyDashboard?: () => void;
  onOpenShop?: (shopId: string) => void;
  onOpenRelationalEntity?: (entityId: string) => void;
}

export const WalletModal: React.FC<WalletModalProps> = ({
  gameState: propGameState,
  onClose,
  onOpenEconomyDashboard,
  onOpenShop,
  onOpenRelationalEntity
}) => {
  const storeGameState = useGameStore(s => s.gameState);
  const gameState = propGameState || storeGameState;

  if (!gameState) return null;

  const player = gameState.player;
  const economy = gameState.economy;
  const currencies: Record<string, Currency> = economy?.currencies || {};
  const wallet: Record<string, number> = player.wallet || {};

  const totalRSU = getPlayerTotalNetWorthRSU(player, currencies);

  // Group currencies into held vs known
  const heldCurrencies: Array<{ curr: Currency; balance: number; valueRSU: number }> = [];
  const otherCurrencies: Currency[] = [];

  Object.values(currencies).forEach(curr => {
    const balance = wallet[curr.id] || 0;
    if (balance > 0) {
      heldCurrencies.push({
        curr,
        balance,
        valueRSU: Math.round(balance * (curr.baseRate || 1.0) * 10) / 10
      });
    } else {
      otherCurrencies.push(curr);
    }
  });

  // Find local bank if available
  const currentLocation = getCurrentLocation(gameState);
  const bankShopId = currentLocation?.shopIds?.find(id => economy?.shops[id]?.type === "bank");

  return (
    <div 
      id="wallet-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div 
        id="wallet-modal-dialog"
        className="relative w-full max-w-md bg-zinc-950 border border-amber-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 bg-gradient-to-r from-amber-950/40 via-zinc-900 to-zinc-950 border-b border-amber-500/20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-xl shadow-inner">
              <WalletIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                <span>Кошелёк Героя</span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 bg-amber-500/10 text-amber-300 border border-amber-500/30 rounded">
                  {player.name || "Странник"}
                </span>
              </h3>
              <p className="text-[11px] text-zinc-400">
                Личные денежные сбережения и сертификаты
              </p>
            </div>
          </div>

          <button
            id="btn-close-wallet-modal"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Capital Summary Banner */}
        <div className="p-4 bg-gradient-to-b from-amber-950/20 to-zinc-900/40 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>Совокупный капитал</span>
            </div>
            <div className="text-2xl font-black text-amber-300 font-mono mt-0.5 flex items-baseline gap-1.5">
              ~{totalRSU.toLocaleString("ru-RU")}
              <span className="text-xs font-semibold text-amber-400 tracking-wide">RSU</span>
            </div>
          </div>

          {onOpenEconomyDashboard && (
            <button
              id="btn-wallet-open-dashboard"
              onClick={() => {
                onClose();
                onOpenEconomyDashboard();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-medium rounded-xl transition-all shadow-sm"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Биржа и Рынки</span>
            </button>
          )}
        </div>

        {/* Currency List Body */}
        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {heldCurrencies.length === 0 ? (
            <div className="text-center py-8 text-xs text-zinc-500">
              <Coins className="w-8 h-8 text-zinc-600 mx-auto mb-2 opacity-50" />
              Ваш кошелёк пуст. Заработайте монеты, выполняя поручения или продавая трофеи.
            </div>
          ) : (
            heldCurrencies.map(({ curr, balance, valueRSU }) => (
              <div 
                key={curr.id}
                className="p-3 bg-zinc-900/80 hover:bg-zinc-900 border border-zinc-800/80 rounded-xl transition-all flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-amber-400 font-mono">{curr.symbol}</span>
                    <h4 className="text-sm font-semibold text-zinc-100 truncate">{curr.name}</h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-zinc-400">
                    <span className="font-mono text-zinc-300">{curr.code}</span>
                    <span>•</span>
                    <span>1 = {curr.baseRate} RSU</span>
                    {curr.issuingFactionName && (
                      <>
                        <span>•</span>
                        <span 
                          onClick={() => {
                            if (curr.issuingFactionId && onOpenRelationalEntity) {
                              onClose();
                              onOpenRelationalEntity(curr.issuingFactionId);
                            }
                          }}
                          className={`truncate max-w-[140px] ${curr.issuingFactionId ? "text-emerald-400 hover:underline cursor-pointer" : "text-zinc-400"}`}
                        >
                          {curr.issuingFactionName}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-base font-bold text-zinc-100 font-mono">
                    {balance.toLocaleString("ru-RU")} <span className="text-amber-400 text-xs">{curr.symbol}</span>
                  </div>
                  <div className="text-[10px] text-zinc-400 font-mono">
                    ≈ {valueRSU} RSU
                  </div>
                </div>
              </div>
            ))
          )}

          {/* Other Known Currencies (Collapsed list) */}
          {otherCurrencies.length > 0 && (
            <div className="pt-2 border-t border-zinc-800/60">
              <div className="text-[10px] uppercase font-bold text-zinc-400 mb-2 px-1">
                Другие мировые валюты
              </div>
              <div className="space-y-1.5">
                {otherCurrencies.map(curr => (
                  <div 
                    key={curr.id}
                    className="px-2.5 py-1.5 bg-zinc-950/60 border border-zinc-900 rounded-lg flex items-center justify-between text-xs text-zinc-400"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-amber-400/70 font-mono">{curr.symbol}</span>
                      <span className="truncate">{curr.name}</span>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-400 shrink-0">
                      1 = {curr.baseRate} RSU (0 {curr.symbol})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 bg-zinc-950 border-t border-zinc-800 flex items-center justify-between gap-2">
          {bankShopId && onOpenShop ? (
            <button
              id="btn-wallet-visit-bank"
              onClick={() => {
                onClose();
                onOpenShop(bankShopId);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-semibold rounded-xl transition-colors"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Посетить Банк / Менялу</span>
            </button>
          ) : (
            <div className="text-[11px] text-zinc-400 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-zinc-400" />
              <span>Обмен монет доступен в Банкирских домах</span>
            </div>
          )}

          <button
            onClick={onClose}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-medium rounded-xl border border-zinc-800 transition-colors"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
