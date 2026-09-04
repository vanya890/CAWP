import React, { useState, useEffect } from "react";
import { useGameStore } from "../store/gameStore";
import { AppScreen } from "../App";
import { generateWorld } from "../api/generate";
import { autoEquipCharacterFromAppearance } from "../core/equipmentGenerator";
import { 
  ArrowLeft, 
  Sparkles, 
  User, 
  Compass, 
  Shield, 
  Sword, 
  Loader2, 
  BookOpen,
  Wand2,
  Dna,
  Heart,
  Zap,
  Activity,
  Award,
  AlertCircle
} from "lucide-react";
import { cn } from "../utils/cn";
import { motion } from "motion/react";

interface Props {
  onNavigate: (screen: AppScreen) => void;
}

const WORLD_PRESETS = [
  {
    id: "dark_fantasy",
    title: "Тёмное Фэнтези",
    desc: "Мрачное средневековье, древние проклятия, культы, чума и забытые руины инквизиции.",
    prompt: "Мрачный средневековый мир в стиле Dark Fantasy. Разрушенная империя, проклятый город Весперия, где бушует пепельная чума, инквизиция охотится на еретиков, а в катакомбах пробуждаются древние реликвии."
  },
  {
    id: "cyberpunk",
    title: "Киберпанк Дистопия",
    desc: "Неоновые трущобы, мегакорпорации, киберимпланты, хакеры и подпольные синдикаты.",
    prompt: "Мрачный мегаполис Нео-Киото 2099 года. Мегакорпорации контролируют биочипы, по грязным неоновым улицам бродят киборги-наёмники, а в тени назревает восстание искусственного интеллекта."
  },
  {
    id: "space_opera",
    title: "Космическая Одиссея",
    desc: "Далекие звездные секторы, заброшенные станции Предтеч, контрабандисты и ксено-угрозы.",
    prompt: "Глубокий космос, пограничный сектор Ориона. Заброшенная орбитальная станция 'Апекс-7', тайная гильдия контрабандистов, артефакты вымершей расы Создателей и угроза звездной аномалии."
  },
  {
    id: "post_apo",
    title: "Постапокалипсис",
    desc: "Выжженная пустошь, мутанты, рейдеры, дефицит воды и технологии Старого Мира.",
    prompt: "Радиационная Пустошь спустя 100 лет после Великой Катастрофы. Оазис в руинах метро, банды рейдеров на броневиках, мутировавшая фауна и поиск легендарного очистителя воды."
  },
  {
    id: "eldritch",
    title: "Лавкрафтовский Мистицизм",
    desc: "1920-е годы, туманный приморский городок, запретные гримуары и шепот из бездны.",
    prompt: "Викторианский портовый городок Блэк-Уотер 1920-х годов. Постоянный ледяной туман, странное поведение моряков, тайное оккультное общество и шепот из глубин океана."
  }
];

const RACE_OPTIONS = [
  { id: "human", name: "Человек", desc: "Адаптивность, упорство и дипломатичность" },
  { id: "elf", name: "Эльф", desc: "Обостренные чувства, долголетие, связь с древней магией" },
  { id: "dwarf", name: "Дворф / Гном", desc: "Крепость тела, мастерство кузнечного дела и стойкость к ядам" },
  { id: "cyborg", name: "Киборг / Синтет", desc: "Улучшенные рефлексы, встроенные вычислительные чипы" },
  { id: "beastfolk", name: "Зверолюд / Звероподобный", desc: "Природное чутье, ночное зрение и ловкость" },
  { id: "demon", name: "Тифлинг / Полудемон", desc: "Огненная стойкость, харизма и темное наследие" },
  { id: "custom", name: "Другая раса (своя)", desc: "Укажите уникальную расу или народ" },
];

const CLASS_ARCHETYPES = [
  { id: "warrior", name: "Воин / Наёмник", statFocus: "Сила + Телосложение" },
  { id: "mage", name: "Маг / Техномант", statFocus: "Интеллект + Мудрость" },
  { id: "rogue", name: "Плут / Шпион", statFocus: "Ловкость + Скрытность" },
  { id: "cleric", name: "Жрец / Инквизитор", statFocus: "Мудрость + Харизма" },
  { id: "custom", name: "Свободный странник", statFocus: "Сбалансированные параметры" },
];

export default function NewGameView({ onNavigate }: Props) {
  const { config, setGameState, setError, activeError } = useGameStore();
  const [prompt, setPrompt] = useState(WORLD_PRESETS[0].prompt);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genStepText, setGenStepText] = useState("");
  const [generatedTokens, setGeneratedTokens] = useState(0);

  // Keep state for tokens, but don't run an interval to mock it
  // We will update it directly via the onToken callback from generateWorld!
  
  // Custom hero options
  const [heroMode, setHeroMode] = useState<"ai" | "custom">("ai");
  const [customName, setCustomName] = useState("");
  const [customRace, setCustomRace] = useState(RACE_OPTIONS[0].name);
  const [customArchetype, setCustomArchetype] = useState(CLASS_ARCHETYPES[0].name);
  const [customGender, setCustomGender] = useState("Мужской");
  const [customAppearance, setCustomAppearance] = useState("");
  const [customBackstory, setCustomBackstory] = useState("");

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setIsGenerating(true);
    setError(null);
    setGenStepText("Связываемся с нейросетью и создаем ткань мира...");

    try {
      let finalPrompt = prompt.trim();
      if (heroMode === "custom" && customName.trim()) {
        finalPrompt += `\n\nВнимание! Главный герой строго определен игроком:
Имя героя: ${customName.trim()}
Пол/Гендер: ${customGender}
Раса/Народ: ${customRace}
Класс/Архетип: ${customArchetype}
Внешность: ${customAppearance.trim() || "Выразительные черты лица, походное снаряжение"}
Предыстория и навыки: ${customBackstory.trim() || "Опытный странник с тайным прошлым"}`;
      }

      setGenStepText("Генерация локаций, персонажей, рас, реликвий и летописей...");
      setGeneratedTokens(0);
      const result = await generateWorld(finalPrompt, config, (tokens) => {
        setGeneratedTokens(tokens);
      });
      
      // If user had custom character, override player parameters
      if (heroMode === "custom" && customName.trim()) {
        result.player.name = customName.trim();
        result.player.gender = customGender;
        result.player.race = customRace;
        result.player.archetype = customArchetype;
        if (customAppearance.trim()) result.player.appearance = customAppearance.trim();
        if (customBackstory.trim()) result.player.description = customBackstory.trim();
        if (!result.items) result.items = {};
        autoEquipCharacterFromAppearance(result.player, result.items);
      }

      setGameState(result);
      onNavigate("game");
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Ошибка генерации мира. Проверьте настройки ИИ.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-stone-300 flex flex-col p-4 md:p-8 font-sans">
      <div className="max-w-3xl w-full mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <button 
            onClick={() => onNavigate("menu")}
            disabled={isGenerating}
            className="flex items-center gap-2 text-stone-500 hover:text-stone-300 transition-colors disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Главное меню</span>
          </button>
          
          <div className="text-xs font-mono text-stone-500">
            Провайдер: <span className="text-indigo-400 font-semibold">{config.provider === "gemini" ? "Google Gemini" : "Custom Endpoint"}</span> ({config.model || "default"})
          </div>
        </div>

        {/* Title */}
        <div>
          <h1 className="text-3xl font-serif text-white tracking-wide">Создание Нового Мира</h1>
          <p className="text-sm text-stone-400 mt-1">
            Нейросеть сгенерирует полноценную вселенную: взаимосвязанные локации, NPC со своей памятью, расы, предметы, фракции и сюжетные линии.
          </p>
        </div>

        {activeError && (
          <div className="bg-red-950/80 border border-red-800 text-red-200 text-xs px-4 py-3 rounded-xl flex items-center justify-between gap-4 animate-in fade-in duration-350">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span className="font-medium">{activeError}</span>
            </div>
            <button 
              type="button"
              onClick={() => setError(null)} 
              className="text-red-400 hover:text-white text-xs underline shrink-0"
            >
              Закрыть
            </button>
          </div>
        )}

        {/* World Presets */}
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            Выберите готовый сеттинг или введите свой:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {WORLD_PRESETS.map((preset) => {
              const isSelected = prompt === preset.prompt;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPrompt(preset.prompt)}
                  disabled={isGenerating}
                  className={cn(
                    "p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1",
                    isSelected 
                      ? "bg-indigo-950/40 border-indigo-500/60 shadow-lg shadow-indigo-950/30" 
                      : "bg-[#121214] border-stone-800 hover:border-stone-700"
                  )}
                >
                  <div className="font-semibold text-xs text-white flex items-center justify-between">
                    {preset.title}
                    {isSelected && <span className="w-2 h-2 rounded-full bg-indigo-400" />}
                  </div>
                  <div className="text-[11px] text-stone-400 line-clamp-2 leading-relaxed">
                    {preset.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-6">
          {/* Main Prompt Input */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-stone-300">
              Описание мира и завязки сюжета (детализируйте по желанию):
            </label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={isGenerating}
              className="w-full bg-[#121214] border border-stone-800 rounded-xl p-4 text-sm text-white placeholder-stone-600 outline-none focus:border-indigo-500/60 transition-all resize-y font-serif leading-relaxed"
              placeholder="Опишите мир, эпоху, атмосферу, стартовую ситуацию или конфликт..."
            />
          </div>

          {/* Hero Creation Mode Toggle */}
          <div className="bg-[#121214] border border-stone-800 p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-800/80 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-indigo-400" />
                <span className="text-sm font-semibold text-white">Создание Главного Героя</span>
              </div>
              <div className="flex bg-[#1A1A1E] p-1 rounded-lg border border-stone-800 text-xs">
                <button
                  type="button"
                  onClick={() => setHeroMode("ai")}
                  className={cn(
                    "px-3 py-1 rounded-md transition-colors",
                    heroMode === "ai" ? "bg-indigo-600 text-white font-medium" : "text-stone-400 hover:text-stone-200"
                  )}
                >
                  Авто-генерация ИИ
                </button>
                <button
                  type="button"
                  onClick={() => setHeroMode("custom")}
                  className={cn(
                    "px-3 py-1 rounded-md transition-colors",
                    heroMode === "custom" ? "bg-indigo-600 text-white font-medium" : "text-stone-400 hover:text-stone-200"
                  )}
                >
                  Свой Персонаж
                </button>
              </div>
            </div>

            {heroMode === "custom" && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="space-y-4 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-stone-400 block mb-1">Имя героя</label>
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Например: Элиас, Рейвен, Виктор..."
                      className="w-full bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500/50"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400 block mb-1">Раса / Народ</label>
                    <select
                      value={customRace}
                      onChange={(e) => setCustomRace(e.target.value)}
                      className="w-full bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500/50"
                    >
                      {RACE_OPTIONS.map(r => (
                        <option key={r.id} value={r.name}>{r.name} — {r.desc}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-stone-400 block mb-1">Класс / Архетип героя</label>
                    <select
                      value={customArchetype}
                      onChange={(e) => setCustomArchetype(e.target.value)}
                      className="w-full bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500/50"
                    >
                      {CLASS_ARCHETYPES.map(c => (
                        <option key={c.id} value={c.name}>{c.name} ({c.statFocus})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-stone-400 block mb-1">Пол персонажа</label>
                    <select
                      value={customGender}
                      onChange={(e) => setCustomGender(e.target.value)}
                      className="w-full bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500/50"
                    >
                      <option value="Мужской">Мужской ♂</option>
                      <option value="Женский">Женский ♀</option>
                      <option value="Андрогин">Андрогин (Иной)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-stone-400 block mb-1">Внешность и приметы</label>
                    <input
                      type="text"
                      value={customAppearance}
                      onChange={(e) => setCustomAppearance(e.target.value)}
                      placeholder="Темный плащ, шрам через глаз, тяжелые сапоги"
                      className="w-full bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500/50"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-stone-400 block mb-1">Предыстория и навыки</label>
                    <input
                      type="text"
                      value={customBackstory}
                      onChange={(e) => setCustomBackstory(e.target.value)}
                      placeholder="Бывший наемник, ищет пропавшего наставника"
                      className="w-full bg-[#18181C] border border-stone-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500/50"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          {/* Submit Button */}
          {isGenerating && (
            <div className="bg-[#121214] border border-stone-800 p-5 rounded-xl flex flex-col gap-3 text-stone-400 text-sm animate-pulse">
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-400 shrink-0" />
                <span className="font-serif italic">{genStepText || "Генерация мира..."}</span>
              </div>
              <div className="flex items-center justify-between bg-indigo-950/30 border border-indigo-500/20 px-4 py-2.5 rounded-lg text-indigo-300 text-xs font-mono">
                <span className="flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                  Активность сети
                </span>
                <span>Сгенерировано: <strong className="text-white font-bold">{generatedTokens}</strong> токенов</span>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium rounded-xl transition-all shadow-xl shadow-indigo-600/20 flex items-center justify-center gap-3 text-base"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Создание вселенной ИИ...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-5 h-5" />
                <span>Сотворить Мир и Начать Игру</span>
              </>
            )}
          </button>
        </form>

      </div>
    </div>
  );
}
