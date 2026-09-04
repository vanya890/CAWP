import React, { useState } from 'react';
import { useGameStore } from './store/gameStore';
import MainMenu from './components/MainMenu';
import GameUI from './components/GameUI';
import SettingsView from './components/SettingsView';
import NewGameView from './components/NewGameView';
import { ErrorBoundary } from './components/ErrorBoundary';

export type AppScreen = "menu" | "game" | "settings" | "new_game";

export default function App() {
  const { gameState } = useGameStore();
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(gameState ? "game" : "menu");
  const [previousScreen, setPreviousScreen] = useState<AppScreen>("menu");

  const navigateTo = (screen: AppScreen) => {
    setPreviousScreen(currentScreen);
    setCurrentScreen(screen);
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case "menu":
        return <MainMenu onNavigate={navigateTo} hasGame={!!gameState} />;
      case "settings":
        return <SettingsView onNavigate={navigateTo} backScreen={previousScreen === "game" && gameState ? "game" : "menu"} />;
      case "new_game":
        return <NewGameView onNavigate={navigateTo} />;
      case "game":
        return gameState ? <GameUI onNavigate={navigateTo} /> : <MainMenu onNavigate={navigateTo} hasGame={false} />;
      default:
        return <MainMenu onNavigate={navigateTo} hasGame={!!gameState} />;
    }
  };

  return (
    <ErrorBoundary>
      {renderScreen()}
    </ErrorBoundary>
  );
}


