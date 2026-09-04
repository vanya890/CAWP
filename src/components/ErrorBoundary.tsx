import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  private handleClearAndRestart = () => {
    indexedDB.deleteDatabase("keyval-store");
    localStorage.clear();
    sessionStorage.clear();
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen bg-[#0A0A0B] text-stone-300 flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-[#121214] p-8 rounded-2xl shadow-2xl border border-red-500/20 text-center">
            <div className="w-14 h-14 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 text-red-400 border border-red-500/20">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <h2 className="text-xl font-bold text-white mb-2">Произошла ошибка</h2>
            <p className="text-sm text-stone-400 mb-6 leading-relaxed">
              {this.state.error?.message || "Не удалось отобразить интерфейс игры."}
            </p>

            <div className="space-y-3">
              <button
                onClick={this.handleReset}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" /> Перезагрузить страницу
              </button>

              <button
                onClick={this.handleClearAndRestart}
                className="w-full bg-[#1C1C1F] hover:bg-stone-800 text-stone-400 hover:text-stone-200 text-xs py-2.5 rounded-xl border border-stone-800 transition-colors"
              >
                Сбросить сохранённые данные
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
