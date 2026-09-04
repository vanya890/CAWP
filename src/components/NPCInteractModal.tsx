import React, { useState } from "react";
import { Character, Faction, StatusEffect, Item } from "../types/game";
import { Users, MessageSquare, Shield, Send, X, Heart, Brain, Tag, Sparkles, Target, Activity, Plus, Trash2, EyeOff, EarOff, VolumeX, Lock, Shirt, Package, Unlock, Sword, ShieldAlert, ShoppingBag, Coins } from "lucide-react";
import { cn } from "../utils/cn";
import { useGameStore } from "../store/gameStore";
import { 
  getCharacterActiveStatusEffects, 
  getCharacterEquippedItems,
  getCharacterTotalStats,
  checkCharacterRestrictions, 
  PRESET_STATUS_EFFECTS,
  PRESET_EQUIPMENT_TEMPLATES 
} from "../core/statusEffects";

interface Props {
  character: Character;
  faction?: Faction | null;
  onTalk: (character: Character, message: string) => void;
  onToggleParty?: (character: Character) => void;
  onClose: () => void;
  onOpenShop?: (shopId: string) => void;
}

export default function NPCInteractModal({ character, faction, onTalk, onToggleParty, onClose, onOpenShop }: Props) {
  const [talkInput, setTalkInput] = useState("");
  const [activeTab, setActiveTab] = useState<"dialogue" | "statuses" | "equipment" | "memory" | "profile" | "relationships">("dialogue");
  const { gameState, onAddCharacterStatus, onRemoveCharacterStatus, onToggleEquipCharacter, onCreateAndEquipItemOnCharacter } = useGameStore();

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!talkInput.trim()) return;
    onTalk(character, talkInput.trim());
    onClose();
  };

  const handleHookClick = (hook: string) => {
    onTalk(character, hook);
    onClose();
  };

  const itemsRecord = gameState?.items || {};
  const equippedItems = getCharacterEquippedItems(character, itemsRecord);
  const totalStats = getCharacterTotalStats(character, itemsRecord);
  const activeEffects = getCharacterActiveStatusEffects(character, itemsRecord);
  const restrictions = checkCharacterRestrictions(character, itemsRecord);

  const hp = totalStats.hp ?? character.stats?.hp ?? 50;
  const maxHp = totalStats.maxHp ?? character.stats?.maxHp ?? hp;
  const memories = character.memory || (character.contextMemory ? [character.contextMemory] : []);
  const rawTags = character.booruTags || "";
  const booruTags = Array.isArray(rawTags) ? rawTags : (typeof rawTags === "string" ? rawTags.split(",").map(t => t.trim()).filter(Boolean) : []);
  const isCompanion = Boolean(character.isCompanion);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-[#121215] border border-stone-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-stone-200 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-800 flex items-start justify-between bg-[#161619] shrink-0 gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-11 h-11 rounded-xl bg-indigo-950/60 border border-indigo-700/50 flex items-center justify-center text-indigo-400 font-serif font-bold text-xl shadow-inner shrink-0 mt-0.5">
              {character.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-base sm:text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                <span className="break-words leading-snug">{character.name}</span>
                {character.archetype && (
                  <span className="text-[11px] font-sans font-normal text-amber-300 bg-amber-950/60 border border-amber-800/40 px-2 py-0.5 rounded-full shrink-0">
                    {character.archetype}
                  </span>
                )}
                {isCompanion && (
                  <span className="text-[10px] font-sans font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-700/50 px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                    <Users className="w-3 h-3 text-emerald-400" />
                    Напарник
                  </span>
                )}
              </h2>
              <div className="flex items-center gap-2 mt-1 text-[11px] flex-wrap">
                {character.race && (
                  <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 bg-indigo-950/80 text-indigo-300 border border-indigo-700/30 rounded flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
                    Раса: {character.race}
                  </span>
                )}
                {character.faction && (
                  <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 bg-stone-800 text-stone-300 rounded flex items-center gap-1">
                    <Shield className="w-2.5 h-2.5 text-indigo-400" />
                    {character.faction}
                  </span>
                )}
                <span className="text-[10px] font-mono text-stone-400 flex items-center gap-1">
                  <Heart className="w-2.5 h-2.5 text-rose-500 fill-rose-500" />
                  HP: {hp}/{maxHp}
                </span>
              </div>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-stone-800 bg-[#101013] text-xs shrink-0">
          <button
            onClick={() => setActiveTab("dialogue")}
            className={cn(
              "flex-1 py-2.5 font-medium transition-colors flex items-center justify-center gap-1.5",
              activeTab === "dialogue" ? "text-indigo-400 border-b-2 border-indigo-500 bg-indigo-950/20" : "text-stone-400 hover:text-stone-200"
            )}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Диалог
          </button>
          <button
            onClick={() => setActiveTab("statuses")}
            className={cn(
              "flex-1 py-2.5 font-medium transition-colors flex items-center justify-center gap-1.5 relative",
              activeTab === "statuses" ? "text-rose-400 border-b-2 border-rose-500 bg-rose-950/20" : "text-stone-400 hover:text-stone-200"
            )}
          >
            <Activity className="w-3.5 h-3.5" />
            Эффекты ({activeEffects.length})
          </button>
          <button
            onClick={() => setActiveTab("equipment")}
            className={cn(
              "flex-1 py-2.5 font-medium transition-colors flex items-center justify-center gap-1.5",
              activeTab === "equipment" ? "text-cyan-400 border-b-2 border-cyan-500 bg-cyan-950/20" : "text-stone-400 hover:text-stone-200"
            )}
          >
            <Shirt className="w-3.5 h-3.5" />
            Экипировка ({equippedItems.length})
          </button>
          <button
            onClick={() => setActiveTab("memory")}
            className={cn(
              "flex-1 py-2.5 font-medium transition-colors flex items-center justify-center gap-1.5",
              activeTab === "memory" ? "text-purple-400 border-b-2 border-purple-500 bg-purple-950/20" : "text-stone-400 hover:text-stone-200"
            )}
          >
            <Brain className="w-3.5 h-3.5" />
            Память ({memories.length})
          </button>
          <button
            onClick={() => setActiveTab("profile")}
            className={cn(
              "flex-1 py-2.5 font-medium transition-colors flex items-center justify-center gap-1.5",
              activeTab === "profile" ? "text-amber-400 border-b-2 border-amber-500 bg-amber-950/20" : "text-stone-400 hover:text-stone-200"
            )}
          >
            <Tag className="w-3.5 h-3.5" />
            Досье
          </button>
          <button
            onClick={() => setActiveTab("relationships")}
            className={cn(
              "flex-1 py-2.5 font-medium transition-colors flex items-center justify-center gap-1.5",
              activeTab === "relationships" ? "text-rose-400 border-b-2 border-rose-500 bg-[#31151a]" : "text-stone-400 hover:text-stone-200"
            )}
          >
            <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
            Связи
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {activeTab === "dialogue" && (
            <>
              <div className="bg-[#18181C] p-4 rounded-xl border border-stone-800 space-y-2">
                <p className="text-xs sm:text-sm text-stone-300 leading-relaxed font-serif">
                  {character.description || "Загадочный житель этого места."}
                </p>
                {getCharacterActiveStatusEffects(character).length > 0 && (
                  <div className="pt-2 border-t border-stone-800 flex flex-wrap gap-1.5">
                    {getCharacterActiveStatusEffects(character).map((eff, i) => (
                      <span key={i} className="text-[10px] px-2 py-0.5 bg-stone-900 border border-stone-700 text-amber-300 rounded flex items-center gap-1">
                        <span>{eff.icon || "✨"}</span>
                        <span>{eff.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Restriction Warnings */}
              {(!checkCharacterRestrictions(character).canSpeak || !checkCharacterRestrictions(character).canSee || !checkCharacterRestrictions(character).canUseHands) && (
                <div className="bg-amber-950/30 border border-amber-800/50 p-3 rounded-xl text-xs text-amber-200/90 space-y-1">
                  <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" /> Активные физические ограничения:
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-200/80">
                    {!checkCharacterRestrictions(character).canSpeak && <li>Кляп/безречие: речи нет, только мычание ("Ммм! Мпф-гхм!")</li>}
                    {!checkCharacterRestrictions(character).canSee && <li>Завязаны глаза: персонаж слеп к происходящему</li>}
                    {!checkCharacterRestrictions(character).canHear && <li>Заткнуты уши: персонаж глух к обращениям</li>}
                    {!checkCharacterRestrictions(character).canUseHands && <li>Связанные руки: персонаж не может орудовать руками</li>}
                  </ul>
                </div>
              )}

              {/* Dialogue Hooks */}
              {character.dialogueHooks && character.dialogueHooks.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                    <MessageSquare className="w-3 h-3" />
                    Возможные темы для беседы:
                  </label>
                  <div className="flex flex-col gap-1.5">
                    {character.dialogueHooks.map((hook, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleHookClick(hook)}
                        className="text-left px-3.5 py-2.5 bg-[#18181C] hover:bg-indigo-950/40 border border-stone-800 hover:border-indigo-500/40 rounded-xl text-xs text-stone-300 hover:text-white transition-all font-serif"
                      >
                        «{hook}»
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Merchant / Shop Encounter Quick Action */}
              {(() => {
                const npcShop = Object.values(gameState?.economy?.shops || {}).find(
                  s => s.ownerCharacterId === character.id || 
                       s.ownerName?.toLowerCase() === character.name?.toLowerCase() ||
                       (character.locationId && s.locationId === character.locationId && /(?:торгов|купец|лавоч|банкир|менял|кузнец|алхимик|трактирщик)/i.test(character.name + " " + (character.description || "")))
                );
                if (npcShop && onOpenShop) {
                  return (
                    <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                          <ShoppingBag className="w-4 h-4 text-amber-400" />
                          <span>{npcShop.name}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          Товаров: {npcShop.inventory?.length || 0} шт. • Доступен торг (D20) и обмен валюты
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          onClose();
                          onOpenShop(npcShop.id);
                        }}
                        className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs rounded-lg shadow transition-all flex items-center gap-1.5 shrink-0"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>Торговать</span>
                      </button>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Direct Input */}
              <form onSubmit={handleSend} className="space-y-2 pt-2 border-t border-stone-800">
                <label className="text-xs font-semibold text-stone-400">
                  Сказать или сделать что-то с {character.name}:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={talkInput}
                    onChange={(e) => setTalkInput(e.target.value)}
                    placeholder={`Например: "Спросить о местных слухах" или "Предложить сделку"`}
                    className="flex-1 bg-[#18181C] border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-stone-600 outline-none focus:border-indigo-500/50 font-serif"
                  />
                  <button
                    type="submit"
                    disabled={!talkInput.trim()}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Сказать
                  </button>
                </div>
              </form>
            </>
          )}

          {activeTab === "statuses" && (
            <div className="space-y-4">
              {/* Header explanation */}
              <div className="bg-rose-950/20 border border-rose-800/40 p-3.5 rounded-xl text-xs text-rose-200/90 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5 mb-1 text-rose-300">
                  <Activity className="w-4 h-4 text-rose-400" />
                  Управление Статусами и Ограничениями NPC
                </div>
                Эффекты сохраняются в реляционной базе данных и напрямую блокируют/модифицируют возможности NPC (речь, зрение, слух, действия) и его характеристики каждый ход.
              </div>

              {/* Current Active Effects */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-amber-400" />
                  Текущие эффекты ({activeEffects.length}):
                </div>

                {activeEffects.length === 0 ? (
                  <div className="p-4 bg-[#18181C] border border-stone-800/80 rounded-xl text-xs text-stone-500 text-center italic">
                    На персонаже нет активных статусов и ограничений
                  </div>
                ) : (
                  <div className="grid gap-2">
                    {activeEffects.map((eff) => (
                      <div key={eff.id} className="p-3 bg-[#18181C] border border-stone-800 rounded-xl flex items-start justify-between gap-3">
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-base">{eff.icon || "✨"}</span>
                            <span className="text-xs font-bold text-white">{eff.name}</span>
                            <span className="text-[10px] px-2 py-0.5 bg-stone-900 border border-stone-700/80 text-stone-400 rounded-full font-mono uppercase">
                              {eff.category || "status"}
                            </span>
                            {eff.durationTurns !== undefined && eff.durationTurns > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-amber-950/80 border border-amber-800/50 text-amber-300 rounded font-mono">
                                {eff.durationTurns} ходов
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-stone-300 font-serif leading-snug">
                            {eff.description}
                          </p>

                          {/* Restrictions Tags */}
                          {eff.restrictions && Object.keys(eff.restrictions).length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {eff.restrictions.canSpeak === false && (
                                <span className="text-[10px] px-2 py-0.5 bg-rose-950/80 text-rose-300 border border-rose-800/50 rounded flex items-center gap-1">
                                  <VolumeX className="w-2.5 h-2.5" /> Безречие (Мычание)
                                </span>
                              )}
                              {eff.restrictions.canSee === false && (
                                <span className="text-[10px] px-2 py-0.5 bg-purple-950/80 text-purple-300 border border-purple-800/50 rounded flex items-center gap-1">
                                  <EyeOff className="w-2.5 h-2.5" /> Слепота
                                </span>
                              )}
                              {eff.restrictions.canHear === false && (
                                <span className="text-[10px] px-2 py-0.5 bg-indigo-950/80 text-indigo-300 border border-indigo-800/50 rounded flex items-center gap-1">
                                  <EarOff className="w-2.5 h-2.5" /> Глухота
                                </span>
                              )}
                              {eff.restrictions.canUseHands === false && (
                                <span className="text-[10px] px-2 py-0.5 bg-amber-950/80 text-amber-300 border border-amber-800/50 rounded flex items-center gap-1">
                                  <Lock className="w-2.5 h-2.5" /> Руки связаны
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          onClick={() => onRemoveCharacterStatus(character.id, eff.id)}
                          className="p-1.5 text-stone-500 hover:text-rose-400 hover:bg-rose-950/30 border border-transparent hover:border-rose-800/40 rounded-lg transition-colors shrink-0"
                          title="Снять статус"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Preset Toggle Actions */}
              <div className="space-y-2 pt-3 border-t border-stone-800">
                <div className="text-xs font-semibold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  Быстрое наложение пресетов и ограничений:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(PRESET_STATUS_EFFECTS).map(([key, preset]) => {
                    const isAlreadyActive = activeEffects.some(e => e.id === preset.id || e.name.toLowerCase() === preset.name.toLowerCase());
                    return (
                      <button
                        key={key}
                        onClick={() => {
                          if (isAlreadyActive) {
                            onRemoveCharacterStatus(character.id, preset.id);
                          } else {
                            onAddCharacterStatus(character.id, preset);
                          }
                        }}
                        className={cn(
                          "p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 text-xs",
                          isAlreadyActive
                            ? "bg-rose-950/40 border-rose-700/60 text-rose-200 hover:bg-rose-900/50"
                            : "bg-[#18181C] border-stone-800 text-stone-300 hover:border-indigo-500/50 hover:bg-indigo-950/20"
                        )}
                      >
                        <div className="flex items-center gap-2 overflow-hidden">
                          <span className="text-sm shrink-0">{preset.icon}</span>
                          <span className="font-medium truncate">{preset.name}</span>
                        </div>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-stone-900 border border-stone-800 text-stone-400">
                          {isAlreadyActive ? "Снять" : "Наложить"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === "equipment" && (
            <div className="space-y-4">
              {/* Header description */}
              <div className="bg-cyan-950/20 border border-cyan-800/40 p-3.5 rounded-xl text-xs text-cyan-200/90 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5 mb-1 text-cyan-300">
                  <Shirt className="w-4 h-4 text-cyan-400" />
                  Реляционная Экипировка и Предметы NPC
                </div>
                Все предметы надеваемые на персонажа сохраняются в реляционной базе данных. Они модифицируют характеристики и накладывают реальные физические эффекты и ограничения (кандалы -&gt; связанные руки, кляп -&gt; мычание вместо речи, слепота).
              </div>

              {/* Total Stats Summary */}
              <div className="p-3 bg-[#18181C] border border-stone-800 rounded-xl space-y-1.5 text-xs">
                <div className="font-semibold text-stone-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-cyan-400" />
                  Характеристики с учетом экипировки:
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                  <div className="bg-stone-900/80 p-2 rounded border border-stone-800/80 text-stone-300">
                    <span className="text-stone-500 block text-[9px] uppercase font-sans">Защита / Броня</span>
                    <span className="font-bold text-cyan-300">{totalStats.armor || 0}</span>
                  </div>
                  <div className="bg-stone-900/80 p-2 rounded border border-stone-800/80 text-stone-300">
                    <span className="text-stone-500 block text-[9px] uppercase font-sans">Ловкость</span>
                    <span className={cn("font-bold", (totalStats.agility || 10) < 10 ? "text-rose-400" : "text-emerald-300")}>
                      {totalStats.agility || 10}
                    </span>
                  </div>
                  <div className="bg-stone-900/80 p-2 rounded border border-stone-800/80 text-stone-300">
                    <span className="text-stone-500 block text-[9px] uppercase font-sans">Сила</span>
                    <span className="font-bold text-amber-300">{totalStats.strength || 10}</span>
                  </div>
                </div>
              </div>

              {/* Currently Equipped Items */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-cyan-400" />
                  Экипировано на персонаже ({equippedItems.length}):
                </div>

                {equippedItems.length === 0 ? (
                  <div className="p-4 bg-[#18181C] border border-stone-800/80 rounded-xl text-xs text-stone-500 text-center italic">
                    На персонаже нет надетой брони, одежды или устройств
                  </div>
                ) : (
                  <div className="grid gap-2">
                    {equippedItems.map((item) => (
                      <div key={item.id} className="p-3 bg-[#18181C] border border-stone-800 rounded-xl flex items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white">{item.name}</span>
                            <span className="text-[10px] px-2 py-0.5 bg-cyan-950/80 border border-cyan-800/50 text-cyan-300 rounded font-mono uppercase">
                              {item.equipSlot || item.slot || item.type}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-300 font-serif leading-snug">
                            {item.description}
                          </p>

                          {/* Stat Modifiers */}
                          {item.statModifiers && Object.keys(item.statModifiers).length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {Object.entries(item.statModifiers).map(([stat, val]) => (
                                <span key={stat} className={cn(
                                  "text-[10px] px-2 py-0.5 rounded font-mono border",
                                  (val as number) >= 0 ? "bg-emerald-950/60 border-emerald-800/50 text-emerald-300" : "bg-rose-950/60 border-rose-800/50 text-rose-300"
                                )}>
                                  {stat}: {(val as number) >= 0 ? `+${val}` : val}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Status Effects Provided */}
                          {item.statusEffectsProvided && item.statusEffectsProvided.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {item.statusEffectsProvided.map((eff: any, idx: number) => {
                                const effName = typeof eff === "string" ? eff : eff.name;
                                return (
                                  <span key={idx} className="text-[10px] px-2 py-0.5 bg-amber-950/80 border border-amber-800/50 text-amber-300 rounded flex items-center gap-1">
                                    <Lock className="w-2.5 h-2.5" />
                                    <span>Эффект: {effName}</span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <button
                          onClick={() => onToggleEquipCharacter(character.id, item.id)}
                          className="p-1.5 text-stone-500 hover:text-rose-400 hover:bg-rose-950/30 border border-transparent hover:border-rose-800/40 rounded-lg transition-colors shrink-0"
                          title="Снять предмет / Ограничение"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Preset Equipment Quick Toggle */}
              <div className="space-y-2 pt-3 border-t border-stone-800">
                <div className="text-xs font-semibold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  Надеть снаряжение / устройство из базы данных:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.entries(PRESET_EQUIPMENT_TEMPLATES).map(([key, template]) => {
                    const isEquipped = equippedItems.some(i => i.name.toLowerCase() === template.name?.toLowerCase());
                    return (
                      <button
                        key={key}
                        onClick={() => {
                          if (isEquipped) {
                            const found = equippedItems.find(i => i.name.toLowerCase() === template.name?.toLowerCase());
                            if (found) onToggleEquipCharacter(character.id, found.id);
                          } else {
                            onCreateAndEquipItemOnCharacter(character.id, template);
                          }
                        }}
                        className={cn(
                          "p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 text-xs",
                          isEquipped
                            ? "bg-rose-950/40 border-rose-700/60 text-rose-200 hover:bg-rose-900/50"
                            : "bg-[#18181C] border-stone-800 text-stone-300 hover:border-cyan-500/50 hover:bg-cyan-950/20"
                        )}
                      >
                        <div className="overflow-hidden space-y-0.5">
                          <div className="font-medium truncate text-white">{template.name}</div>
                          <div className="text-[10px] text-stone-400 truncate font-serif">{template.description}</div>
                        </div>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-stone-900 border border-stone-800 text-stone-400">
                          {isEquipped ? "Снять" : "Надеть"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === "memory" && (
            <div className="space-y-3">
              <div className="bg-purple-950/20 border border-purple-800/40 p-3 rounded-xl text-xs text-purple-300 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5 mb-1">
                  <Brain className="w-4 h-4 text-purple-400" />
                  Изолированная RAG-Память персонажа
                </div>
                Каждый NPC обладает автономным контекстным пулом воспоминаний, недоступным другим персонажам.
              </div>

              {character.secretGoal && (
                <div className="bg-[#18181C] border border-amber-800/40 p-3.5 rounded-xl space-y-1">
                  <div className="text-[10px] uppercase font-bold text-amber-400 flex items-center gap-1">
                    <Target className="w-3.5 h-3.5" />
                    Тайная Цель (Скрытый Мотив):
                  </div>
                  <p className="text-xs text-stone-300 font-serif">
                    {character.secretGoal}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[10px] uppercase font-bold text-stone-500">
                  Хроника Воспоминаний ({memories.length}):
                </div>
                {memories.length === 0 ? (
                  <p className="text-xs text-stone-600 italic">Персонаж пока не накопил особых воспоминаний о вас.</p>
                ) : (
                  memories.map((mem, idx) => (
                    <div key={idx} className="bg-[#18181C] border border-stone-800/80 p-3 rounded-xl text-xs text-stone-300 font-serif leading-relaxed">
                      • {mem}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === "profile" && (
            <div className="space-y-4">
              {/* Detailed Physical Aesthetics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-[#121215] border border-stone-800/80 rounded-xl">
                <div className="space-y-0.5 bg-stone-900/50 p-2 rounded-lg border border-stone-800/50">
                  <div className="text-[9px] font-bold text-stone-500 uppercase tracking-wider">Пол:</div>
                  <div className="text-xs font-serif font-semibold text-white">{character.gender || "Мужской"}</div>
                </div>
                <div className="space-y-0.5 bg-stone-900/50 p-2 rounded-lg border border-stone-800/50">
                  <div className="text-[9px] font-bold text-stone-500 uppercase tracking-wider">Телосложение:</div>
                  <div className="text-xs font-serif font-semibold text-white">{character.bodyType || "Атлетическое"}</div>
                </div>
                <div className="space-y-0.5 bg-stone-900/50 p-2 rounded-lg border border-stone-800/50">
                  <div className="text-[9px] font-bold text-stone-500 uppercase tracking-wider">Цвет глаз:</div>
                  <div className="text-xs font-serif font-semibold text-amber-400">{character.eyeColor || "Карие"}</div>
                </div>
                <div className="space-y-0.5 bg-stone-900/50 p-2 rounded-lg border border-stone-800/50">
                  <div className="text-[9px] font-bold text-stone-500 uppercase tracking-wider">Цвет волос:</div>
                  <div className="text-xs font-serif font-semibold text-indigo-300">{character.hairColor || "Черные"}</div>
                </div>
                <div className="space-y-0.5 bg-stone-900/50 p-2 rounded-lg border border-stone-800/50">
                  <div className="text-[9px] font-bold text-stone-500 uppercase tracking-wider">Длина волос:</div>
                  <div className="text-xs font-serif font-semibold text-stone-300">{character.hairLength || "Короткая"}</div>
                </div>
                <div className="space-y-0.5 bg-stone-900/50 p-2 rounded-lg border border-stone-800/50 col-span-2 sm:col-span-1">
                  <div className="text-[9px] font-bold text-stone-500 uppercase tracking-wider">Одежда:</div>
                  <div className="text-xs font-serif font-semibold text-emerald-400 truncate" title={character.clothing}>{character.clothing || "Обычная одежда"}</div>
                </div>
              </div>

              <div className="bg-[#18181C] border border-stone-800 p-4 rounded-xl space-y-3">
                {character.race && (
                  <div>
                    <div className="text-[10px] uppercase font-bold text-stone-500">Раса / Наследие:</div>
                    <div className="text-sm font-serif font-semibold text-white mt-0.5">
                      {character.race}
                    </div>
                  </div>
                )}

                <div className={character.race ? "pt-2 border-t border-stone-800/60" : ""}>
                  <div className="text-[10px] uppercase font-bold text-stone-500">Роль в сюжете:</div>
                  <div className="text-sm font-serif font-semibold text-white mt-0.5">
                    {character.plotRelevance || "Загадочная личность"}
                  </div>
                </div>

                {character.currentAgenda && (
                  <div className="pt-2 border-t border-stone-800/60">
                    <div className="text-[10px] uppercase font-bold text-stone-500">Текущая цель / Повестка:</div>
                    <div className="text-sm font-serif text-stone-300 mt-0.5 leading-relaxed italic">
                      {character.currentAgenda}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-stone-800/60">
                  <div className="text-[10px] uppercase font-bold text-stone-500">Архетип личности:</div>
                  <div className="text-sm font-serif font-semibold text-white mt-0.5">
                    {character.personalityArchetype || character.archetype || "Свободный путник"} {character.personality ? `• ${character.personality}` : ""}
                  </div>
                </div>

                {character.dialogueStyle && (
                  <div className="pt-2 border-t border-stone-800/60">
                    <div className="text-[10px] uppercase font-bold text-stone-500">Стиль речи / Манера поведения:</div>
                    <div className="text-sm font-serif text-stone-300 mt-0.5 leading-relaxed">
                      {character.dialogueStyle}
                    </div>
                  </div>
                )}

                {character.backstory && (
                  <div className="pt-2 border-t border-stone-800/60 space-y-3">
                    <div className="text-[10px] uppercase font-bold text-stone-500 flex items-center gap-1.5">
                      <Brain className="w-3.5 h-3.5 text-indigo-400" />
                      Личная Предыстория (Главы истории):
                    </div>
                    {typeof character.backstory === "object" ? (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold text-indigo-300 bg-indigo-950/40 px-2 py-0.5 rounded border border-indigo-800/30 w-fit">ГЛАВА 1: ИСТОКИ</div>
                          <div className="text-sm font-serif text-stone-300 leading-relaxed bg-stone-900/40 p-3 rounded-lg border border-stone-800/50 italic">
                            {character.backstory.chapter1_origins}
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold text-amber-300 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/30 w-fit">ГЛАВА 2: ПЕРЕЛОМНЫЙ МОМЕНТ</div>
                          <div className="text-sm font-serif text-stone-300 leading-relaxed bg-stone-900/40 p-3 rounded-lg border border-stone-800/50 italic">
                            {character.backstory.chapter2_turningPoint}
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold text-emerald-300 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800/30 w-fit">ГЛАВА 3: ТЕКУЩИЕ МОТИВЫ</div>
                          <div className="text-sm font-serif text-stone-300 leading-relaxed bg-stone-900/40 p-3 rounded-lg border border-stone-800/50 italic">
                            {character.backstory.chapter3_currentMotives}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm font-serif text-stone-300 mt-1 leading-relaxed bg-stone-900/50 p-3 rounded-lg border border-stone-800/80 italic">
                        {character.backstory}
                      </div>
                    )}
                  </div>
                )}

                {character.personalityNuances && (
                  <div className="pt-2 border-t border-stone-800/60">
                    <div className="text-[10px] uppercase font-bold text-stone-500">Психологический профиль / Нюансы:</div>
                    <div className="text-sm font-serif text-stone-300 mt-0.5 leading-relaxed">
                      {character.personalityNuances}
                    </div>
                  </div>
                )}

                {character.visualQuirks && (
                  <div className="pt-2 border-t border-stone-800/60">
                    <div className="text-[10px] uppercase font-bold text-stone-500">Особые приметы / Привычки:</div>
                    <div className="text-sm font-serif text-stone-300 mt-0.5 leading-relaxed">
                      {character.visualQuirks}
                    </div>
                  </div>
                )}

                {booruTags.length > 0 && (
                  <div className="pt-2 border-t border-stone-800/80">
                    <div className="text-[10px] uppercase font-bold text-stone-500 mb-1.5 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-indigo-400" />
                      Booru-Теги внешности:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {booruTags.map((tag, idx) => (
                        <span key={idx} className="px-2.5 py-1 bg-stone-900 border border-stone-800 rounded-lg text-xs font-mono text-stone-400">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Party Recruitment Button */}
              {onToggleParty && (
                <div className="pt-2">
                  <button
                    onClick={() => {
                      onToggleParty(character);
                    }}
                    className={cn(
                      "w-full py-2.5 px-4 rounded-xl font-medium text-xs flex items-center justify-center gap-2 transition-all border shadow-sm",
                      isCompanion 
                        ? "bg-amber-950/40 border-amber-800/50 text-amber-300 hover:bg-amber-900/60" 
                        : "bg-emerald-600 hover:bg-emerald-500 text-white border-transparent"
                    )}
                  >
                    <Users className="w-4 h-4" />
                    {isCompanion ? "Попросить покинуть группу" : "Пригласить в отряд (Напарник)"}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "relationships" && (
            <div className="space-y-5">
              {/* Псевдонимы и титулы */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-indigo-400" />
                  Имена, псевдонимы и титулы
                </div>
                
                <div className="bg-[#18181C] border border-stone-800 p-3.5 rounded-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-stone-800 pb-2">
                    <div className="text-xs text-stone-400">Основное имя:</div>
                    <div className="text-xs font-bold text-white bg-indigo-950/60 border border-indigo-800/40 px-2.5 py-0.5 rounded-md">
                      {character.name}
                    </div>
                  </div>

                  {character.aliases && character.aliases.length > 0 ? (
                    <div className="space-y-2">
                      <div className="text-[10px] text-stone-500 uppercase font-bold">Известен также как:</div>
                      <div className="grid gap-2">
                        {character.aliases.map((alias, idx) => (
                          <div key={idx} className="p-2.5 bg-stone-900/50 border border-stone-800/80 rounded-lg flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-serif font-bold text-stone-200">«{alias.name}»</span>
                              <span className={cn(
                                "text-[9px] uppercase font-bold px-1.5 py-0.5 rounded",
                                alias.isTitle 
                                  ? "bg-amber-950/60 border border-amber-800/40 text-amber-300" 
                                  : "bg-stone-800 border border-stone-700/80 text-stone-300"
                              )}>
                                {alias.isTitle ? "Титул / Должность" : "Псевдоним / Имя"}
                              </span>
                            </div>
                            {alias.description && (
                              <p className="text-[11px] text-stone-400 italic">
                                {alias.description}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-stone-500 italic text-center py-2">
                      Персонаж известен только под своим настоящим именем.
                    </div>
                  )}
                </div>
              </div>

              {/* Шкалы отношений с игроком */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                  Шкалы отношений с вами
                </div>

                {(() => {
                  const scales = character.relationshipScales || { trust: 0, affection: 0, respect: 0, hostility: 0 };
                  
                  const renderScaleBar = (value: number, leftColor: string, rightColor: string, accentColor: string) => {
                    const percentage = ((value + 100) / 200) * 100;
                    return (
                      <div className="space-y-1">
                        <div className="relative h-2.5 w-full bg-stone-950 rounded-full overflow-hidden border border-stone-800/80">
                          <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-stone-700 z-10" />
                          <div 
                            className={cn("absolute top-0 bottom-0 rounded-full", accentColor)}
                            style={{
                              left: value >= 0 ? "50%" : `${percentage}%`,
                              right: value >= 0 ? `${100 - percentage}%` : "50%",
                            }}
                          />
                        </div>
                        <div className="flex justify-between text-[9px] font-mono text-stone-500">
                          <span>-100</span>
                          <span className="text-stone-300 font-bold">{value > 0 ? `+${value}` : value}</span>
                          <span>+100</span>
                        </div>
                      </div>
                    );
                  };

                  let summaryStatus = "Загадочные чувства";
                  let summaryIcon = "🔮";
                  let summaryClass = "bg-stone-950 border border-stone-800 text-stone-300";

                  if (scales.hostility >= 35 && scales.affection >= 35) {
                    summaryStatus = "Сложные чувства: заклятые враги, связанные запретным влечением";
                    summaryIcon = "❤️‍🔥";
                    summaryClass = "bg-[#45121a] border-rose-800/60 text-rose-300";
                  } else if (scales.hostility >= 35 && scales.respect >= 35) {
                    summaryStatus = "Уважаемый противник: благородная вражда и соперничество";
                    summaryIcon = "⚔️";
                    summaryClass = "bg-amber-950/40 border-amber-800/60 text-amber-300";
                  } else if (scales.trust >= 35 && scales.affection >= 35) {
                    summaryStatus = "Пылающие союзники: абсолютное доверие и взаимная влюбленность";
                    summaryIcon = "💖";
                    summaryClass = "bg-pink-950/40 border-pink-800/60 text-pink-300";
                  } else if (scales.trust >= 35 && scales.respect >= 35) {
                    summaryStatus = "Верные партнеры: непоколебимое доверие и профессиональное почтение";
                    summaryIcon = "🤝";
                    summaryClass = "bg-emerald-950/40 border-emerald-800/60 text-emerald-300";
                  } else if (scales.hostility >= 40 && scales.respect < -35) {
                    summaryStatus = "Презренный враг: ненависть без капли уважения";
                    summaryIcon = "👿";
                    summaryClass = "bg-red-950/40 border-red-800/60 text-red-300";
                  } else if (scales.trust < -35 && scales.hostility >= 30) {
                    summaryStatus = "Предательский соперник: коварство, недоверие и враждебность";
                    summaryIcon = "🕷️";
                    summaryClass = "bg-purple-950/40 border-purple-800/60 text-purple-300";
                  } else {
                    const maxScale = Math.max(Math.abs(scales.trust), Math.abs(scales.affection), Math.abs(scales.respect), Math.abs(scales.hostility));
                    if (maxScale < 15) {
                      summaryStatus = "Нейтральный интерес: равнодушное отношение";
                      summaryIcon = "😐";
                    } else if (maxScale === Math.abs(scales.hostility) && scales.hostility >= 15) {
                      summaryStatus = "Враждебность: настроен против вас";
                      summaryIcon = "😡";
                      summaryClass = "bg-rose-950/30 border-rose-900/40 text-rose-200";
                    } else if (maxScale === Math.abs(scales.trust) && scales.trust >= 15) {
                      summaryStatus = "Доверие: видит в вас надежного товарища";
                      summaryIcon = "🟢";
                      summaryClass = "bg-emerald-950/20 border-emerald-900/30 text-emerald-200";
                    } else if (maxScale === Math.abs(scales.respect) && scales.respect >= 15) {
                      summaryStatus = "Уважение: признает ваши заслуги и ум";
                      summaryIcon = "⭐";
                      summaryClass = "bg-amber-950/20 border-amber-900/30 text-amber-200";
                    } else if (maxScale === Math.abs(scales.affection) && scales.affection >= 15) {
                      summaryStatus = "Симпатия: теплое, дружеское расположение";
                      summaryIcon = "🌸";
                      summaryClass = "bg-pink-950/20 border-pink-900/30 text-pink-200";
                    }
                  }

                  const getTrustLabel = (val: number) => {
                    if (val < -50) return "Параноидальное недоверие";
                    if (val < -15) return "Подозрительность / Сомнения";
                    if (val <= 15) return "Осторожный нейтралитет";
                    if (val <= 50) return "Растущее доверие";
                    return "Слепая преданность";
                  };

                  const getAffectionLabel = (val: number) => {
                    if (val < -50) return "Глубокое отвращение / Презрение";
                    if (val < -15) return "Холодность / Неприязнь";
                    if (val <= 15) return "Равнодушие";
                    if (val <= 50) return "Теплая привязанность";
                    return "Пылающая влюбленность";
                  };

                  const getRespectLabel = (val: number) => {
                    if (val < -50) return "Полное неуважение / Насмешка";
                    if (val < -15) return "Пренебрежение";
                    if (val <= 15) return "Нейтральное отношение";
                    if (val <= 50) return "Уважение к поступкам";
                    return "Безграничное почтение";
                  };

                  const getHostilityLabel = (val: number) => {
                    if (val < -50) return "Абсолютное миролюбие";
                    if (val < -15) return "Мирное согласие";
                    if (val <= 15) return "Пассивный покой";
                    if (val <= 50) return "Соперничество / Вызов";
                    return "Жажда крови (Смертельный враг)";
                  };

                  return (
                    <div className="bg-[#18181C] border border-stone-800 p-4 rounded-xl space-y-4">
                      {/* Summary status tag */}
                      <div className={cn("p-3 rounded-lg text-xs font-medium flex items-center gap-2 font-serif leading-snug", summaryClass)}>
                        <span className="text-lg shrink-0">{summaryIcon}</span>
                        <span>{summaryStatus}</span>
                      </div>

                      <div className="grid gap-3.5 pt-2">
                        {/* Trust */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-emerald-400 font-medium flex items-center gap-1">🤝 Доверие</span>
                            <span className="text-[11px] text-stone-400">{getTrustLabel(scales.trust)}</span>
                          </div>
                          {renderScaleBar(scales.trust, "bg-rose-500", "bg-emerald-500", "bg-emerald-500")}
                        </div>

                        {/* Affection */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-pink-400 font-medium flex items-center gap-1">💖 Симпатия / Романтика</span>
                            <span className="text-[11px] text-stone-400">{getAffectionLabel(scales.affection)}</span>
                          </div>
                          {renderScaleBar(scales.affection, "bg-indigo-950", "bg-pink-500", "bg-pink-500")}
                        </div>

                        {/* Respect */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-amber-400 font-medium flex items-center gap-1">⭐ Уважение</span>
                            <span className="text-[11px] text-stone-400">{getRespectLabel(scales.respect)}</span>
                          </div>
                          {renderScaleBar(scales.respect, "bg-stone-800", "bg-amber-500", "bg-amber-500")}
                        </div>

                        {/* Hostility */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-red-400 font-medium flex items-center gap-1">⚔️ Враждебность / Соперничество</span>
                            <span className="text-[11px] text-stone-400">{getHostilityLabel(scales.hostility)}</span>
                          </div>
                          {renderScaleBar(scales.hostility, "bg-emerald-950", "bg-red-500", "bg-red-500")}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Связи между NPC */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-indigo-400" />
                  Связи с другими персонажами мира
                </div>

                <div className="bg-[#18181C] border border-stone-800 p-3.5 rounded-xl space-y-3">
                  {(() => {
                    const worldRelationships = gameState?.lore?.npcRelationships || [];
                    const charRelationships = worldRelationships.filter(
                      (r: any) => r.npc1Id === character.id || r.npc2Id === character.id
                    );

                    if (charRelationships.length === 0) {
                      return (
                        <div className="text-xs text-stone-500 italic text-center py-3">
                          У персонажа нет зафиксированных отношений с другими жителями мира.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-2">
                        {charRelationships.map((r: any, idx: number) => {
                          const otherId = r.npc1Id === character.id ? r.npc2Id : r.npc1Id;
                          const otherChar = gameState?.characters?.[otherId];
                          const otherName = otherChar?.name || otherId;

                          return (
                            <div key={idx} className="p-2.5 bg-stone-900/50 border border-stone-800/80 rounded-lg flex items-center justify-between gap-3 text-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-7 h-7 rounded bg-stone-800 flex items-center justify-center font-bold text-stone-400 shrink-0">
                                  {otherName.charAt(0)}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-medium text-white truncate">{otherName}</div>
                                  <div className="text-[10px] text-stone-400 truncate">{otherChar?.archetype || "Житель"}</div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="px-2 py-0.5 bg-indigo-950/50 border border-indigo-900/40 text-indigo-300 rounded text-[10px]">
                                  {r.relationship}
                                </span>
                                <span className={cn(
                                  "px-1.5 py-0.5 rounded text-[9px] font-mono",
                                  r.trustScore >= 50 
                                    ? "bg-emerald-950 text-emerald-300 border border-emerald-800/50" 
                                    : r.trustScore < 0 
                                      ? "bg-red-950 text-red-300 border border-red-800/50" 
                                      : "bg-stone-800 text-stone-300 border border-stone-700/80"
                                )}>
                                  {r.trustScore}/100
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
