import React, { useState } from "react";
import { useGameStore } from "../store/gameStore";
import { AppScreen } from "../App";
import { ArrowLeft, CheckCircle2, AlertCircle, Loader2, Sparkles, Network } from "lucide-react";
import { cn } from "../utils/cn";

interface Props {
  onNavigate: (screen: AppScreen) => void;
  backScreen?: AppScreen;
}

export default function SettingsView({ onNavigate, backScreen = "menu" }: Props) {
  const { config, setConfig } = useGameStore();

  const [provider, setProvider] = useState(config.provider);
  const [geminiModel, setGeminiModel] = useState(config.model || "gemini-3.8-flash");
  const [customEndpoint, setCustomEndpoint] = useState(config.customEndpoint || "");
  const [customApiKey, setCustomApiKey] = useState(config.customApiKey || "");
  const [customModel, setCustomModel] = useState(config.model || "gpt-4o-mini");
  
  // Endpoint test state
  const [testState, setTestState] = useState<{
    loading: boolean;
    success?: boolean;
    message?: string;
    details?: string;
  }>({ loading: false });

  const handleTestConnection = async () => {
    if (!customEndpoint.trim()) {
      setTestState({
        loading: false,
        success: false,
        message: "Пожалуйста, введите URL эндпоинта."
      });
      return;
    }

    setTestState({ loading: true });
    try {
      const res = await fetch("/api/test-endpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: customEndpoint.trim(),
          apiKey: customApiKey.trim(),
          model: customModel.trim() || "gpt-4o-mini"
        })
      });
      const data = await res.json();
      if (data.ok) {
        setTestState({
          loading: false,
          success: true,
          message: data.message || "Соединение успешно!",
          details: `Адрес: ${data.normalizedUrl} (Ответ модели: "${data.reply}")`
        });
      } else {
        setTestState({
          loading: false,
          success: false,
          message: data.error || "Ошибка подключения",
          details: `Адрес: ${data.normalizedUrl || customEndpoint}`
        });
      }
    } catch (err: any) {
      setTestState({
        loading: false,
        success: false,
        message: "Сетевая ошибка при проверке эндпоинта",
        details: err?.message || String(err)
      });
    }
  };

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    
    const chosenModel = provider === "gemini" ? geminiModel : customModel;

    setConfig({
      provider: provider,
      model: chosenModel,
      customEndpoint: customEndpoint.trim(),
      customApiKey: customApiKey.trim(),
      language: fd.get("language") as any,
      ageRating: (fd.get("ageRating") as any) || "16+",
      nsfwMode: fd.get("nsfwMode") === "on",
      showHiddenRolls: fd.get("showHiddenRolls") === "on",
      difficulty: (fd.get("difficulty") as any) || "normal",
    });
    
    onNavigate(backScreen);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-stone-300 flex items-center justify-center p-6 font-sans">
      <div className="max-w-lg w-full bg-[#121214] p-8 rounded-2xl shadow-2xl border border-stone-800/50">
        <button 
          onClick={() => onNavigate(backScreen)}
          className="flex items-center gap-2 text-stone-500 hover:text-stone-300 transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад {backScreen === "game" ? "в игру" : "в меню"}</span>
        </button>

        <h1 className="text-2xl font-semibold text-white mb-6">Настройки ИИ и игры</h1>

        <form onSubmit={handleSave} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Возрастной рейтинг / Атмосфера</label>
            <select 
              name="ageRating" 
              defaultValue={config.ageRating || "16+"}
              className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all text-white text-sm"
            >
              <option value="6+">6+ (Детский режим: добрые сказки, без жестокости, яркие приключения)</option>
              <option value="16+">16+ (Стандарт: классическое фэнтези, умеренные опасности, интриги)</option>
              <option value="21+">21+ (Взрослый D&D: темный гримдарк, опасные боссы, полная свобода отыгрыша)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Уровень сложности</label>
            <select 
              name="difficulty" 
              defaultValue={config.difficulty || "normal"}
              className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all text-white text-sm"
            >
              <option value="easy">Легкий (Вы управляете миром, ИИ поддается)</option>
              <option value="normal">Нормальный (Сбалансированный опыт D&D)</option>
              <option value="hard">Тяжелый (Игра против игрока: дебаффы, провалы, суровая реальность)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Язык / Language</label>
            <select 
              name="language" 
              defaultValue={config.language}
              className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all text-white text-sm"
            >
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Провайдер ИИ</label>
            <select 
              name="provider" 
              value={provider}
              onChange={(e) => setProvider(e.target.value as any)}
              className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all text-white text-sm"
            >
              <option value="gemini">Google Gemini AI</option>
              <option value="custom">Свой Endpoint (OpenRouter / OpenAI / Local Ollama / IP)</option>
            </select>
          </div>

          {provider === "gemini" ? (
             <div className="space-y-2">
               <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider flex items-center justify-between">
                 <span>Модель Gemini</span>
                 <span className="text-[11px] text-indigo-400 lowercase font-mono">{geminiModel}</span>
               </label>
               <select 
                 value={geminiModel}
                 onChange={(e) => setGeminiModel(e.target.value)}
                 className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all text-white text-sm"
               >
                 <option value="gemini-3.8-flash">Gemini 3.8 Flash (Рекомендуемая — быстрая и умная)</option>
                 <option value="gemini-2.5-flash">Gemini 2.5 Flash (Высокая скорость и стабильность)</option>
                 <option value="gemini-2.5-pro">Gemini 2.5 Pro (Глубокое рассуждение и сложный сюжет)</option>
                 <option value="gemini-flash-latest">Gemini Flash Latest</option>
                 <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite (Экономный расход квоты)</option>
                 <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro Preview (Максимальный контекст)</option>
               </select>
               <p className="text-[11px] text-stone-500">
                 При превышении лимита бесплатной квоты система автоматически задействует резервную модель и уведомит вас в тексте хода.
               </p>
             </div>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="p-3 bg-amber-950/20 border border-amber-800/30 rounded-xl text-xs text-amber-300 flex items-start gap-2">
                <Network className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  Все запросы к сторонним эндпоинтам проксируются через сервер. Это исключает проблемы со смешанным контентом (HTTP на HTTPS) и блокировками браузера (CORS).
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Endpoint URL</label>
                <input 
                  value={customEndpoint}
                  onChange={(e) => setCustomEndpoint(e.target.value)}
                  placeholder="http://192.168.1.50:11434/v1 или https://openrouter.ai/api/v1"
                  className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 transition-all text-white text-xs font-mono"
                />
                <p className="text-[11px] text-stone-500">
                  Формат адреса распознается автоматически (поддерживается <code className="text-stone-400">http://ip:port/v1</code>, <code className="text-stone-400">/chat/completions</code> и сокращения).
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Имя модели в эндпоинте</label>
                <input 
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder="gpt-4o-mini, llama3, mistral-large..."
                  className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 transition-all text-white text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider">API Ключ (если требуется)</label>
                <input 
                  type="password"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="Bearer токен или оставьте пустым для локальной Ollama/LM Studio"
                  className="w-full bg-[#1C1C1F] border border-stone-800 rounded-lg p-3 outline-none focus:border-indigo-500/50 transition-all text-white text-xs font-mono"
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testState.loading}
                  className="w-full py-2.5 px-4 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-2 border border-stone-700"
                >
                  {testState.loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                      <span>Тестируем соединение...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Проверить подключение к эндпоинту</span>
                    </>
                  )}
                </button>

                {testState.message && (
                  <div className={cn(
                    "mt-2 p-3 rounded-lg text-xs border space-y-2",
                    testState.success 
                      ? "bg-emerald-950/30 border-emerald-800/40 text-emerald-300"
                      : "bg-rose-950/30 border-rose-800/40 text-rose-300"
                  )}>
                    <div className="flex items-start gap-2">
                      {testState.success ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold">{testState.message}</div>
                        {testState.details && <div className="text-[11px] opacity-80 mt-0.5">{testState.details}</div>}
                      </div>
                    </div>

                    {!testState.success && (
                      <div className="mt-2 pt-2 border-t border-rose-900/40 text-[11px] text-stone-300 space-y-1.5">
                        <div className="font-semibold text-amber-300">Причины таймаута подключения к локальному IP:</div>
                        <ul className="list-disc pl-4 space-y-1 text-stone-400">
                          <li>
                            <strong className="text-stone-300">Привязка к 0.0.0.0:</strong> Сервер должен быть запущен с параметром <code className="text-indigo-300">--host 0.0.0.0</code> (если запущен на <code className="text-rose-300">127.0.0.1</code>, внешние запросы не принимаются).
                          </li>
                          <li>
                            <strong className="text-stone-300">Проброс портов на роутере:</strong> Если IP принадлежит роутеру, настройте Port Forwarding (порт 1337 TCP на локальный IP вашего ПК).
                          </li>
                          <li>
                            <strong className="text-stone-300">Брандмауэр Windows / Linux:</strong> Создайте входящее правило для порта 1337 TCP.
                          </li>
                          <li>
                            <strong className="text-stone-300">Альтернатива без возни с портами:</strong> Запустите <code className="text-emerald-300">cloudflared tunnel --url http://localhost:1337</code> или <code className="text-emerald-300">ngrok http 1337</code> и используйте выданный HTTPS-адрес.
                          </li>
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="pt-2">
            <label className="flex items-center gap-3 cursor-pointer">
              <input 
                type="checkbox"
                name="showHiddenRolls"
                defaultChecked={config.showHiddenRolls}
                className="w-5 h-5 rounded border-stone-800 bg-[#1C1C1F] text-indigo-500 focus:ring-indigo-500 focus:ring-offset-[#121214]"
              />
              <span className="text-sm font-medium text-stone-300">
                Показывать скрытые проверки (D&D Механика D20)
              </span>
            </label>
            <p className="text-xs text-stone-500 pl-8 mt-1">
              Отображать значения бросков кубиков при рискованных действиях, битвах и скрытности.
            </p>
          </div>

          <div className="pt-2">
            <label className="flex items-center gap-3 cursor-pointer">
              <input 
                type="checkbox"
                name="nsfwMode"
                defaultChecked={config.nsfwMode}
                className="w-5 h-5 rounded border-stone-800 bg-[#1C1C1F] text-rose-500 focus:ring-rose-500 focus:ring-offset-[#121214]"
              />
              <span className="text-sm font-medium text-stone-300">
                Режим NSFW (Uncensored / Devious)
              </span>
            </label>
            <p className="text-xs text-stone-500 pl-8 mt-1">
              Включает экстремальный реализм, темы неволи и взрослого контента (аналог модов Skyrim).
            </p>
          </div>

          <button 
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-lg transition-colors mt-6 shadow-lg shadow-indigo-600/20"
          >
            Сохранить настройки
          </button>
        </form>
      </div>
    </div>
  );
}
