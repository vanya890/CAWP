export type TaskCategory = 
  | "architecture" 
  | "engine" 
  | "relational_db" 
  | "rag_memory" 
  | "ai_sanitizer" 
  | "dnd_mechanics" 
  | "minimap" 
  | "ui_glossary" 
  | "localization";

export type TaskPriority = "high" | "medium" | "low";
export type TaskStatus = "completed" | "in_progress" | "pending";

export interface ProjectTask {
  id: string;
  title: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  description: string;
  completionNote?: string;
  updatedAt: number;
}

export const INITIAL_PROJECT_TASKS: ProjectTask[] = [
  {
    id: "task-01-relational-db",
    title: "Строгая реляционная база данных (IndexedDB / Dexie)",
    category: "relational_db",
    priority: "high",
    status: "completed",
    description: "Разделение сущностей на отдельные таблицы: локации, NPC, предметы, фракции, память, лор и слоты сохранений с каскадными связями и внешними ключами.",
    completionNote: "Реализованы нормализованные таблицы Dexie с поддержкой реляционных выборок, фильтрации и сохранения слотов.",
    updatedAt: Date.now()
  },
  {
    id: "task-02-ai-sanitizer",
    title: "Многоуровневый санитайзер и валидатор ответов ИИ",
    category: "ai_sanitizer",
    priority: "high",
    status: "completed",
    description: "Строгие JSON-схемы без полной перезаписи мира: ИИ возвращает только дельты параметров (урон, смена статуса, новые предметы), данные защищены от аномалий (клампинг HP до 100-999).",
    completionNote: "Модуль `sanitizer.ts` и `aiSchemas.ts` защищают состояние от галлюцинаций и некорректных форматов.",
    updatedAt: Date.now()
  },
  {
    id: "task-03-rag-memory",
    title: "RAG-движок индивидуальной памяти персонажей и контекста",
    category: "rag_memory",
    priority: "high",
    status: "completed",
    description: "У каждого NPC собственный изолированный контекст. RAG ищет релевантные воспоминания, законы локации, отношения фракций и передает в контекстное окно.",
    completionNote: "Модуль `rag.ts` выполняет семантический и точечный скоринг контекста для персонажей и генерации сюжета.",
    updatedAt: Date.now()
  },
  {
    id: "task-04-minimap-autolayout",
    title: "Автовыравнивание графа карты и центрирование на игроке",
    category: "minimap",
    priority: "high",
    status: "completed",
    description: "Силовой алгоритм раскладки графа (Force-Directed Layout) с физическим распределением узлов, отсутствием пересечений и автоцентрированием камеры на текущей локации игрока.",
    completionNote: "В `MiniMapModal.tsx` встроен силовой симулятор отталкивания и пружин, а также фокус на герое при открытии.",
    updatedAt: Date.now()
  },
  {
    id: "task-05-text-highlighter-glossary",
    title: "Интерактивная подсветка терминов, Booru-тегов и Словарь",
    category: "ui_glossary",
    priority: "high",
    status: "completed",
    description: "Парсинг игрового текста с интерактивными ссылками на лор, фракции, персонажей, законы и D&D броски с тултипами и всплывающими карточками понятий.",
    completionNote: "Компонент `HighlightedText.tsx` парсит текст нарратива и открывает интерактивные карточки терминов.",
    updatedAt: Date.now()
  },
  {
    id: "task-06-dnd-rules",
    title: "D&D 5e механика проверок и кубиков D20",
    category: "dnd_mechanics",
    priority: "medium",
    status: "completed",
    description: "Расчет модификаторов характеристик (Сила, Ловкость, Телосложение, Интеллект, Мудрость, Харизма), скрытые/открытые проверки сложности (DC) и влияние на исход событий.",
    completionNote: "Модуль `dnd.ts` интегрирован в ядро и логируется в истории сюжета.",
    updatedAt: Date.now()
  },
  {
    id: "task-07-dynamic-weather-time",
    title: "Эмуляция течения времени и динамической погоды",
    category: "engine",
    priority: "medium",
    status: "completed",
    description: "Продвижение времени в зависимости от типа действий (разговор: +2 мин, сон/поездка: +6 часов) и плавные переходы погоды в зависимости от биома локации.",
    completionNote: "Реализовано в `engine.ts` и отображается в строке состояния и описании локаций.",
    updatedAt: Date.now()
  },
  {
    id: "task-08-npc-autonomy",
    title: "Автономия NPC, перемещения по карте и архетипы",
    category: "engine",
    priority: "medium",
    status: "completed",
    description: "Японские архетипы (цундэрэ, кудэрэ, яндэрэ, дандэрэ), Booru-теги внешности, собственные цели и возможность самостоятельного перехода в смежные локации.",
    completionNote: "Поддерживается в схемах ИИ и реляционной модели персонажей.",
    updatedAt: Date.now()
  },
  {
    id: "task-09-world-races-and-quests",
    title: "Генерация рас, сюжетных линий, законов и летописей",
    category: "architecture",
    priority: "high",
    status: "completed",
    description: "Комплексное наполнение мира при создании: название мира, 2-5 уникальных рас с физическими чертами и описанием, множество сюжетных квестов (главные и побочные), законы и предыстории локаций.",
    completionNote: "Реализовано в `WorldLoreModal.tsx`, `aiSchemas.ts` и `server.ts` с вкладками рас, фракций, квестов и истории.",
    updatedAt: Date.now()
  },
  {
    id: "task-10-custom-hero-creation-and-cli",
    title: "Кастомизация героя (раса, архетип, предыстория) и CLI-терминал",
    category: "engine",
    priority: "high",
    status: "completed",
    description: "Возможность выбора между авто-генерацией героя ИИ или ручным созданием (имя, раса, архетип, внешность, биография), а также CLI-движок в `scripts/cli.ts` для терминального тестирования.",
    completionNote: "Реализовано в `NewGameView.tsx`, `PlayerSheetModal.tsx` и `scripts/cli.ts`.",
    updatedAt: Date.now()
  },
  {
    id: "task-11-mermaid-architecture-plans",
    title: "Интеграция Mermaid для визуализации планов и архитектуры",
    category: "architecture",
    priority: "medium",
    status: "in_progress",
    description: "Внедрение библиотеки Mermaid для отрисовки динамических диаграмм состояний, графов связей и дорожных карт проекта прямо в интерфейсе Task Manager.",
    updatedAt: Date.now()
  },
  {
    id: "task-12-difficulty-modes",
    title: "Система уровней сложности (Easy/Normal/Hard)",
    category: "ai_sanitizer",
    priority: "medium",
    status: "completed",
    description: "Внедрение выбора сложности в настройках. Легкий режим: ИИ поддается и верит игроку. Тяжелый режим: Игра 'играет' игроком, суровая реальность, дебаффы и высокие требования к проверкам (DC).",
    completionNote: "Реализовано в `SettingsView.tsx`, `server.ts` (промпты) и `dnd.ts` (модификаторы DC).",
    updatedAt: Date.now()
  },
  {
    id: "task-13-gm-dynamic-world-v2",
    title: "Улучшение динамики мира и интеллекта GM",
    category: "ai_sanitizer",
    priority: "high",
    status: "completed",
    description: "Исправление зацикливания NPC, автоматическое создание локаций и персонажей при путешествии, и повышение инициативности GM в Hard моде. Расширена память истории (12 сообщений) и улучшен санитайзер для поддержки обновлений свойств NPC.",
    completionNote: "Обновлены `server.ts` (промпт, история), `aiSchemas.ts` (reasoning), `sanitizer.ts` (characterPropertyUpdates, discoveredLocations).",
    updatedAt: Date.now()
  },
  {
    id: "task-14-unlimited-context-fast-forward",
    title: "Безлимитный контекст и динамическая перемотка времени",
    category: "ai_sanitizer",
    priority: "high",
    status: "completed",
    description: "Удалены ограничения на историю сообщений (полный контекст). Внедрена логика 'Fast-Forward' для автоматического пропуска скучных моментов и повышения автономии NPC, которые теперь сами инициируют квесты и конфликты.",
    completionNote: "Обновлен `server.ts`: удален slice(-12), добавлены инструкции по динамической перемотке и автономности NPC.",
    updatedAt: Date.now()
  },
  {
    id: "task-15-narrative-snappiness",
    title: "Оптимизация стиля: Динамика и Лаконичность",
    category: "ai_sanitizer",
    priority: "high",
    status: "completed",
    description: "Удаление 'воды' из ответов ИИ. Запрет на описание чувств игрока. Фокус на действиях, диалогах и механических изменениях состояния (наручники, предметы). Переход к формату коротких, содержательных абзацев.",
    completionNote: "Обновлены `server.ts` (Style Guidelines) и `aiSchemas.ts` (описания полей).",
    updatedAt: Date.now()
  },
  {
    id: "task-16-pc-centric-hooks",
    title: "Фокус на персонаже и обязательные 'Крючки'",
    category: "ai_sanitizer",
    priority: "high",
    status: "completed",
    description: "Внедрение правила 'End with a Hook': каждое сообщение GM обязано заканчиваться событием, требующим реакции игрока. Запрет на форсированные побеги — ИИ должен уважать выбор игрока сдаться и давать соответствующие последствия (допросы, плен).",
    completionNote: "Обновлены `server.ts` и `aiSchemas.ts`. Добавлены правила PC-CENTRIC и RESPECT INTENT.",
    updatedAt: Date.now()
  },
  {
    id: "task-17-deadlock-resolver",
    title: "Алгоритмическое устранение тупиков (Hooks)",
    category: "ai_sanitizer",
    priority: "high",
    status: "completed",
    description: "Внедрение поля 'callToAction' в схему ответа и UI для фиксации 'крючка'. Добавление логики 'Deadlock Resolver': если персонаж без сознания, ИИ обязан принудительно вывести его из этого состояния или перемотать время. Полное удаление 'литературной воды' из промптов.",
    completionNote: "Обновлены `server.ts`, `aiSchemas.ts`, `gameStore.ts`, `GameUI.tsx` и `types/game.ts`. Добавлена визуализация 'Крючка' в интерфейсе.",
    updatedAt: Date.now()
  },
  {
    id: "task-20-roleplay-commitment",
    title: "Отыгрыш последствий и фиксация контекста",
    category: "ai_sanitizer",
    priority: "high",
    status: "completed",
    description: "Внедрение логики 'Roleplay Commitment': если игрок сдается или находится в плену, ИИ обязан поддерживать этот контекст. Запрет на 'чудесные спасения' и внешние события. События должны происходить внутри текущей ситуации (допросы, тюремный быт, взаимодействие с надзирателями).",
    completionNote: "Обновлены `server.ts` (Intent Analyzer, Critical Rules). ИИ теперь сфокусирован на подыгрывании в рамках выбранной игроком роли пленника.",
    updatedAt: Date.now()
  },
  {
    id: "task-21-nsfw-mode",
    title: "Режим NSFW и экстремальный реализм",
    category: "ai_sanitizer",
    priority: "medium",
    status: "completed",
    description: "Добавление переключателя NSFW в настройки. Обновление промптов для поддержки тем рабства, неволи и взрослого контента (по аналогии с модами Skyrim: Devious Devices, Simple Slavery). Полное снятие стилистических фильтров в пользу реализма.",
    completionNote: "Добавлен nsfwMode в типы, UI настроек и логику генерации сервера.",
    updatedAt: Date.now()
  }
 ];

export class TaskManager {
  private tasks: Map<string, ProjectTask> = new Map();

  constructor(initialTasks: ProjectTask[] = INITIAL_PROJECT_TASKS) {
    initialTasks.forEach(task => this.tasks.set(task.id, task));
  }

  getAllTasks(): ProjectTask[] {
    return Array.from(this.tasks.values());
  }

  getTasksByCategory(category: TaskCategory): ProjectTask[] {
    return this.getAllTasks().filter(t => t.category === category);
  }

  getTask(id: string): ProjectTask | undefined {
    return this.tasks.get(id);
  }

  updateTaskStatus(id: string, status: TaskStatus, completionNote?: string): ProjectTask | null {
    const task = this.tasks.get(id);
    if (!task) return null;
    task.status = status;
    if (completionNote !== undefined) {
      task.completionNote = completionNote;
    }
    task.updatedAt = Date.now();
    return task;
  }

  addTask(task: Omit<ProjectTask, "updatedAt">): ProjectTask {
    const fullTask: ProjectTask = {
      ...task,
      updatedAt: Date.now()
    };
    this.tasks.set(task.id, fullTask);
    return fullTask;
  }

  getProgress(): { total: number; completed: number; inProgress: number; percent: number } {
    const all = this.getAllTasks();
    const completed = all.filter(t => t.status === "completed").length;
    const inProgress = all.filter(t => t.status === "in_progress").length;
    const percent = all.length > 0 ? Math.round((completed / all.length) * 100) : 0;
    return {
      total: all.length,
      completed,
      inProgress,
      percent
    };
  }
}

export const globalTaskManager = new TaskManager();
