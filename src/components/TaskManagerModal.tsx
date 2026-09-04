import React, { useState } from "react";
import { globalTaskManager, ProjectTask, TaskCategory, TaskPriority, TaskStatus } from "../core/tasks";
import { 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ListTodo, 
  X, 
  Plus, 
  Filter, 
  Layers, 
  ShieldCheck, 
  Sparkles,
  Database,
  Brain,
  Compass,
  FileCode2,
  Check,
  Layout
} from "lucide-react";
import MermaidChart from "./MermaidChart";
import { cn } from "../utils/cn";

interface Props {
  onClose: () => void;
}

export default function TaskManagerModal({ onClose }: Props) {
  const [activeView, setActiveView] = useState<"tasks" | "blueprint">("tasks");
  const [tasks, setTasks] = useState<ProjectTask[]>(() => globalTaskManager.getAllTasks());
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");

  const progress = globalTaskManager.getProgress();

  const handleToggleTask = (id: string) => {
    const current = globalTaskManager.getTask(id);
    if (!current) return;
    const nextStatus: TaskStatus = current.status === "completed" ? "in_progress" : "completed";
    globalTaskManager.updateTaskStatus(id, nextStatus);
    setTasks([...globalTaskManager.getAllTasks()]);
  };

  const filteredTasks = tasks.filter(task => {
    if (selectedCategory !== "all" && task.category !== selectedCategory) return false;
    if (selectedStatus !== "all" && task.status !== selectedStatus) return false;
    return true;
  });

  const getCategoryIcon = (cat: TaskCategory) => {
    switch (cat) {
      case "relational_db":
        return <Database className="w-4 h-4 text-emerald-400" />;
      case "rag_memory":
        return <Brain className="w-4 h-4 text-purple-400" />;
      case "minimap":
        return <Compass className="w-4 h-4 text-cyan-400" />;
      case "ai_sanitizer":
      case "dnd_mechanics":
        return <ShieldCheck className="w-4 h-4 text-amber-400" />;
      case "ui_glossary":
        return <Sparkles className="w-4 h-4 text-indigo-400" />;
      default:
        return <FileCode2 className="w-4 h-4 text-stone-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150">
      <div className="bg-[#121215] border border-stone-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-800 bg-[#15151A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-950/60 border border-indigo-700/50 rounded-xl text-indigo-400">
              <ListTodo className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-serif font-bold text-white flex items-center gap-2">
                План Разработки и Таски Архитектуры
                <span className="text-xs font-mono font-normal text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2.5 py-0.5 rounded-full">
                  {progress.completed}/{progress.total} выполнено ({progress.percent}%)
                </span>
              </h2>
              <p className="text-xs text-stone-400">
                Строгий трекер проектных задач, реляционной БД, RAG-памяти и ИИ-движка
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-white hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-stone-900 h-1.5 overflow-hidden">
          <div 
            className="bg-emerald-500 h-full transition-all duration-300 shadow-[0_0_10px_rgba(16,185,129,0.5)]"
            style={{ width: `${progress.percent}%` }}
          />
        </div>

        {/* Filters and View Switcher */}
        <div className="p-3 border-b border-stone-800 bg-[#101013] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setActiveView("tasks")}
              className={cn(
                "px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all",
                activeView === "tasks" ? "bg-indigo-600 text-white" : "bg-stone-900 text-stone-400 hover:text-stone-200"
              )}
            >
              <ListTodo className="w-3.5 h-3.5" />
              Задачи
            </button>
            <button
              onClick={() => setActiveView("blueprint")}
              className={cn(
                "px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all",
                activeView === "blueprint" ? "bg-indigo-600 text-white" : "bg-stone-900 text-stone-400 hover:text-stone-200"
              )}
            >
              <Layout className="w-3.5 h-3.5" />
              Blueprint (Чертеж)
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {activeView === "tasks" && (
              <>
                <span className="text-stone-500 font-bold uppercase text-[10px] px-1">Категория:</span>
                {["all", "relational_db", "rag_memory", "ai_sanitizer", "minimap", "ui_glossary", "dnd_mechanics"].map(cat => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg transition-all font-medium whitespace-nowrap",
                      selectedCategory === cat
                        ? "bg-indigo-600/30 text-indigo-400 border border-indigo-500/40"
                        : "bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800"
                    )}
                  >
                    {cat === "all" ? "Все" : cat}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Task List or Blueprint Body */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto bg-[#0C0C0E]">
          {activeView === "tasks" ? (
            <div className="space-y-3">
              {filteredTasks.map(task => {
                const isDone = task.status === "completed";
                return (
                  <div
                    key={task.id}
                    onClick={() => handleToggleTask(task.id)}
                    className={cn(
                      "p-4 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 group",
                      isDone 
                        ? "bg-emerald-950/10 border-emerald-900/40 hover:border-emerald-700/60" 
                        : "bg-[#141418] border-stone-800 hover:border-indigo-500/50"
                    )}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="mt-0.5 shrink-0">
                        {isDone ? (
                          <div className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-500 flex items-center justify-center text-emerald-400">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border border-stone-700 group-hover:border-indigo-400 flex items-center justify-center" />
                        )}
                      </div>

                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={cn(
                            "font-serif font-bold text-sm",
                            isDone ? "text-stone-300 line-through decoration-stone-600" : "text-white"
                          )}>
                            {task.title}
                          </span>
                          
                          <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 bg-stone-900 text-stone-400 border border-stone-800 rounded-md font-mono">
                            {getCategoryIcon(task.category)}
                            {task.category}
                          </span>

                          <span className={cn(
                            "text-[10px] px-2 py-0.5 rounded-md font-semibold uppercase tracking-wider",
                            task.priority === "high" ? "bg-red-950/60 text-red-300 border border-red-800/40" : "bg-stone-900 text-stone-400"
                          )}>
                            {task.priority}
                          </span>
                        </div>

                        <p className="text-xs text-stone-400 leading-relaxed font-sans">
                          {task.description}
                        </p>

                        {task.completionNote && (
                          <div className="text-[11px] text-emerald-300/90 bg-emerald-950/30 border border-emerald-800/30 p-2 rounded-lg font-mono">
                            ✓ {task.completionNote}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className={cn(
                        "text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider inline-block",
                        isDone ? "bg-emerald-900/60 text-emerald-300" : "bg-amber-900/60 text-amber-300"
                      )}>
                        {isDone ? "Выполнено" : "В процессе"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-4 bg-indigo-950/20 border border-indigo-800/30 rounded-xl space-y-2">
                <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
                  <Layers className="w-4 h-4" />
                  Архитектурный План Ядра (Mermaid)
                </h3>
                <p className="text-xs text-stone-400">
                  Визуализация потоков данных и жизненного цикла игрового движка. 
                  Все изменения состояния проходят через строгий санитайзер.
                </p>
              </div>

              <MermaidChart chart={`
                graph TD
                  UI[React UI] --> |Player Action| ClientAPI[api/generate.ts]
                  ClientAPI --> |Prompt + State| Server[Express Server]
                  Server --> |Zod Schema| LLM[Google Gemini / LLM]
                  LLM --> |JSON Delta| Server
                  Server --> |Raw Delta| ClientAPI
                  ClientAPI --> |Delta| Engine[core/engine.ts]
                  Engine --> |Sanitize| Sanitizer[core/sanitizer.ts]
                  Engine --> |D&D Checks| DnD[core/dnd.ts]
                  Engine --> |RAG Context| RAG[core/rag.ts]
                  Engine --> |New State| Store[Zustand Store]
                  Store --> |Persist| IDB[(IndexedDB)]
                  Store --> |Re-render| UI
              `} />

              <div className="p-4 bg-stone-900/40 border border-stone-800 rounded-xl space-y-4">
                <h3 className="text-sm font-bold text-stone-200 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Симуляция "Живого Мира" (Living World)
                </h3>
                
                <MermaidChart chart={`
                  graph LR
                    Tick[World Tick] --> Time[Advance Time]
                    Time --> Weather[Weather Cycle]
                    Weather --> Effect[Apply Env Effects]
                    Tick --> NPCMove[Autonomous NPC Movement]
                    NPCMove --> Conflict[Resolve NPC Conflicts]
                    Tick --> Regen[Player/NPC Stat Regen]
                    Regen --> Update[State Update & Persist]
                `} />
              </div>

              <div className="p-4 bg-stone-900/40 border border-stone-800 rounded-xl space-y-4">
                <h3 className="text-sm font-bold text-stone-200 flex items-center gap-2">
                  <Compass className="w-4 h-4 text-indigo-400" />
                  Дорожная Карта Разработки
                </h3>
                
                <MermaidChart chart={`
                  gantt
                    title План Разработки QSP Engine
                    dateFormat  YYYY-MM-DD
                    section Фундамент
                    Реляционная БД (IDB)    :done, task1, 2026-08-01, 2026-08-05
                    Ядро Engine (Deltas)    :done, task2, 2026-08-03, 2026-08-07
                    section ИИ-Логика
                    RAG Контекст           :done, task3, 2026-08-05, 2026-08-10
                    Sanitizer & Validator  :done, task4, 2026-08-06, 2026-08-12
                    section Геймплей
                    D&D Meханики           :active, task5, 2026-08-10, 2026-08-20
                    NPC Автономия          :active, task6, 2026-08-12, 2026-08-25
                    Визуализация Карты     :done, task7, 2026-08-15, 2026-08-22
                `} />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-stone-800 bg-[#121215] flex items-center justify-between text-xs text-stone-400 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Все критические подсистемы ядра активны и синхронизированы</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-stone-800 hover:bg-stone-700 text-white rounded-lg font-medium transition-colors"
          >
            Закрыть
          </button>
        </div>

      </div>
    </div>
  );
}
