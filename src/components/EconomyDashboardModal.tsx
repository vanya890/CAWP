import React, { useState, useMemo } from "react";
import { 
  X, 
  TrendingUp, 
  Coins, 
  ShoppingBag, 
  History, 
  Globe, 
  Layers, 
  Sparkles, 
  ArrowUpRight, 
  ArrowDownRight,
  Scale,
  Calendar,
  Layers as OverlayIcon,
  Filter,
  Search,
  BookOpen,
  CheckSquare,
  Square,
  BarChart3,
  LineChart as LineChartIcon
} from "lucide-react";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  BarChart, 
  Bar,
  Legend
} from "recharts";
import { GameState, Currency, MarketCommodity, MacroeconomicEvent, Shop, EconomicTransaction } from "../types/game";
import { getPlayerTotalNetWorthRSU } from "../core/economy";
import { useGameStore } from "../store/gameStore";

interface EconomyDashboardModalProps {
  gameState?: GameState;
  onClose: () => void;
  onOpenShop?: (shopId: string) => void;
  onOpenRelationalEntity?: (entityId: string) => void;
}

const SERIES_COLORS = [
  "#f59e0b", // amber
  "#10b981", // emerald
  "#3b82f6", // blue
  "#a855f7", // purple
  "#f43f5e", // rose
  "#06b6d4", // cyan
  "#eab308", // yellow
  "#ec4899"  // pink
];

export const EconomyDashboardModal: React.FC<EconomyDashboardModalProps> = ({
  gameState: propGameState,
  onClose,
  onOpenShop,
  onOpenRelationalEntity
}) => {
  const storeGameState = useGameStore(s => s.gameState);
  const gameState = propGameState || storeGameState;
  
  const [activeTab, setActiveTab] = useState<"currencies" | "commodities" | "events" | "shops" | "transactions">("currencies");
  const [selectedCurrencyId, setSelectedCurrencyId] = useState<string>("");
  const [overlayCurrencyIds, setOverlayCurrencyIds] = useState<string[]>([]);
  const [isMultiOverlayMode, setIsMultiOverlayMode] = useState<boolean>(true);
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [commodityCategoryFilter, setCommodityCategoryFilter] = useState<string>("all");
  const [commoditySearch, setCommoditySearch] = useState<string>("");
  const [shopFilter, setShopFilter] = useState<string>("all");

  const economy = gameState?.economy;
  if (!gameState || !economy) return null;

  const currencies: Record<string, Currency> = economy.currencies || {};
  const commodities: Record<string, MarketCommodity> = economy.standardCommodities || {};
  const shops: Record<string, Shop> = economy.shops || {};
  const transactions: EconomicTransaction[] = economy.transactions || [];
  const macroEvents: MacroeconomicEvent[] = economy.macroEvents || [];
  const player = gameState.player;

  const currencyList = Object.values(currencies);
  const totalRSU = getPlayerTotalNetWorthRSU(player, currencies);
  const activeCurrId = selectedCurrencyId || currencyList[0]?.id || "";
  const activeCurr = currencies[activeCurrId];

  // Active overlay currencies (if multi overlay mode is on, use overlayCurrencyIds or all if empty)
  const effectiveOverlayIds = useMemo(() => {
    if (!isMultiOverlayMode) return [activeCurrId];
    if (overlayCurrencyIds.length === 0) {
      return currencyList.slice(0, 4).map(c => c.id);
    }
    return overlayCurrencyIds;
  }, [isMultiOverlayMode, overlayCurrencyIds, activeCurrId, currencyList]);

  // Toggle currency in multi-overlay
  const toggleOverlayCurrency = (id: string) => {
    if (overlayCurrencyIds.length === 0) {
      const initial = currencyList.slice(0, 4).map(c => c.id);
      if (initial.includes(id)) {
        setOverlayCurrencyIds(initial.filter(x => x !== id));
      } else {
        setOverlayCurrencyIds([...initial, id]);
      }
    } else {
      if (overlayCurrencyIds.includes(id)) {
        if (overlayCurrencyIds.length > 1) {
          setOverlayCurrencyIds(overlayCurrencyIds.filter(x => x !== id));
        }
      } else {
        setOverlayCurrencyIds([...overlayCurrencyIds, id]);
      }
    }
  };

  // Build unified multi-series timeline dataset for Recharts
  const multiSeriesChartData = useMemo(() => {
    // Find all unique dates/time steps across selected currencies
    const steps: { label: string; [currId: string]: any }[] = [];
    const maxStepsCount = Math.max(
      ...effectiveOverlayIds.map(id => currencies[id]?.rateHistory?.length || 1),
      4
    );

    for (let i = 0; i < maxStepsCount; i++) {
      const entry: { label: string; [currId: string]: any } = {
        label: `Т-${i + 1}`
      };

      effectiveOverlayIds.forEach(cId => {
        const curr = currencies[cId];
        if (!curr) return;
        const history = curr.rateHistory || [];
        if (history.length > i) {
          entry[cId] = history[i].rate;
          entry.label = history[i].dateDisplay || `Т-${i + 1}`;
        } else {
          // If less history points, fill with baseRate
          entry[cId] = curr.baseRate;
        }
      });

      steps.push(entry);
    }

    return steps;
  }, [effectiveOverlayIds, currencies]);

  // Single Currency Chart data
  const singleCurrencyChartData = useMemo(() => {
    return activeCurr?.rateHistory?.map((entry, idx) => ({
      name: entry.dateDisplay || `Т-${idx + 1}`,
      rate: entry.rate,
      note: entry.eventNote || "Базовый курс"
    })) || [{ name: "Текущий", rate: activeCurr?.baseRate || 1.0, note: "Стабильный курс" }];
  }, [activeCurr]);

  // Commodities filtering & chart
  const filteredCommodities = useMemo(() => {
    return Object.values(commodities).filter(comm => {
      const matchesCat = commodityCategoryFilter === "all" || comm.category === commodityCategoryFilter;
      const matchesSearch = !commoditySearch.trim() || 
        comm.name.toLowerCase().includes(commoditySearch.toLowerCase()) ||
        comm.description.toLowerCase().includes(commoditySearch.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [commodities, commodityCategoryFilter, commoditySearch]);

  const commodityChartData = useMemo(() => {
    return filteredCommodities.map(comm => ({
      name: comm.name.length > 16 ? comm.name.substring(0, 14) + "..." : comm.name,
      fullName: comm.name,
      priceRSU: comm.standardPriceRSU,
      category: comm.category
    }));
  }, [filteredCommodities]);

  const commodityCategories = useMemo(() => {
    const cats = new Set(Object.values(commodities).map(c => c.category));
    return Array.from(cats);
  }, [commodities]);

  // Filtered Shops
  const filteredShops = useMemo(() => {
    return Object.values(shops).filter(shop => {
      if (shopFilter === "all") return true;
      return shop.type === shopFilter;
    });
  }, [shops, shopFilter]);

  return (
    <div 
      id="economy-dashboard-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto animate-fadeIn"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div 
        id="economy-dashboard-dialog"
        className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-zinc-950 border border-amber-500/30 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Top Header */}
        <div className="flex items-start justify-between p-4 sm:p-6 bg-gradient-to-r from-amber-950/40 via-zinc-900 to-zinc-950 border-b border-amber-500/20">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-xl shadow-inner">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl sm:text-2xl font-bold text-zinc-100">Мировая Экономика и Рынки</h3>
                <span className="px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30 rounded-md">
                  RSU Система
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Единая система паритета валют, потребительских корзин, торговых гильдий и макроэкономических летописей.
              </p>
            </div>
          </div>

          <button
            id="btn-close-economy-dashboard"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Macro Stats Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 sm:px-6 bg-zinc-900/60 border-b border-zinc-800 text-xs">
          <div className="p-2.5 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <div className="text-zinc-400 flex items-center gap-1.5 mb-1">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span>Капитал Героя:</span>
            </div>
            <div className="text-base font-bold text-amber-300 font-mono">
              ~{totalRSU} <span className="text-xs font-normal text-amber-400">RSU</span>
            </div>
          </div>

          <div className="p-2.5 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <div className="text-zinc-400 flex items-center gap-1.5 mb-1">
              <Globe className="w-3.5 h-3.5 text-blue-400" />
              <span>Валют в обращении:</span>
            </div>
            <div className="text-base font-bold text-blue-300 font-mono">
              {Object.keys(currencies).length} ед.
            </div>
          </div>

          <div className="p-2.5 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <div className="text-zinc-400 flex items-center gap-1.5 mb-1">
              <ShoppingBag className="w-3.5 h-3.5 text-emerald-400" />
              <span>Торговых лавок:</span>
            </div>
            <div className="text-base font-bold text-emerald-300 font-mono">
              {Object.keys(shops).length} точек
            </div>
          </div>

          <div className="p-2.5 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <div className="text-zinc-400 flex items-center gap-1.5 mb-1">
              <Calendar className="w-3.5 h-3.5 text-purple-400" />
              <span>Макро-событий:</span>
            </div>
            <div className="text-base font-bold text-purple-300 font-mono">
              {macroEvents.length} в истории
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-zinc-800 bg-zinc-950 px-4 sm:px-6 overflow-x-auto scrollbar-hide">
          <button
            id="tab-econ-currencies"
            onClick={() => setActiveTab("currencies")}
            className={`flex items-center gap-2 pt-3 pb-4 px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === "currencies" ? "border-amber-400 text-amber-300" : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>Валюты и Котировки</span>
          </button>

          <button
            id="tab-econ-commodities"
            onClick={() => setActiveTab("commodities")}
            className={`flex items-center gap-2 pt-3 pb-4 px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === "commodities" ? "border-amber-400 text-amber-300" : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Scale className="w-4 h-4" />
            <span>Потребительская Корзина</span>
          </button>

          <button
            id="tab-econ-events"
            onClick={() => setActiveTab("events")}
            className={`flex items-center gap-2 pt-3 pb-4 px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === "events" ? "border-amber-400 text-amber-300" : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Хроника Макроэкономики ({macroEvents.length})</span>
          </button>

          <button
            id="tab-econ-shops"
            onClick={() => setActiveTab("shops")}
            className={`flex items-center gap-2 pt-3 pb-4 px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === "shops" ? "border-amber-400 text-amber-300" : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Торговцы и Банки ({Object.keys(shops).length})</span>
          </button>

          <button
            id="tab-econ-transactions"
            onClick={() => setActiveTab("transactions")}
            className={`flex items-center gap-2 pt-3 pb-4 px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === "transactions" ? "border-amber-400 text-amber-300" : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <History className="w-4 h-4" />
            <span>История Сделок ({transactions.length})</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 max-h-[62vh]">
          {/* TAB 1: CURRENCIES & DYNAMIC COMPARATIVE CHARTS */}
          {activeTab === "currencies" && (
            <div className="space-y-6">
              {/* Currency Cards List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {currencyList.map((curr, idx) => {
                  const isSelected = curr.id === activeCurrId;
                  const isInOverlay = effectiveOverlayIds.includes(curr.id);
                  const balance = player.wallet?.[curr.id] || 0;
                  const color = SERIES_COLORS[idx % SERIES_COLORS.length];

                  return (
                    <div
                      key={curr.id}
                      onClick={() => {
                        setSelectedCurrencyId(curr.id);
                      }}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                        isSelected 
                          ? "bg-amber-500/10 border-amber-400 shadow-md shadow-amber-500/10" 
                          : "bg-zinc-900/70 border-zinc-800 hover:border-zinc-700"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span 
                                className="w-2.5 h-2.5 rounded-full inline-block shrink-0" 
                                style={{ backgroundColor: color }} 
                              />
                              <h4 className="font-bold text-sm text-zinc-100">{curr.name}</h4>
                              <span className="text-xs font-mono font-bold text-amber-400">{curr.symbol}</span>
                            </div>
                            <span className="text-[11px] text-zinc-400 uppercase tracking-wider font-mono">
                              {curr.code} {curr.isPrimary ? "• Государственная" : "• Торговая"}
                            </span>
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-sm font-bold text-amber-300">1 = {curr.baseRate} RSU</div>
                            <div className="text-[10px] text-zinc-400">У вас: {balance} {curr.symbol}</div>
                          </div>
                        </div>

                        <p className="text-xs text-zinc-400 mt-2 line-clamp-2">
                          {curr.description}
                        </p>
                      </div>

                      <div className="mt-3 pt-2 border-t border-zinc-800/80 flex items-center justify-between text-[11px]">
                        {curr.issuingFactionId && onOpenRelationalEntity ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onClose();
                              onOpenRelationalEntity(curr.issuingFactionId!);
                            }}
                            className="text-amber-400 hover:text-amber-300 flex items-center gap-1"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>{curr.issuingFactionName || "Фракция-эмитент"}</span>
                          </button>
                        ) : (
                          <span className="text-zinc-500">{curr.issuingFactionName || "Без эмитента"}</span>
                        )}

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleOverlayCurrency(curr.id);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border flex items-center gap-1 transition-colors ${
                            isInOverlay 
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/40" 
                              : "bg-zinc-800/50 text-zinc-400 border-zinc-700 hover:text-zinc-200"
                          }`}
                        >
                          {isInOverlay ? <CheckSquare className="w-3 h-3 text-amber-400" /> : <Square className="w-3 h-3" />}
                          <span>На графике</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Dynamic Overlay Chart Section */}
              <div className="p-4 bg-zinc-900/80 border border-zinc-800 rounded-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <OverlayIcon className="w-4 h-4 text-amber-400" />
                      <h4 className="text-sm font-bold text-zinc-100">
                        {isMultiOverlayMode 
                          ? "Сравнительный анализ и наложение курсов валют" 
                          : `Динамика курса: ${activeCurr?.name || "Валюта"}`}
                      </h4>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Курсы относительно Reserve Standard Unit (RSU). Выберите несколько валют для сопоставления динамики.
                    </p>
                  </div>

                  {/* Chart Customization Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      id="btn-toggle-overlay-mode"
                      onClick={() => setIsMultiOverlayMode(!isMultiOverlayMode)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-1.5 ${
                        isMultiOverlayMode 
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40" 
                          : "bg-zinc-800 text-zinc-400 border-zinc-700"
                      }`}
                    >
                      <OverlayIcon className="w-3.5 h-3.5" />
                      <span>{isMultiOverlayMode ? "Режим наложения: ВКЛ" : "Одиночный график"}</span>
                    </button>
                  </div>
                </div>

                {/* Multi-Series Active Currencies Chips */}
                {isMultiOverlayMode && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-zinc-800/60">
                    <span className="text-[11px] text-zinc-500 font-medium">Отображаемые серии:</span>
                    {currencyList.map((c, idx) => {
                      const isActive = effectiveOverlayIds.includes(c.id);
                      const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                      return (
                        <button
                          key={c.id}
                          onClick={() => toggleOverlayCurrency(c.id)}
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition-all ${
                            isActive
                              ? "bg-zinc-800 text-zinc-100 border-zinc-600 shadow-sm"
                              : "bg-zinc-950/60 text-zinc-500 border-zinc-800 opacity-60 hover:opacity-100"
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                          <span>{c.name}</span>
                          <span className="text-[10px] font-mono text-zinc-400">({c.baseRate})</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Recharts Canvas */}
                <div className="h-72 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    {isMultiOverlayMode ? (
                      <LineChart data={multiSeriesChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="label" stroke="#71717a" fontSize={11} />
                        <YAxis stroke="#71717a" fontSize={11} domain={['dataMin - 0.2', 'dataMax + 0.2']} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: "#09090b", borderColor: "#f59e0b", borderRadius: "8px", fontSize: "12px" }}
                          labelStyle={{ color: "#f59e0b", fontWeight: "bold" }}
                        />
                        <Legend 
                          wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                          formatter={(value) => {
                            const found = currencyList.find(c => c.id === value);
                            return found ? `${found.name} (${found.symbol})` : value;
                          }}
                        />
                        {effectiveOverlayIds.map((cId) => {
                          const idx = currencyList.findIndex(c => c.id === cId);
                          const color = SERIES_COLORS[idx % SERIES_COLORS.length] || "#f59e0b";
                          return (
                            <Line 
                              key={cId}
                              type="monotone" 
                              dataKey={cId} 
                              stroke={color} 
                              strokeWidth={2.5}
                              dot={{ fill: color, r: 3.5 }}
                              activeDot={{ r: 6, fill: color }}
                              name={cId}
                            />
                          );
                        })}
                      </LineChart>
                    ) : (
                      <LineChart data={singleCurrencyChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                        <YAxis stroke="#71717a" fontSize={11} domain={['dataMin - 0.2', 'dataMax + 0.2']} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: "#09090b", borderColor: "#f59e0b", borderRadius: "8px", fontSize: "12px" }}
                          labelStyle={{ color: "#f59e0b", fontWeight: "bold" }}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="rate" 
                          stroke="#f59e0b" 
                          strokeWidth={2.5}
                          dot={{ fill: "#f59e0b", r: 4 }}
                          activeDot={{ r: 6, fill: "#fbbf24" }}
                          name="Курс к RSU"
                        />
                      </LineChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: COMMODITIES & BENCHMARK BASKET */}
          {activeTab === "commodities" && (
            <div className="space-y-6">
              {/* Category & Search Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl text-xs">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-amber-400" />
                  <span className="text-zinc-400">Категория:</span>
                  <select
                    id="select-commodity-category"
                    value={commodityCategoryFilter}
                    onChange={(e) => setCommodityCategoryFilter(e.target.value)}
                    className="p-1.5 bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-lg"
                  >
                    <option value="all">Все категории</option>
                    {commodityCategories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="relative min-w-[200px]">
                  <input
                    id="input-search-commodity"
                    type="text"
                    value={commoditySearch}
                    onChange={(e) => setCommoditySearch(e.target.value)}
                    placeholder="Поиск эталонного товара..."
                    className="w-full p-1.5 pl-8 bg-zinc-950 border border-zinc-700 rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
                </div>
              </div>

              {/* Bar Chart */}
              <div className="p-4 bg-zinc-900/80 border border-zinc-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-bold text-zinc-100">Индекс Потребительской Корзины (RSU)</h4>
                    <p className="text-xs text-zinc-400">Эталонная стоимость ключевых товаров и сырья на рынках.</p>
                  </div>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={commodityChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                      <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                      <YAxis stroke="#71717a" fontSize={11} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: "#09090b", borderColor: "#f59e0b", borderRadius: "8px", fontSize: "12px" }}
                        labelStyle={{ color: "#f59e0b", fontWeight: "bold" }}
                      />
                      <Bar dataKey="priceRSU" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Цена в RSU" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Commodity Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {filteredCommodities.map(comm => (
                  <div key={comm.id} className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl space-y-1.5">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-semibold text-xs text-zinc-100">{comm.name}</h4>
                        <span className="text-[10px] text-amber-400/80 uppercase font-mono">{comm.category}</span>
                      </div>
                      <span className="text-xs font-mono font-bold text-amber-300">{comm.standardPriceRSU} RSU</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 line-clamp-2">{comm.description}</p>
                    <div className="pt-1 text-[10px] text-zinc-500 font-mono">
                      Цены в монетах:{" "}
                      {Object.entries(comm.currentAveragePrice || {}).map(([cId, price]) => (
                        <span key={cId} className="mr-2 text-zinc-300">
                          {price} {currencies[cId]?.symbol || "¤"}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: MACROECONOMIC EVENTS CHRONICLE */}
          {activeTab === "events" && (
            <div className="space-y-3">
              {macroEvents.length === 0 ? (
                <div className="py-12 text-center text-zinc-500">
                  История макроэкономических сдвигов пока спокойна.
                </div>
              ) : (
                macroEvents.map(evt => (
                  <div key={evt.id} className="p-4 bg-zinc-900/70 border border-zinc-800 rounded-xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-purple-500/20 text-purple-300 rounded-md">
                          <Layers className="w-4 h-4" />
                        </div>
                        <h4 className="font-bold text-sm text-zinc-100">{evt.title}</h4>
                      </div>
                      <span className="text-xs text-zinc-500 font-mono">{evt.dateDisplay || "Историческая эпоха"}</span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{evt.description}</p>
                    
                    {evt.rateMultipliers && Object.keys(evt.rateMultipliers).length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {Object.entries(evt.rateMultipliers).map(([cId, mult]) => (
                          <span 
                            key={cId} 
                            className={`px-2 py-0.5 text-[11px] font-mono rounded border flex items-center gap-1 ${
                              mult >= 1.0 
                                ? "bg-emerald-950/50 text-emerald-300 border-emerald-500/30" 
                                : "bg-rose-950/50 text-rose-300 border-rose-500/30"
                            }`}
                          >
                            {mult >= 1.0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                            <span>{currencies[cId]?.name || cId}: x{mult}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: SHOPS DIRECTORY */}
          {activeTab === "shops" && (
            <div className="space-y-4">
              {/* Filter */}
              <div className="flex items-center gap-2 p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl text-xs">
                <Filter className="w-4 h-4 text-amber-400" />
                <span className="text-zinc-400">Тип заведения:</span>
                <select
                  id="select-shop-type-filter"
                  value={shopFilter}
                  onChange={(e) => setShopFilter(e.target.value)}
                  className="p-1.5 bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-lg"
                >
                  <option value="all">Все заведения</option>
                  <option value="general">Торговые лавки</option>
                  <option value="blacksmith">Кузницы</option>
                  <option value="apothecary">Аптеки</option>
                  <option value="bank">Банки и Обменники</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredShops.map(shop => {
                  const loc = gameState.locations[shop.locationId];
                  return (
                    <div key={shop.id} className="p-4 bg-zinc-900/80 border border-zinc-800 rounded-xl flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-bold text-sm text-zinc-100">{shop.name}</h4>
                            <span className="text-xs text-amber-400 font-mono">
                              {shop.type === "bank" ? "Банкирский Дом" : shop.type === "blacksmith" ? "Кузница" : shop.type === "apothecary" ? "Аптека" : "Торговая лавка"}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 text-xs bg-zinc-800 text-zinc-300 rounded border border-zinc-700">
                            {shop.inventory?.length || 0} товаров
                          </span>
                        </div>

                        <p className="text-xs text-zinc-400 mt-2 line-clamp-2">{shop.description}</p>

                        <div className="mt-2 text-xs text-zinc-400 flex items-center justify-between">
                          <div>
                            Владелец: <span className="text-zinc-200 font-semibold">{shop.ownerName}</span>
                            {loc && <span className="ml-2 text-zinc-500">• {loc.name}</span>}
                          </div>
                          {shop.ownerCharacterId && onOpenRelationalEntity && (
                            <button
                              onClick={() => {
                                onClose();
                                onOpenRelationalEntity(shop.ownerCharacterId!);
                              }}
                              className="text-amber-400 hover:text-amber-300 flex items-center gap-1 text-[11px]"
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>Досье</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {onOpenShop && (
                        <button
                          onClick={() => {
                            onClose();
                            onOpenShop(shop.id);
                          }}
                          className="mt-4 w-full py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Войти в лавку</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 5: PLAYER TRANSACTIONS LOG */}
          {activeTab === "transactions" && (
            <div className="space-y-2">
              {transactions.length === 0 ? (
                <div className="py-12 text-center text-zinc-500">
                  Вы ещё не совершали торговых сделок или обмена валют.
                </div>
              ) : (
                transactions.map(tx => (
                  <div key={tx.id} className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.5 font-bold uppercase text-[10px] rounded ${
                          tx.type === "buy" ? "bg-rose-500/10 text-rose-300 border border-rose-500/20" :
                          tx.type === "sell" ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20" :
                          "bg-amber-500/10 text-amber-300 border border-amber-500/20"
                        }`}>
                          {tx.type === "buy" ? "Покупка" : tx.type === "sell" ? "Продажа" : "Обмен"}
                        </span>
                        <span className="font-semibold text-zinc-100">{tx.note || tx.itemName || "Сделка"}</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {tx.merchantName ? `Контрагент: ${tx.merchantName} • ` : ""}{tx.locationName}
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      {tx.type === "buy" && (
                        <span className="text-rose-400 font-bold">-{tx.amountPaid} {currencies[tx.fromCurrencyId || ""]?.symbol || "¤"}</span>
                      )}
                      {tx.type === "sell" && (
                        <span className="text-emerald-400 font-bold">+{tx.amountReceived} {currencies[tx.toCurrencyId || ""]?.symbol || "¤"}</span>
                      )}
                      {tx.type === "exchange" && (
                        <span className="text-amber-300 font-bold">
                          {tx.amountPaid} ➔ {tx.amountReceived}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-zinc-950 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
          <div>
            Базовая расчетная единица: <span className="text-amber-300 font-semibold">{economy.baseReserveUnitName}</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg font-medium transition-colors"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
