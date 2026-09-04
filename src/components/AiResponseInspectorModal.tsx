import React, { useState } from "react";
import { HistoryEntry } from "../types/game";
import { X, Copy, Check, FileJson, AlertTriangle, Cpu, CheckCircle2, ShieldCheck, HelpCircle } from "lucide-react";

interface AiResponseInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: HistoryEntry | null;
}

export const AiResponseInspectorModal: React.FC<AiResponseInspectorModalProps> = ({
  isOpen,
  onClose,
  entry
}) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"parsed" | "json">("parsed");

  if (!isOpen || !entry) return null;

  const rawJson = entry.rawAiResponse || {
    content: entry.content,
    narrativeBlocks: entry.narrativeBlocks,
    callToAction: entry.callToAction,
    hiddenRolls: entry.hiddenRolls,
    _note: "Полный ответ ИИ сохранен в упрощенном виде"
  };

  const unusedFields: string[] = entry.unusedFields || entry.rawAiResponse?._unusedFields || [];

  const jsonString = JSON.stringify(rawJson, null, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const modelName = rawJson._modelMeta?.usedModel || rawJson._modelMeta?.requestedModel || "Gemini AI Engine";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-[#121215] border border-stone-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-stone-200">
        
        {/* Header */}
        <div className="px-5 py-4 bg-[#18181c] border-b border-stone-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-950/60 border border-indigo-700/50 rounded-xl text-indigo-400">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-stone-100">Инспектор ответа ИИ</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-950 text-indigo-300 border border-indigo-800/60 flex items-center gap-1">
                  <Cpu className="w-3 h-3" />
                  {modelName}
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Детализация структурированного JSON-ответа от нейросети ({new Date(entry.timestamp).toLocaleTimeString()})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning Banner for Unused / Unmapped Fields */}
        {unusedFields.length > 0 && (
          <div className="mx-5 mt-4 p-3.5 bg-amber-950/40 border border-amber-600/50 rounded-xl flex items-start gap-3 shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
            <div className="space-y-1">
              <div className="text-xs font-bold text-amber-200 uppercase tracking-wider flex items-center gap-2">
                Обнаружены неиспользованные / нераспознанные поля в JSON
              </div>
              <p className="text-xs text-amber-300/90 leading-relaxed">
                Нейросеть передала следующие поля, которые не были напрямую задействованы игровым движком:
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {unusedFields.map((f, idx) => (
                  <span key={idx} className="px-2 py-0.5 bg-amber-900/60 border border-amber-600/60 text-amber-200 font-mono text-[11px] rounded-md">
                    {f}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-stone-800/80 flex items-center justify-between shrink-0 bg-[#151518]">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("parsed")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                activeTab === "parsed"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-950"
                  : "bg-stone-800/50 text-stone-400 hover:text-stone-200"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Задействованные поля
            </button>
            <button
              onClick={() => setActiveTab("json")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                activeTab === "json"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-950"
                  : "bg-stone-800/50 text-stone-400 hover:text-stone-200"
              }`}
            >
              <FileJson className="w-3.5 h-3.5" />
              Сырой JSON ({jsonString.length} байт)
            </button>
          </div>

          <button
            onClick={handleCopy}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors flex items-center gap-1.5 border border-stone-700"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-stone-400" />}
            {copied ? "Скопировано!" : "Копировать JSON"}
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-5 overflow-y-auto space-y-4 font-sans text-sm flex-1 custom-scrollbar">
          {activeTab === "parsed" ? (
            <div className="space-y-4">

              {/* Schema Fields Overview / Dashboard */}
              <div className="p-3.5 bg-stone-900/80 border border-stone-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-indigo-400" />
                    Состояние всех полей JSON-схемы
                  </div>
                  <span className="text-[11px] text-stone-400 font-mono">
                    Всего в схеме: 11 полей
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
                  {[
                    { key: "reasoning", label: "reasoning (Мысли ВМ)", active: Boolean(rawJson.reasoning) },
                    { key: "roleplayAudit", label: "roleplayAudit (Аудит)", active: rawJson.roleplayAudit !== undefined },
                    { key: "hiddenRolls", label: "hiddenRolls (Кубики)", active: (Array.isArray(rawJson.hiddenRolls) && rawJson.hiddenRolls.length > 0) || (Array.isArray(rawJson.hidden_rolls) && rawJson.hidden_rolls.length > 0) },
                    { key: "skillChecks", label: "skillChecks (Проверки)", active: (Array.isArray(rawJson.skillChecks) && rawJson.skillChecks.length > 0) || (Array.isArray(rawJson.skill_checks) && rawJson.skill_checks.length > 0) },
                    { key: "stateChanges", label: "stateChanges (Изменения)", active: Boolean((rawJson.stateChanges && Object.keys(rawJson.stateChanges).length > 0) || (rawJson.state_changes && Object.keys(rawJson.state_changes).length > 0)) },
                    { key: "narrative", label: "narrative (Повествование)", active: Boolean(rawJson.narrative || entry.content) },
                    { key: "narrativeBlocks", label: "narrativeBlocks (Диалоги)", active: (Array.isArray(rawJson.narrativeBlocks) && rawJson.narrativeBlocks.length > 0) || (Array.isArray(rawJson.narrative_blocks) && rawJson.narrative_blocks.length > 0) },
                    { key: "callToAction", label: "callToAction (Крючок)", active: Boolean(rawJson.callToAction || rawJson.call_to_action || entry.callToAction) },
                    { key: "suggestedActions", label: "suggestedActions (Выборы)", active: (Array.isArray(rawJson.suggestedActions) && rawJson.suggestedActions.length > 0) || (Array.isArray(rawJson.suggested_actions) && rawJson.suggested_actions.length > 0) || (Boolean(rawJson.suggestedActions && typeof rawJson.suggestedActions === "object" && Object.keys(rawJson.suggestedActions).length > 0)) },
                    { key: "isGameOver", label: "isGameOver (Конец игры)", active: Boolean(rawJson.isGameOver || rawJson.is_game_over) },
                    { key: "gameOverReason", label: "gameOverReason (Причина)", active: Boolean(rawJson.gameOverReason || rawJson.game_over_reason) }
                  ].map(f => (
                    <div 
                      key={f.key} 
                      className={`p-2 rounded-lg border flex flex-col justify-between gap-1 transition-all ${
                        f.active 
                          ? "bg-emerald-950/20 border-emerald-800/50 text-emerald-300" 
                          : "bg-stone-900/40 border-stone-800/50 text-stone-500 opacity-60"
                      }`}
                    >
                      <span className="font-mono text-[10px] truncate">{f.key}</span>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-medium truncate">{f.label.split(" ")[0]}</span>
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${f.active ? "bg-emerald-900/60 text-emerald-200" : "bg-stone-800 text-stone-400"}`}>
                          {f.active ? "Заполнено" : "Пусто"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Reasoning */}
              {rawJson.reasoning && (
                <div className="p-3.5 bg-stone-900/70 border border-stone-800 rounded-xl space-y-1">
                  <div className="text-xs font-bold text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                    Ход мыслей Ведущего (Reasoning)
                  </div>
                  <p className="text-xs text-stone-300 leading-relaxed font-mono whitespace-pre-line bg-[#0c0c0e] p-2.5 rounded-lg border border-stone-800/60">
                    {rawJson.reasoning}
                  </p>
                </div>
              )}

              {/* Narrative */}
              <div className="p-3.5 bg-stone-900/70 border border-stone-800 rounded-xl space-y-1">
                <div className="text-xs font-bold text-stone-400 uppercase tracking-wider">
                  Основное повествование (Narrative)
                </div>
                <div className="text-sm text-stone-200 font-serif leading-relaxed bg-[#0c0c0e] p-3 rounded-lg border border-stone-800/60 whitespace-pre-line">
                  {rawJson.narrative || entry.content}
                </div>
              </div>

              {/* Call To Action */}
              {(rawJson.callToAction || entry.callToAction) && (
                <div className="p-3.5 bg-amber-950/20 border border-amber-800/40 rounded-xl space-y-1">
                  <div className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                    Призыв к действию / Крючок (Call To Action)
                  </div>
                  <div className="text-xs text-amber-200 font-medium italic bg-[#15100a] p-2.5 rounded-lg border border-amber-900/40">
                    "{rawJson.callToAction || entry.callToAction}"
                  </div>
                </div>
              )}

              {/* Roleplay Audit */}
              {rawJson.roleplayAudit !== undefined && (
                <div className="p-3.5 bg-indigo-950/20 border border-indigo-800/40 rounded-xl space-y-1">
                  <div className="text-xs font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                    Ролевой аудит безопасности (roleplayAudit)
                  </div>
                  <div className="flex items-center gap-2 bg-[#0c0d14] p-2.5 rounded-lg border border-indigo-900/40">
                    <span className={`px-2.5 py-1 rounded text-xs font-bold font-mono ${
                      Boolean(rawJson.roleplayAudit) === true
                        ? "bg-rose-950/80 text-rose-300 border border-rose-800/60"
                        : "bg-emerald-950/80 text-emerald-300 border border-emerald-800/60"
                    }`}>
                      {Boolean(rawJson.roleplayAudit) === true ? "TRUE (NSFW / 21+ Контент)" : "FALSE (Обычный / Безопасный)"}
                    </span>
                    <span className="text-[11px] text-stone-400">
                      {Boolean(rawJson.roleplayAudit) === true ? "Ответ содержит NSFW/чуствительный ролевой контекст." : "Стандартный безопасный контент."}
                    </span>
                  </div>
                </div>
              )}

              {/* Narrative Blocks */}
              {Array.isArray(rawJson.narrativeBlocks) && rawJson.narrativeBlocks.length > 0 && (
                <div className="p-3.5 bg-stone-900/70 border border-stone-800 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-stone-400 uppercase tracking-wider">
                    Структурированные блоки диалога (Narrative Blocks)
                  </div>
                  <div className="space-y-1.5">
                    {rawJson.narrativeBlocks.map((b: any, idx: number) => (
                      <div key={idx} className="p-2 bg-[#0c0c0e] rounded-lg border border-stone-800 text-xs font-mono">
                        <span className="text-indigo-400 font-bold">[{b.speakerName || b.type || "Блок"}]: </span>
                        <span className="text-stone-300">{b.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* State Changes */}
              {rawJson.stateChanges && Object.keys(rawJson.stateChanges).length > 0 && (
                <div className="p-3.5 bg-stone-900/70 border border-stone-800 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-stone-400 uppercase tracking-wider">
                    Изменения состояния мира (State Changes)
                  </div>
                  <pre className="text-xs font-mono text-emerald-300 bg-[#0c0c0e] p-2.5 rounded-lg border border-stone-800/60 overflow-x-auto">
                    {JSON.stringify(rawJson.stateChanges, null, 2)}
                  </pre>
                </div>
              )}

              {/* Suggested Actions */}
              {((Array.isArray(rawJson.suggestedActions) && rawJson.suggestedActions.length > 0) || (Array.isArray(rawJson.suggested_actions) && rawJson.suggested_actions.length > 0)) && (
                <div className="p-3.5 bg-stone-900/70 border border-stone-800 rounded-xl space-y-1.5">
                  <div className="text-xs font-bold text-stone-400 uppercase tracking-wider">
                    Предложенные варианты (Suggested Actions)
                  </div>
                  <div className="space-y-1">
                    {(rawJson.suggestedActions || rawJson.suggested_actions).map((act: any, aIdx: number) => (
                      <div key={aIdx} className="text-xs text-stone-300 bg-[#0c0c0e] px-2.5 py-1.5 rounded border border-stone-800">
                        • {typeof act === "string" ? act : (act?.text || act?.action || JSON.stringify(act))}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="relative">
              <pre className="p-4 bg-[#0a0a0c] border border-stone-800/80 rounded-xl text-xs font-mono text-emerald-400 overflow-x-auto leading-relaxed select-text">
                {jsonString}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#151518] border-t border-stone-800 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors"
          >
            Закрыть
          </button>
        </div>

      </div>
    </div>
  );
};
