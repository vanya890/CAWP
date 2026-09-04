import React from 'react';
import { Play, Download, Settings } from 'lucide-react';
import { motion } from 'motion/react';
import { AppScreen } from '../App';

interface MainMenuProps {
  onNavigate: (screen: AppScreen) => void;
  hasGame: boolean;
}

export default function MainMenu({ onNavigate, hasGame }: MainMenuProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0A0A0B] text-stone-300 p-6 font-sans">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm flex flex-col gap-12">
        <div className="flex items-center justify-center gap-4 flex-col">
          <h1 className="text-4xl font-serif text-white tracking-wide">QSP.AI</h1>
          <p className="text-sm text-stone-500 uppercase tracking-widest text-center">Генеративный текстовый движок</p>
        </div>

        <div className="flex flex-col gap-4">
          {hasGame && (
            <button 
              onClick={() => onNavigate("game")}
              className="flex items-center justify-center gap-3 w-full bg-[#1C1C1F] hover:bg-[#252529] border border-stone-800 text-white font-medium py-4 px-6 rounded-xl transition-all"
            >
              <Play className="w-5 h-5 text-indigo-400" />
              Продолжить игру
            </button>
          )}

          <button 
            onClick={() => onNavigate("new_game")}
            className="flex items-center justify-center gap-3 w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-4 px-6 rounded-xl transition-all shadow-lg shadow-indigo-600/20"
          >
            <Play className="w-5 h-5" />
            {hasGame ? "Начать новую игру" : "Начать игру"}
          </button>

          <button 
            onClick={() => onNavigate("settings")}
            className="flex items-center justify-center gap-3 w-full bg-[#121214] hover:bg-[#1C1C1F] border border-stone-800 text-stone-400 hover:text-stone-300 font-medium py-4 px-6 rounded-xl transition-all"
          >
            <Settings className="w-5 h-5" />
            Настройки ИИ
          </button>
        </div>
      </motion.div>
    </div>
  );
}
