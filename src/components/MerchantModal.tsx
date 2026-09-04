import React, { useState } from "react";
import { 
  X, 
  ShoppingBag, 
  Coins, 
  ArrowLeftRight, 
  Percent, 
  ShieldCheck, 
  Sparkles, 
  ChevronRight, 
  Check, 
  AlertCircle,
  Dices,
  Scale,
  DollarSign,
  User,
  MessageSquare,
  BookOpen,
  Shield,
  Flame
} from "lucide-react";
import { GameState, Shop, Item, Currency, Character } from "../types/game";
import { useGameStore } from "../store/gameStore";
import { calculateItemPrice, formatCurrency } from "../core/economy";

interface MerchantModalProps {
  shopId: string;
  onClose: () => void;
  onOpenRelationalEntity?: (entityId: string) => void;
  onOpenEconomyDashboard?: () => void;
}

export const MerchantModal: React.FC<MerchantModalProps> = ({
  shopId,
  onClose,
  onOpenRelationalEntity,
  onOpenEconomyDashboard
}) => {
  const gameState = useGameStore(s => s.gameState);
  const onBuyItemFromShop = useGameStore(s => s.onBuyItemFromShop);
  const onSellItemToShop = useGameStore(s => s.onSellItemToShop);
  const onExchangeCurrency = useGameStore(s => s.onExchangeCurrency);
  const onHaggleWithShop = useGameStore(s => s.onHaggleWithShop);

  const [activeTab, setActiveTab] = useState<"buy" | "sell" | "exchange" | "haggle">("buy");
  const [selectedCurrencyId, setSelectedCurrencyId] = useState<string>("");
  const [exchangeFromCurrId, setExchangeFromCurrId] = useState<string>("");
  const [exchangeToCurrId, setExchangeToCurrId] = useState<string>("");
  const [exchangeAmount, setExchangeAmount] = useState<number>(10);
  const [haggleApproach, setHaggleApproach] = useState<"persuasion" | "intimidation" | "deception">("persuasion");
  const [customSpeech, setCustomSpeech] = useState<string>("");
  const [lastNpcReply, setLastNpcReply] = useState<string | null>(null);
  
  const [actionFeedback, setActionFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isHaggling, setIsHaggling] = useState(false);

  if (!gameState || !gameState.economy || !gameState.economy.shops[shopId]) {
    return null;
  }

  const shop: Shop = gameState.economy.shops[shopId];
  const economy = gameState.economy;
  const currencies: Record<string, Currency> = economy.currencies || {};
  const player = gameState.player;
  const playerWallet: Record<string, number> = player.wallet || {};

  // Resolve living NPC owner character
  const ownerCharacter: Character | undefined = shop.ownerCharacterId && gameState.characters[shop.ownerCharacterId]
    ? gameState.characters[shop.ownerCharacterId]
    : Object.values(gameState.characters || {}).find(c => c.name === shop.ownerName);

  // Default currencies selection
  const primaryCurrency = currencies[shop.primaryCurrencyId] || Object.values(currencies)[0];
  const currentCurrencyId = selectedCurrencyId || primaryCurrency.id;
  const currentCurrency = currencies[currentCurrencyId] || primaryCurrency;

  const acceptedCurrencies = (shop.acceptedCurrencyIds || Object.keys(currencies))
    .map(id => currencies[id])
    .filter(Boolean);

  // Player sellable items (owned by player, not equipped)
  const playerItems = Object.values(gameState.items || {}).filter(
    item => item.ownerId === player.id && !item.isEquipped
  );

  const handleBuy = (itemId: string, quantity: number = 1) => {
    setActionFeedback(null);
    const result = onBuyItemFromShop(shopId, itemId, currentCurrencyId, quantity);
    setActionFeedback({
      type: result.success ? "success" : "error",
      text: result.message
    });
  };

  const handleSell = (itemId: string, quantity: number = 1) => {
    setActionFeedback(null);
    const result = onSellItemToShop(shopId, itemId, currentCurrencyId, quantity);
    setActionFeedback({
      type: result.success ? "success" : "error",
      text: result.message
    });
  };

  const handleExchange = () => {
    setActionFeedback(null);
    const fromId = exchangeFromCurrId || Object.keys(currencies)[0];
    const toId = exchangeToCurrId || Object.keys(currencies)[1] || Object.keys(currencies)[0];
    
    if (fromId === toId) {
      setActionFeedback({ type: "error", text: "Выберите две разные валюты для конвертации." });
      return;
    }

    const result = onExchangeCurrency(shop.type === "bank" ? shopId : null, fromId, toId, exchangeAmount);
    setActionFeedback({
      type: result.success ? "success" : "error",
      text: result.message
    });
  };

  const handleHaggle = () => {
    setIsHaggling(true);
    setActionFeedback(null);
    setTimeout(() => {
      const speech = customSpeech.trim() || undefined;
      const result = onHaggleWithShop(shopId, haggleApproach, speech);
      setIsHaggling(false);
      if (result.npcDialogue) {
        setLastNpcReply(result.npcDialogue);
      }
      setActionFeedback({
        type: result.success ? "success" : "error",
        text: result.narrative.replace(/🎲|\*\*/g, "")
      });
      setCustomSpeech("");
    }, 500);
  };

  return (
    <div 
      id="merchant-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto animate-fadeIn"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div 
        id="merchant-modal-dialog"
        className="relative w-full max-w-4xl max-h-[90vh] flex flex-col bg-zinc-950 border border-amber-500/30 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between p-4 sm:p-5 bg-gradient-to-r from-amber-950/40 via-zinc-900 to-zinc-950 border-b border-amber-500/20">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-xl shadow-inner">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg sm:text-xl font-bold text-zinc-100">{shop.name}</h3>
                <span className="px-2 py-0.5 text-xs font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30 rounded-md">
                  {shop.type === "bank" ? "Банк и Обменник" : shop.type === "blacksmith" ? "Кузница" : shop.type === "apothecary" ? "Аптека" : "Торговая Лавка"}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5 flex items-center gap-2">
                <span>Владелец: <strong className="text-amber-200">{ownerCharacter?.name || shop.ownerName}</strong></span>
                {ownerCharacter && (
                  <span className="text-[11px] px-1.5 py-0.5 bg-zinc-800 text-zinc-300 rounded border border-zinc-700 font-mono">
                    {ownerCharacter.archetype || "Торговец"}
                  </span>
                )}
                {shop.locationId && gameState.locations[shop.locationId] && (
                  <span className="text-zinc-500">• {gameState.locations[shop.locationId].name}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {ownerCharacter && onOpenRelationalEntity && (
              <button
                id="btn-inspect-merchant-wiki"
                onClick={() => {
                  onClose();
                  onOpenRelationalEntity(ownerCharacter.id);
                }}
                className="px-2.5 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                title="Изучить досье торговца в Реляционной Базе Знаний"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Досье NPC</span>
              </button>
            )}

            <button
              id="btn-close-merchant"
              onClick={onClose}
              className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Merchant NPC Dialogue & Status Banner */}
        {ownerCharacter && (
          <div className="px-4 py-2 bg-zinc-900/90 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-zinc-300 min-w-0">
              <div className="p-1 bg-amber-500/10 text-amber-400 rounded-md border border-amber-500/20">
                <User className="w-3.5 h-3.5" />
              </div>
              <div className="truncate">
                <span className="text-zinc-400">Отношение мастера: </span>
                <span className="font-semibold text-amber-300">{ownerCharacter.relationshipStatus || "Нейтральный"}</span>
              </div>
            </div>

            {ownerCharacter.relationshipScales && (
              <div className="flex items-center gap-3 text-[11px] font-mono">
                <span className="flex items-center gap-1 text-emerald-400" title="Доверие торговца">
                  <ShieldCheck className="w-3 h-3" /> Доверие: {ownerCharacter.relationshipScales.trust || 0}%
                </span>
                <span className="flex items-center gap-1 text-blue-400" title="Уважение к вашей силе и статусу">
                  <Shield className="w-3 h-3" /> Уважение: {ownerCharacter.relationshipScales.respect || 0}%
                </span>
                {(ownerCharacter.relationshipScales.hostility || 0) > 0 && (
                  <span className="flex items-center gap-1 text-rose-400" title="Враждебность">
                    <Flame className="w-3 h-3" /> Враждебность: {ownerCharacter.relationshipScales.hostility}%
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Shop & Purse Subheader */}
        <div className="px-4 sm:px-6 py-3 bg-zinc-900/60 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-zinc-300">
              <Coins className="w-4 h-4 text-amber-400" />
              <span>Касса лавки:</span>
              <span className="font-mono font-bold text-amber-300">
                {Object.entries(shop.merchantPurse || {})
                  .map(([cId, val]) => `${val} ${currencies[cId]?.symbol || "¤"}`)
                  .join(", ") || "0"}
              </span>
            </div>

            {shop.haggleStatus?.attempted && (
              <div className={`flex items-center gap-1 px-2 py-0.5 rounded border ${
                shop.haggleStatus.success 
                  ? "bg-emerald-950/60 text-emerald-300 border-emerald-500/40" 
                  : "bg-rose-950/60 text-rose-300 border-rose-500/40"
              }`}>
                <Percent className="w-3 h-3" />
                <span>
                  {shop.haggleStatus.success 
                    ? `Скидка на торг: ${shop.haggleStatus.discountPercent}%` 
                    : "Торг не удался"}
                </span>
              </div>
            )}
          </div>

          {/* Active Payment Currency Selector */}
          <div className="flex items-center gap-2">
            <span className="text-zinc-400">Валюта расчёта:</span>
            <select
              id="select-payment-currency"
              value={currentCurrencyId}
              onChange={(e) => setSelectedCurrencyId(e.target.value)}
              className="px-2.5 py-1 bg-zinc-800 text-amber-200 border border-amber-500/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              {acceptedCurrencies.map(curr => (
                <option key={curr.id} value={curr.id}>
                  {curr.name} ({curr.symbol}) • Баланс: {playerWallet[curr.id] || 0}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Action feedback toast banner */}
        {actionFeedback && (
          <div className={`px-4 py-2.5 flex items-center gap-2 text-xs border-b ${
            actionFeedback.type === "success" 
              ? "bg-emerald-950/50 text-emerald-200 border-emerald-500/30" 
              : "bg-rose-950/50 text-rose-200 border-rose-500/30"
          }`}>
            {actionFeedback.type === "success" ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="break-words">{actionFeedback.text}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex border-b border-zinc-800 bg-zinc-950 px-4 sm:px-6">
          <button
            id="tab-merchant-buy"
            onClick={() => setActiveTab("buy")}
            className={`flex items-center gap-2 py-3 px-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "buy" 
                ? "border-amber-400 text-amber-300" 
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Купить ({shop.inventory?.length || 0})</span>
          </button>

          <button
            id="tab-merchant-sell"
            onClick={() => setActiveTab("sell")}
            className={`flex items-center gap-2 py-3 px-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "sell" 
                ? "border-amber-400 text-amber-300" 
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Продать ({playerItems.length})</span>
          </button>

          <button
            id="tab-merchant-exchange"
            onClick={() => setActiveTab("exchange")}
            className={`flex items-center gap-2 py-3 px-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "exchange" 
                ? "border-amber-400 text-amber-300" 
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Обмен валюты</span>
          </button>

          <button
            id="tab-merchant-haggle"
            onClick={() => setActiveTab("haggle")}
            className={`flex items-center gap-2 py-3 px-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "haggle" 
                ? "border-amber-400 text-amber-300" 
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Dices className="w-4 h-4" />
            <span>Торговаться (D20)</span>
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 max-h-[60vh]">
          {/* TAB 1: BUY FROM SHOP */}
          {activeTab === "buy" && (
            <div className="space-y-3">
              {(!shop.inventory || shop.inventory.length === 0) ? (
                <div className="py-12 text-center text-zinc-500">
                  У торговца в данный момент нет товаров на продажу.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {shop.inventory.map((inv) => {
                    const price = calculateItemPrice(inv.item, currentCurrency, shop, false);
                    const canAfford = (playerWallet[currentCurrencyId] || 0) >= price;

                    return (
                      <div 
                        key={inv.itemId} 
                        className="p-3.5 bg-zinc-900/80 border border-zinc-800 hover:border-amber-500/40 rounded-xl flex flex-col justify-between transition-all"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="font-semibold text-sm text-zinc-100 leading-snug">{inv.item.name}</h4>
                              <span className="text-[11px] text-amber-400/80 uppercase font-mono">
                                {inv.item.type === "weapon" ? "Оружие" : inv.item.type === "armor" ? "Броня" : inv.item.type === "consumable" ? "Расходник" : "Предмет"}
                                {inv.item.equipSlot ? ` • Слот: ${inv.item.equipSlot}` : ""}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 text-xs bg-zinc-800 text-zinc-300 rounded border border-zinc-700">
                              В наличии: {inv.stockQuantity} шт.
                            </span>
                          </div>

                          <p className="text-xs text-zinc-400 mt-2 line-clamp-2 leading-relaxed">
                            {inv.item.description || "Обычный товар хорошего качества."}
                          </p>

                          {/* Stat Modifiers */}
                          {inv.item.statModifiers && Object.keys(inv.item.statModifiers).length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {Object.entries(inv.item.statModifiers).map(([stat, val]) => (
                                <span key={stat} className="px-1.5 py-0.5 text-[10px] font-mono bg-amber-500/10 text-amber-300 rounded border border-amber-500/20">
                                  {stat}: {val > 0 ? `+${val}` : val}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-800/80">
                          <div className="flex items-baseline gap-1">
                            <span className="text-base font-bold text-amber-300 font-mono">{price}</span>
                            <span className="text-xs font-bold text-amber-400">{currentCurrency.symbol}</span>
                            <span className="text-[10px] text-zinc-500 ml-1 font-mono">({inv.item.value || 10} RSU)</span>
                          </div>

                          <button
                            id={`btn-buy-${inv.itemId}`}
                            onClick={() => handleBuy(inv.itemId, 1)}
                            disabled={!canAfford}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                              canAfford 
                                ? "bg-amber-500 hover:bg-amber-400 text-zinc-950 shadow-md shadow-amber-500/20 active:scale-95" 
                                : "bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700"
                            }`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Купить (1 шт.)</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SELL TO SHOP */}
          {activeTab === "sell" && (
            <div className="space-y-3">
              {playerItems.length === 0 ? (
                <div className="py-12 text-center text-zinc-500">
                  В вашем инвентаре нет свободных предметов для продажи (экипированные вещи защищены).
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {playerItems.map((item) => {
                    const sellPrice = calculateItemPrice(item, currentCurrency, shop, true);
                    const merchantCanAfford = (shop.merchantPurse[currentCurrencyId] || 0) >= sellPrice;

                    return (
                      <div 
                        key={item.id} 
                        className="p-3.5 bg-zinc-900/80 border border-zinc-800 hover:border-amber-500/40 rounded-xl flex flex-col justify-between transition-all"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="font-semibold text-sm text-zinc-100">{item.name}</h4>
                              <span className="text-[11px] text-zinc-400 font-mono">
                                Количество: {item.quantity || 1} шт.
                              </span>
                            </div>
                            <span className="px-2 py-0.5 text-xs bg-zinc-800 text-zinc-300 rounded border border-zinc-700">
                              {item.type}
                            </span>
                          </div>

                          <p className="text-xs text-zinc-400 mt-2 line-clamp-2">
                            {item.description || "Предмет из вашего походного мешка."}
                          </p>
                        </div>

                        <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-800/80">
                          <div className="flex items-baseline gap-1">
                            <span className="text-xs text-zinc-400">Скупка:</span>
                            <span className="text-base font-bold text-emerald-400 font-mono">{sellPrice}</span>
                            <span className="text-xs font-bold text-emerald-300">{currentCurrency.symbol}</span>
                          </div>

                          <button
                            id={`btn-sell-${item.id}`}
                            onClick={() => handleSell(item.id, 1)}
                            disabled={!merchantCanAfford}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                              merchantCanAfford 
                                ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 active:scale-95" 
                                : "bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700"
                            }`}
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Продать (1 шт.)</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CURRENCY EXCHANGE / BANK */}
          {activeTab === "exchange" && (
            <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl space-y-6">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-zinc-100">Меняльная Контора и Валютный Паритет</h4>
                  <p className="text-xs text-zinc-400">
                    Комиссия за операцию: <span className="text-amber-300 font-semibold">{shop.bankCommissionPercent || 5}%</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* From currency */}
                <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg space-y-2">
                  <label className="text-xs font-medium text-zinc-400">Отдаете валюту:</label>
                  <select
                    id="select-exchange-from"
                    value={exchangeFromCurrId || acceptedCurrencies[0]?.id}
                    onChange={(e) => setExchangeFromCurrId(e.target.value)}
                    className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-md text-xs text-zinc-100"
                  >
                    {acceptedCurrencies.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.symbol}) • В наличии: {playerWallet[c.id] || 0}
                      </option>
                    ))}
                  </select>

                  <div className="pt-2">
                    <label className="text-xs text-zinc-400">Сумма к обмену:</label>
                    <input
                      id="input-exchange-amount"
                      type="number"
                      min={1}
                      max={playerWallet[exchangeFromCurrId || acceptedCurrencies[0]?.id] || 100}
                      value={exchangeAmount}
                      onChange={(e) => setExchangeAmount(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full mt-1 p-2 bg-zinc-900 border border-zinc-700 rounded-md text-sm font-mono text-amber-300"
                    />
                  </div>
                </div>

                {/* To currency */}
                <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg space-y-2">
                  <label className="text-xs font-medium text-zinc-400">Получаете валюту:</label>
                  <select
                    id="select-exchange-to"
                    value={exchangeToCurrId || acceptedCurrencies[1]?.id || acceptedCurrencies[0]?.id}
                    onChange={(e) => setExchangeToCurrId(e.target.value)}
                    className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-md text-xs text-zinc-100"
                  >
                    {acceptedCurrencies.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.symbol}) • Курс: 1 = {c.baseRate} RSU
                      </option>
                    ))}
                  </select>

                  {/* Realtime calculation preview */}
                  <div className="pt-3">
                    <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-md">
                      <div className="text-[11px] text-zinc-400">Расчетное получение:</div>
                      {(() => {
                        const fromC = currencies[exchangeFromCurrId || acceptedCurrencies[0]?.id];
                        const toC = currencies[exchangeToCurrId || acceptedCurrencies[1]?.id || acceptedCurrencies[0]?.id];
                        if (!fromC || !toC) return <span className="text-xs text-zinc-500">—</span>;
                        const gross = (exchangeAmount * fromC.baseRate) / (toC.baseRate || 1.0);
                        const fee = Math.round((gross * ((shop.bankCommissionPercent || 5) / 100)) * 10) / 10;
                        const net = Math.max(1, Math.floor(gross - fee));
                        return (
                          <div className="text-base font-bold text-amber-300 font-mono mt-0.5">
                            ~{net} {toC.symbol} <span className="text-xs font-normal text-zinc-400">(комиссия: {fee} {toC.symbol})</span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>

              <button
                id="btn-execute-exchange"
                onClick={handleExchange}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Совершить Обмен Валюты</span>
              </button>
            </div>
          )}

          {/* TAB 4: HAGGLE & DIALOGUE (D&D 5E D20 CHECKS WITH LIVING NPC) */}
          {activeTab === "haggle" && (
            <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded-lg">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-zinc-100">
                      Переговоры с торговцем: <span className="text-amber-300">{ownerCharacter?.name || shop.ownerName}</span>
                    </h4>
                    <p className="text-xs text-zinc-400">
                      Сложность убеждения (DC): <span className="text-amber-300 font-mono font-bold">{shop.haggleDifficulty || 13}</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Merchant Latest Speech Bubble */}
              {lastNpcReply && (
                <div className="p-3.5 bg-zinc-950 border border-amber-500/30 rounded-xl text-xs text-zinc-200 leading-relaxed space-y-1 animate-fadeIn">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    <span>{ownerCharacter?.name || shop.ownerName} отвечает:</span>
                  </div>
                  <div className="italic text-zinc-300 whitespace-pre-line">
                    {lastNpcReply}
                  </div>
                </div>
              )}

              {/* D&D Approach Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  id="btn-haggle-persuasion"
                  onClick={() => setHaggleApproach("persuasion")}
                  className={`p-3 text-left rounded-xl border transition-all ${
                    haggleApproach === "persuasion"
                      ? "bg-amber-500/20 border-amber-400 text-zinc-100 shadow-md shadow-amber-500/10"
                      : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="font-semibold text-xs text-amber-300">Убеждение (Харизма)</div>
                  <div className="text-[11px] text-zinc-400 mt-1">Обаятельный диалог, комплименты товару и репутации мастера.</div>
                </button>

                <button
                  id="btn-haggle-intimidation"
                  onClick={() => setHaggleApproach("intimidation")}
                  className={`p-3 text-left rounded-xl border transition-all ${
                    haggleApproach === "intimidation"
                      ? "bg-rose-500/20 border-rose-400 text-zinc-100 shadow-md shadow-rose-500/10"
                      : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="font-semibold text-xs text-rose-300">Запугивание (Сила)</div>
                  <div className="text-[11px] text-zinc-400 mt-1">Давящий взгляд, демонстрация мощи и намек на опасные последствия.</div>
                </button>

                <button
                  id="btn-haggle-deception"
                  onClick={() => setHaggleApproach("deception")}
                  className={`p-3 text-left rounded-xl border transition-all ${
                    haggleApproach === "deception"
                      ? "bg-indigo-500/20 border-indigo-400 text-zinc-100 shadow-md shadow-indigo-500/10"
                      : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="font-semibold text-xs text-indigo-300">Хитрость (Ловкость)</div>
                  <div className="text-[11px] text-zinc-400 mt-1">Указание на мнимые изъяны и рассказы о более дешевых лавках.</div>
                </button>
              </div>

              {/* Roleplay speech input field */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300 flex items-center justify-between">
                  <span>Что вы говорите торговцу? (Опционально)</span>
                  <span className="text-[10px] text-zinc-400">Ролевая реплика для проверки</span>
                </label>
                <div className="relative">
                  <input
                    id="input-haggle-speech"
                    type="text"
                    value={customSpeech}
                    onChange={(e) => setCustomSpeech(e.target.value)}
                    placeholder={
                      haggleApproach === "persuasion"
                        ? "«Мастер, я защищаю здешние тракты от разбойников, уступите немного в цене...»"
                        : haggleApproach === "intimidation"
                        ? "«Ты же не хочешь, чтобы у твоей лавки внезапно начались проблемы со стражей?»"
                        : "«На площади за углом точно такой же клинок отдают на треть дешевле...»"
                    }
                    className="w-full p-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-amber-400 pr-10"
                  />
                  {customSpeech && (
                    <button 
                      onClick={() => setCustomSpeech("")}
                      className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-zinc-300"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {shop.haggleStatus?.rollResult && (
                <div className="p-3 bg-zinc-950 border border-amber-500/30 rounded-lg text-xs font-mono text-amber-200">
                  {shop.haggleStatus.rollResult}
                </div>
              )}

              <button
                id="btn-execute-haggle-roll"
                disabled={isHaggling}
                onClick={handleHaggle}
                className="w-full py-3 bg-gradient-to-r from-purple-600 to-amber-600 hover:from-purple-500 hover:to-amber-500 text-white font-bold text-sm rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
              >
                <Dices className={`w-4 h-4 ${isHaggling ? "animate-spin" : ""}`} />
                <span>{isHaggling ? "Проверка навыка D20..." : "Произнести речь и бросить d20"}</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-zinc-950 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
          <div>
            Ваш баланс:{" "}
            <span className="font-mono font-bold text-amber-300">
              {playerWallet[currentCurrencyId] || 0} {currentCurrency.symbol}
            </span>{" "}
            ({currentCurrency.name})
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg font-medium transition-colors"
          >
            Завершить диалог
          </button>
        </div>
      </div>
    </div>
  );
};
