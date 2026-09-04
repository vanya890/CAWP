import React, { useState } from "react";
import { Item, EquipSlot } from "../types/game";
import { Package, Shield, Sparkles, Trash2, Send, X } from "lucide-react";
import { cn } from "../utils/cn";

interface Props {
  item: Item;
  isEquipped: boolean;
  onUseItem?: (item: Item, customAction?: string) => void;
  onToggleEquip?: (item: Item) => void;
  onDropItem?: (item: Item) => void;
  onClose: () => void;
}

export default function ItemActionModal({
  item,
  isEquipped,
  onUseItem,
  onToggleEquip,
  onDropItem,
  onClose
}: Props) {
  const [customActionText, setCustomActionText] = useState("");

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customActionText.trim()) return;
    onUseItem?.(item, customActionText.trim());
    onClose();
  };

  const isEquippable = item.type === "weapon" || item.type === "armor" || !!item.equipSlot;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121214] border border-stone-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-stone-200">
        
        {/* Header */}
        <div className="p-5 border-b border-stone-800 flex items-start justify-between bg-[#161619] gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Package className="w-5 h-5 text-indigo-400 shrink-0 mt-1" />
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-base sm:text-lg text-white font-bold break-words leading-snug">{item.name}</h2>
              <span className="inline-block mt-1 text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 bg-stone-800 text-stone-300 rounded">
                Тип: {item.type} {item.equipSlot ? `(${item.equipSlot})` : ""}
              </span>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800/60 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          <div className="bg-[#18181C] p-4 rounded-xl border border-stone-800 space-y-2">
            <p className="text-sm text-stone-300 leading-relaxed font-serif">
              {item.description || "Обычный предмет без видимых отличительных черт."}
            </p>
            {item.effects && Object.keys(item.effects).length > 0 && (
              <div className="pt-2 border-t border-stone-800 text-xs text-indigo-300 flex flex-wrap gap-2">
                <span className="text-stone-500">Свойства / Эффекты:</span>
                {Object.entries(item.effects).map(([k, v]) => (
                  <span key={k} className="bg-indigo-950/60 border border-indigo-800/40 px-2 py-0.5 rounded">
                    {k}: {String(v)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-3">
            {isEquippable && (
              <button
                onClick={() => {
                  onToggleEquip?.(item);
                  onClose();
                }}
                className={cn(
                  "flex-1 py-2.5 px-4 rounded-xl font-medium text-xs flex items-center justify-center gap-2 transition-colors border",
                  isEquipped 
                    ? "bg-amber-950/40 border-amber-800/50 text-amber-300 hover:bg-amber-900/50" 
                    : "bg-indigo-600 hover:bg-indigo-500 text-white border-transparent"
                )}
              >
                <Shield className="w-4 h-4" />
                {isEquipped ? "Снять снаряжение" : "Надеть / Экипировать"}
              </button>
            )}

            <button
              onClick={() => {
                onUseItem?.(item);
                onClose();
              }}
              className="flex-1 py-2.5 px-4 rounded-xl font-medium text-xs flex items-center justify-center gap-2 bg-[#1E1E22] hover:bg-[#28282D] border border-stone-700 text-stone-200 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-indigo-400" />
              Использовать
            </button>

            <button
              onClick={() => {
                onDropItem?.(item);
                onClose();
              }}
              className="py-2.5 px-3 rounded-xl font-medium text-xs flex items-center justify-center gap-2 bg-red-950/30 hover:bg-red-900/40 border border-red-800/40 text-red-300 transition-colors"
              title="Выбросить на землю в текущей локации"
            >
              <Trash2 className="w-4 h-4" />
              Выбросить
            </button>
          </div>

          {/* Custom Action with Item */}
          <form onSubmit={handleCustomSubmit} className="space-y-2 pt-2 border-t border-stone-800">
            <label className="text-xs font-semibold text-stone-400">
              Особое действие с предметом (свободный ввод)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customActionText}
                onChange={(e) => setCustomActionText(e.target.value)}
                placeholder={`Например: "Бросить ${item.name} в стражника" или "Осмотреть тайник с помощью..."`}
                className="flex-1 bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white placeholder-stone-600 outline-none focus:border-indigo-500/50"
              />
              <button
                type="submit"
                disabled={!customActionText.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-3 h-3" />
                Сделать
              </button>
            </div>
          </form>
        </div>

      </div>
    </div>
  );
}
