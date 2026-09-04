import React, { useState, useEffect } from "react";
import { GameState } from "../types/game";
import { 
  getAllSaveSlots, 
  saveGameToSlot, 
  loadGameFromSlot, 
  deleteSaveSlot, 
  SavedGameRecord 
} from "../db/database";
import { Save, Download, Upload, Trash2, Clock, Check, X, Plus } from "lucide-react";
import { cn } from "../utils/cn";
import { logger } from "../utils/logger";

interface Props {
  gameState: GameState;
  onLoadGame: (loadedState: GameState) => void;
  onClose: () => void;
}

export default function SaveLoadModal({ gameState, onLoadGame, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<"save" | "load">("save");
  const [saves, setSaves] = useState<SavedGameRecord[]>([]);
  const [newSlotName, setNewSlotName] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const refreshSaves = async () => {
    try {
      const records = await getAllSaveSlots();
      setSaves(records);
    } catch (e) {
      logger.error("Failed to load save slots", e);
    }
  };

  useEffect(() => {
    refreshSaves();
  }, []);

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSlotName.trim() || `Сохранение #${saves.length + 1}`;
    const id = `slot_${Date.now()}`;
    await saveGameToSlot(id, name, gameState);
    setNewSlotName("");
    setMessage(`Игра успешно сохранена как «${name}»`);
    await refreshSaves();
    setTimeout(() => setMessage(null), 3000);
  };

  const handleOverwrite = async (slotId: string, slotName: string) => {
    await saveGameToSlot(slotId, slotName, gameState);
    setMessage(`Слот «${slotName}» перезаписан`);
    await refreshSaves();
    setTimeout(() => setMessage(null), 3000);
  };

  const handleLoad = async (slotId: string) => {
    const loaded = await loadGameFromSlot(slotId);
    if (loaded) {
      onLoadGame(loaded);
      onClose();
    }
  };

  const handleDelete = async (slotId: string) => {
    await deleteSaveSlot(slotId);
    await refreshSaves();
  };

  const handleExportJson = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(gameState, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `qsp_save_${gameState.player.name}_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (parsed.player && parsed.locations) {
          onLoadGame(parsed);
          onClose();
        } else {
          alert("Неверный формат файла сохранения");
        }
      } catch (err) {
        alert("Ошибка чтения JSON файла");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121214] border border-stone-800 rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-stone-200">
        
        {/* Header */}
        <div className="p-5 border-b border-stone-800 flex items-center justify-between bg-[#161619]">
          <div className="flex items-center gap-3">
            <Save className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="font-serif text-lg text-white">Хранилище Сохранений (IndexedDB)</h2>
              <p className="text-xs text-stone-400 mt-0.5">Управление слотами и резервными копиями</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex border-b border-stone-800 bg-[#141417] px-5 gap-4">
          <button
            onClick={() => setActiveTab("save")}
            className={cn(
              "py-3 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors",
              activeTab === "save" ? "border-indigo-500 text-indigo-400" : "border-transparent text-stone-400 hover:text-stone-200"
            )}
          >
            Сохранить Текущую Игру
          </button>
          <button
            onClick={() => setActiveTab("load")}
            className={cn(
              "py-3 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors",
              activeTab === "load" ? "border-indigo-500 text-indigo-400" : "border-transparent text-stone-400 hover:text-stone-200"
            )}
          >
            Загрузить Слот ({saves.length})
          </button>
        </div>

        {/* Message notification */}
        {message && (
          <div className="bg-emerald-950/80 border-b border-emerald-800/50 text-emerald-300 text-xs px-5 py-2 flex items-center gap-2">
            <Check className="w-3.5 h-3.5" />
            {message}
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {activeTab === "save" && (
            <div className="space-y-6">
              {/* Save New Slot Form */}
              <form onSubmit={handleSaveNew} className="space-y-3 bg-[#18181C] p-4 rounded-xl border border-stone-800">
                <label className="text-xs font-semibold text-stone-300">Создать новый слот сохранения</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSlotName}
                    onChange={(e) => setNewSlotName(e.target.value)}
                    placeholder={`Название (например: "Перед битвой в таверне")`}
                    className="flex-1 bg-[#121214] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white placeholder-stone-600 outline-none focus:border-indigo-500/50"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors shadow-lg shadow-indigo-600/20"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Сохранить
                  </button>
                </div>
              </form>

              {/* Overwrite existing slots */}
              {saves.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-stone-400">Или перезаписать существующий слот:</span>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {saves.map((s) => (
                      <div key={s.id} className="flex items-center justify-between p-3 bg-[#18181C] border border-stone-800 rounded-xl">
                        <div>
                          <div className="text-xs font-medium text-white">{s.name}</div>
                          <div className="text-[10px] text-stone-500 flex items-center gap-2 mt-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {new Date(s.savedAt).toLocaleString()} • {s.meta?.locationName || "Локация"}
                          </div>
                        </div>
                        <button
                          onClick={() => handleOverwrite(s.id, s.name)}
                          className="text-xs px-3 py-1 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg transition-colors"
                        >
                          Перезаписать
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "load" && (
            <div className="space-y-3">
              {saves.length === 0 ? (
                <p className="text-stone-500 text-xs italic text-center py-6">
                  Нет сохраненных слотов. Создайте сохранение во вкладке «Сохранить».
                </p>
              ) : (
                saves.map((s) => (
                  <div key={s.id} className="p-4 bg-[#18181C] border border-stone-800 rounded-xl flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-white">{s.name}</h4>
                      <div className="text-xs text-stone-400 mt-1 flex flex-wrap items-center gap-3">
                        <span>Герой: {s.meta?.playerName || "Герой"}</span>
                        <span>Локация: {s.meta?.locationName || "Локация"}</span>
                        <span>HP: {s.meta?.playerHp ?? 100}</span>
                      </div>
                      <div className="text-[10px] text-stone-500 flex items-center gap-1 mt-1">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(s.savedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleLoad(s.id)}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-medium transition-colors"
                      >
                        Загрузить
                      </button>
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-2 bg-stone-900 hover:bg-red-950/50 text-stone-500 hover:text-red-400 rounded-xl border border-stone-800 transition-colors"
                        title="Удалить слот"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Export / Import Section */}
          <div className="pt-4 border-t border-stone-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportJson}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 bg-[#18181C] hover:bg-stone-800 border border-stone-800 rounded-lg text-stone-300 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-indigo-400" />
                Экспорт JSON
              </button>
              <label className="flex items-center gap-1.5 text-xs px-3 py-1.5 bg-[#18181C] hover:bg-stone-800 border border-stone-800 rounded-lg text-stone-300 transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-indigo-400" />
                Импорт JSON
                <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
              </label>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-stone-800 hover:bg-stone-700 text-white rounded-lg text-xs transition-colors"
            >
              Закрыть
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
