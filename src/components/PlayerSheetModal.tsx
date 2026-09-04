import React, { useState } from "react";
import { Player, Item, Equipment, EquipSlot, GameState } from "../types/game";
import { WalletDisplay } from "./WalletDisplay";
import { formatRaceDisplayName } from "../core/relational";
import { 
  User, 
  Package, 
  Shield, 
  Heart, 
  Sparkles, 
  X, 
  Sword, 
  Tag, 
  Activity, 
  Dices,
  Trash2,
  Check,
  Flame,
  Zap,
  BookOpen,
  Coins
} from "lucide-react";
import { cn } from "../utils/cn";

interface Props {
  player: Player;
  inventory: Item[];
  equipped: Record<string, Item | undefined>;
  onItemSelect: (item: Item) => void;
  onToggleEquip: (itemId: string) => void;
  onDropItem: (itemId: string) => void;
  onClose: () => void;
  initialTab?: "profile" | "inventory" | "equipment" | "stats";
  gameState?: GameState;
  onOpenEconomyDashboard?: () => void;
  onOpenWalletModal?: () => void;
}

export default function PlayerSheetModal({
  player,
  inventory,
  equipped,
  onItemSelect,
  onToggleEquip,
  onDropItem,
  onClose,
  initialTab = "profile",
  gameState,
  onOpenEconomyDashboard,
  onOpenWalletModal
}: Props) {
  const [activeTab, setActiveTab] = useState<"profile" | "inventory" | "equipment" | "stats">(initialTab);
  const [inventoryCategory, setInventoryCategory] = useState<string>("all");

  const playerHp = player.stats?.hp ?? 100;
  const playerMaxHp = player.stats?.maxHp ?? 100;
  const hpPercent = Math.max(0, Math.min(100, (playerHp / playerMaxHp) * 100));

  const filteredInventory = inventory.filter(item => {
    if (inventoryCategory === "all") return true;
    return item.type === inventoryCategory;
  });

  const slotsList: Array<{ slot: EquipSlot; label: string; icon: any; item?: Item }> = [
    { slot: "head", label: "Голова (Шлем / Капюшон)", icon: Shield, item: equipped.head },
    { slot: "cloak", label: "Плащ / Накидка", icon: Shield, item: equipped.cloak },
    { slot: "chest", label: "Тело (Доспех / Кираса / Одеяние)", icon: Shield, item: equipped.chest },
    { slot: "legs", label: "Ноги (Штаны / Поножи)", icon: Shield, item: equipped.legs },
    { slot: "feet", label: "Обувь (Сапоги / Ботфорты)", icon: Shield, item: equipped.feet },
    { slot: "mainHand", label: "Главная рука (Оружие / Клинок)", icon: Sword, item: equipped.mainHand },
    { slot: "offHand", label: "Вторая рука (Щит / Парирование / Магия)", icon: Shield, item: equipped.offHand },
    { slot: "accessory", label: "Аксессуар (Амулет / Пояс / Кольцо)", icon: Sparkles, item: equipped.accessory },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 font-sans select-none">
      <div className="bg-[#101013] border border-stone-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-stone-200">
        
        {/* Top Header */}
        <div className="p-5 border-b border-stone-800 flex items-center justify-between bg-[#141418] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-950/80 border border-indigo-700/60 flex items-center justify-center text-indigo-400 font-serif font-bold text-xl shadow-inner">
              {player.name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-xl text-white font-bold tracking-wide">{player.name}</h2>
                {player.faction && (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-indigo-950/80 border border-indigo-800/40 text-indigo-300">
                    {player.faction}
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-400 mt-0.5">
                Личная анкета, характеристики D&D, инвентарь и снаряжение
              </p>
            </div>
          </div>

          <button 
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
            title="Закрыть окно"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-stone-800 bg-[#121216] px-4 shrink-0 overflow-x-auto scrollbar-hide">
          {[
            { id: "profile", label: "Анкета и Внешность", icon: User },
            { id: "inventory", label: `Инвентарь (${inventory.length})`, icon: Package },
            { id: "equipment", label: "Снаряжение куклы", icon: Shield },
            { id: "stats", label: "Характеристики и D20", icon: Activity },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "flex items-center gap-2 py-3 px-4 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all whitespace-nowrap",
                  isActive 
                    ? "border-indigo-500 text-indigo-400 bg-indigo-950/20" 
                    : "border-transparent text-stone-400 hover:text-stone-200"
                )}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#0B0B0D]">
          
          {/* TAB 1: PROFILE & APPEARANCE */}
          {activeTab === "profile" && (
            <div className="space-y-6 max-w-2xl mx-auto">
              
              {/* Quick Health & Vitality Card */}
              <div className="p-4 rounded-xl bg-[#141418] border border-stone-800 space-y-3">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-stone-300 flex items-center gap-1.5">
                    <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                    Шкала Жизненных Сил (HP):
                  </span>
                  <span className="font-mono text-sm text-indigo-300 font-bold">
                    {playerHp} / {playerMaxHp}
                  </span>
                </div>
                <div className="w-full bg-stone-900 rounded-full h-3 overflow-hidden border border-stone-800">
                  <div 
                    className={cn(
                      "h-full transition-all duration-300",
                      hpPercent > 50 ? "bg-emerald-500" : hpPercent > 20 ? "bg-amber-500" : "bg-rose-600"
                    )}
                    style={{ width: `${hpPercent}%` }}
                  />
                </div>

                {/* Active Statuses */}
                <div className="pt-2 border-t border-stone-800/60">
                  <div className="text-[11px] font-bold uppercase text-stone-500 mb-2">Активные статусы:</div>
                  {player.statuses && player.statuses.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {player.statuses.map((status, idx) => (
                        <span key={idx} className="px-2.5 py-1 bg-[#1A1A22] border border-stone-700 text-stone-200 text-xs rounded-lg flex items-center gap-1">
                          <Zap className="w-3 h-3 text-amber-400" />
                          {status}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-600 italic">Нет особых эффектов или ранений.</p>
                  )}
                </div>
              </div>

              {/* Wallet Card */}
              {gameState && (
                <WalletDisplay
                  gameState={gameState}
                  onOpenEconomyDashboard={onOpenEconomyDashboard}
                  onOpenWalletModal={onOpenWalletModal}
                />
              )}

              {/* Detailed Physical Aesthetics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#141418] border border-stone-800 min-w-0">
                <div className="space-y-0.5 bg-[#101014] p-2.5 rounded-lg border border-stone-900/60 min-w-0 overflow-hidden">
                  <div className="text-[10px] font-bold text-stone-500 uppercase tracking-wider truncate">Раса:</div>
                  <div className="text-xs font-serif font-semibold text-rose-300 break-words line-clamp-2" title={formatRaceDisplayName(player.race)}>
                    {formatRaceDisplayName(player.race)}
                  </div>
                </div>
                <div className="space-y-0.5 bg-[#101014] p-2.5 rounded-lg border border-stone-900/60 min-w-0 overflow-hidden">
                  <div className="text-[10px] font-bold text-stone-500 uppercase tracking-wider truncate">Пол:</div>
                  <div className="text-xs font-serif font-semibold text-white break-words line-clamp-2" title={player.gender || "Мужской"}>
                    {player.gender || "Мужской"}
                  </div>
                </div>
                <div className="space-y-0.5 bg-[#101014] p-2.5 rounded-lg border border-stone-900/60 min-w-0 overflow-hidden">
                  <div className="text-[10px] font-bold text-stone-500 uppercase tracking-wider truncate">Телосложение:</div>
                  <div className="text-xs font-serif font-semibold text-white break-words line-clamp-2" title={player.bodyType || "Атлетическое"}>
                    {player.bodyType || "Атлетическое"}
                  </div>
                </div>
                <div className="space-y-0.5 bg-[#101014] p-2.5 rounded-lg border border-stone-900/60 min-w-0 overflow-hidden">
                  <div className="text-[10px] font-bold text-stone-500 uppercase tracking-wider truncate">Цвет глаз:</div>
                  <div className="text-xs font-serif font-semibold text-amber-400 break-words line-clamp-2" title={player.eyeColor || "Серые"}>
                    {player.eyeColor || "Серые"}
                  </div>
                </div>
                <div className="space-y-0.5 bg-[#101014] p-2.5 rounded-lg border border-stone-900/60 min-w-0 overflow-hidden">
                  <div className="text-[10px] font-bold text-stone-500 uppercase tracking-wider truncate">Цвет волос:</div>
                  <div className="text-xs font-serif font-semibold text-indigo-300 break-words line-clamp-2" title={player.hairColor || "Темные"}>
                    {player.hairColor || "Темные"}
                  </div>
                </div>
                <div className="space-y-0.5 bg-[#101014] p-2.5 rounded-lg border border-stone-900/60 min-w-0 overflow-hidden">
                  <div className="text-[10px] font-bold text-stone-500 uppercase tracking-wider truncate">Длина волос:</div>
                  <div className="text-xs font-serif font-semibold text-stone-300 break-words line-clamp-2" title={player.hairLength || "Короткая стрижка"}>
                    {player.hairLength || "Короткая стрижка"}
                  </div>
                </div>
                <div className="space-y-0.5 bg-[#101014] p-2.5 rounded-lg border border-stone-900/60 col-span-2 min-w-0 overflow-hidden">
                  <div className="text-[10px] font-bold text-stone-500 uppercase tracking-wider truncate">Одеяние / Экипировка:</div>
                  <div className="text-xs font-serif font-semibold text-emerald-400 break-words leading-relaxed line-clamp-2" title={player.clothing}>
                    {player.clothing || "Простая одежда"}
                  </div>
                </div>
              </div>

              {/* Appearance & Booru tags */}
              <div className="p-5 rounded-xl bg-[#141418] border border-stone-800 space-y-3">
                <div className="flex items-center gap-2 text-xs uppercase font-bold text-indigo-400 tracking-wider">
                  <Sparkles className="w-4 h-4" />
                  Внешний облик персонажа
                </div>
                <p className="text-sm font-serif text-stone-200 leading-relaxed bg-[#101014] p-4 rounded-xl border border-stone-800/80 whitespace-pre-line">
                  {player.appearance || "Внешность не указана."}
                </p>

                {player.booruTags && (
                  <div className="pt-2 border-t border-stone-800/60 space-y-1.5">
                    <div className="flex items-center gap-1 text-[11px] uppercase font-bold text-stone-500">
                      <Tag className="w-3 h-3 text-indigo-400" />
                      Теги внешности (Booru tags):
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {player.booruTags.split(",").map((tag, tIdx) => (
                        <span key={tIdx} className="text-[11px] px-2 py-0.5 bg-[#1C1C24] border border-stone-800 text-indigo-300 rounded font-mono">
                          {tag.trim()}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Biography & Traits */}
              <div className="p-5 rounded-xl bg-[#141418] border border-stone-800 space-y-3">
                <div className="flex items-center gap-2 text-xs uppercase font-bold text-indigo-400 tracking-wider">
                  <BookOpen className="w-4 h-4" />
                  Предыстория, навыки и мотивация
                </div>
                <p className="text-sm font-serif text-stone-200 leading-relaxed bg-[#101014] p-4 rounded-xl border border-stone-800/80 whitespace-pre-line">
                  {player.description || "Биография отсутствует."}
                </p>
              </div>

              {/* Personal Memory / Inner Thoughts */}
              {player.contextMemory && (
                <div className="p-5 rounded-xl bg-[#141418] border border-stone-800 space-y-3">
                  <div className="flex items-center gap-2 text-xs uppercase font-bold text-amber-400 tracking-wider">
                    <Flame className="w-4 h-4" />
                    Внутренние мысли и текущая цель
                  </div>
                  <p className="text-xs font-serif text-stone-300 leading-relaxed italic bg-[#101014] p-3 rounded-xl border border-stone-800/80">
                    "{player.contextMemory}"
                  </p>
                </div>
              )}

            </div>
          )}

          {/* TAB 2: INVENTORY */}
          {activeTab === "inventory" && (
            <div className="space-y-4">
              
              {/* Wallet Bar */}
              {gameState && (
                <WalletDisplay
                  gameState={gameState}
                  onOpenEconomyDashboard={onOpenEconomyDashboard}
                  onOpenWalletModal={onOpenWalletModal}
                />
              )}

              {/* Category Filter Pills */}
              <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-2">
                {[
                  { id: "all", label: "Все предметы" },
                  { id: "weapon", label: "Оружие" },
                  { id: "armor", label: "Броня" },
                  { id: "consumable", label: "Зелья и Еда" },
                  { id: "quest", label: "Квестовые" },
                  { id: "misc", label: "Разное" }
                ].map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setInventoryCategory(cat.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap",
                      inventoryCategory === cat.id 
                        ? "bg-indigo-600 text-white shadow" 
                        : "bg-[#141418] text-stone-400 hover:text-white border border-stone-800"
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Items Grid */}
              {filteredInventory.length === 0 ? (
                <div className="text-center py-16 bg-[#141418] border border-stone-800/60 rounded-2xl">
                  <Package className="w-10 h-10 text-stone-600 mx-auto mb-2 opacity-50" />
                  <p className="text-sm text-stone-400">В этой категории нет предметов.</p>
                  <p className="text-xs text-stone-600 mt-1">Осматривайте сундуки, полки и локации, чтобы найти полезные вещи.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredInventory.map(item => {
                    const isEq = Object.values(player.equipment || {}).includes(item.id);
                    return (
                      <div
                        key={item.id}
                        onClick={() => onItemSelect(item)}
                        className={cn(
                          "p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 group",
                          isEq 
                            ? "bg-indigo-950/30 border-indigo-500/50 shadow-lg shadow-indigo-950/20" 
                            : "bg-[#141418] border-stone-800 hover:border-indigo-500/40"
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between mb-1 gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                              <h4 className="font-semibold text-xs sm:text-sm text-stone-200 group-hover:text-white break-words leading-snug">
                                {item.name}
                              </h4>
                              {isEq && (
                                <span className="text-[9px] px-2 py-0.5 bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 rounded font-medium shrink-0">
                                  Экипировано
                                </span>
                              )}
                              {item.quantity && item.quantity > 1 && (
                                <span className="text-[9px] px-1.5 py-0.5 bg-stone-800 text-stone-300 rounded font-mono shrink-0">
                                  x{item.quantity}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-stone-500 uppercase font-mono shrink-0">{item.type}</span>
                          </div>
                          <p className="text-xs text-stone-400 font-serif break-words leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-stone-800/60 flex items-center justify-between text-xs">
                          {item.equipSlot && (
                            <span className="text-[10px] text-stone-500 capitalize">
                              Слот: {item.equipSlot}
                            </span>
                          )}
                          <div className="flex items-center gap-1.5 ml-auto">
                            {item.equipSlot && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleEquip(item.id);
                                }}
                                className={cn(
                                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors",
                                  isEq 
                                    ? "bg-stone-800 hover:bg-stone-700 text-stone-300" 
                                    : "bg-indigo-600 hover:bg-indigo-500 text-white"
                                )}
                              >
                                {isEq ? "Снять" : "Надеть"}
                              </button>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onDropItem(item.id);
                              }}
                              className="p-1.5 bg-stone-800/80 hover:bg-rose-950/60 text-stone-400 hover:text-rose-400 rounded-lg transition-colors"
                              title="Выбросить на пол"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          )}

          {/* TAB 3: EQUIPMENT DOLL */}
          {activeTab === "equipment" && (
            <div className="max-w-xl mx-auto space-y-3">
              <div className="text-xs text-stone-400 text-center mb-4">
                Слоты экипировки персонажа. Кликните на предмет, чтобы применить или снять его.
              </div>

              {slotsList.map(({ slot, label, icon: Icon, item }) => (
                <div
                  key={slot}
                  onClick={() => item && onItemSelect(item)}
                  className={cn(
                    "p-4 rounded-xl border transition-all flex items-center justify-between gap-4",
                    item 
                      ? "bg-[#16161C] border-stone-700 hover:border-indigo-500/50 cursor-pointer shadow" 
                      : "bg-[#121216] border-stone-800/60 opacity-60"
                  )}
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
                      item ? "bg-indigo-950/60 border-indigo-800/40 text-indigo-400" : "bg-stone-900 border-stone-800 text-stone-600"
                    )}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">{label}</div>
                      <div className={cn("font-medium text-xs sm:text-sm break-words leading-snug mt-0.5", item ? "text-white" : "text-stone-600 italic")}>
                        {item ? item.name : "Пустой слот"}
                      </div>
                    </div>
                  </div>

                  {item && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleEquip(item.id);
                      }}
                      className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white rounded-lg text-xs transition-colors shrink-0"
                    >
                      Снять
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: D&D STATS & SYSTEM */}
          {activeTab === "stats" && (
            <div className="max-w-2xl mx-auto space-y-6">
              
              {/* D20 Mechanics Info */}
              <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-800/40 flex items-center gap-3 text-xs text-indigo-200">
                <Dices className="w-6 h-6 text-indigo-400 shrink-0" />
                <p>
                  Движок использует классическую систему D&D 5e: при опасных проверках бросается D20, к которому прибавляются ваши модификаторы характеристик.
                </p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {player.stats && Object.entries(player.stats).map(([k, v]) => {
                  const mod = Math.floor((v - 10) / 2);
                  const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
                  return (
                    <div key={k} className="p-3.5 bg-[#141418] border border-stone-800 rounded-xl flex flex-col justify-between gap-1">
                      <div className="flex items-center justify-between text-[11px] text-stone-400 uppercase font-semibold">
                        <span>{k}</span>
                        {typeof v === "number" && v >= 1 && v <= 30 && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-indigo-950 text-indigo-300 rounded font-mono">
                            мод: {modStr}
                          </span>
                        )}
                      </div>
                      <div className="text-xl font-bold text-white font-mono">{v}</div>
                    </div>
                  );
                })}
              </div>

            </div>
          )}

        </div>

        {/* Footer */}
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
