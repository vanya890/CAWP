import React, { useState, useRef, useEffect, useCallback } from "react";
import { Location, Character } from "../types/game";
import { 
  MapPin, 
  Navigation, 
  Compass, 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  CloudSun, 
  ShieldAlert, 
  Users, 
  Move,
  Layers,
  Sparkles,
  Info,
  Crosshair,
  Maximize2,
  EyeOff,
  Building2,
  History,
  Wind,
  Landmark
} from "lucide-react";
import { cn } from "../utils/cn";

interface Props {
  locations: Record<string, Location>;
  characters?: Record<string, Character>;
  currentLocationId: string;
  isBlindfolded?: boolean;
  onTravel: (locationId: string) => void;
  onClose: () => void;
}

interface NodeCoord {
  x: number;
  y: number;
}

export default function MiniMapModal({ 
  locations, 
  characters = {}, 
  currentLocationId, 
  isBlindfolded = false,
  onTravel, 
  onClose 
}: Props) {
  const locList = Object.values(locations);
  const curLoc = locations[currentLocationId];

  // Selected node for inspection
  const [selectedLocId, setSelectedLocId] = useState<string>(currentLocationId);
  const [viewMode, setViewMode] = useState<"canvas" | "list">("canvas");

  // Canvas Transform (Pan & Zoom)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  // Node Dragging
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const dragStartPosRef = useRef<{ mouseX: number; mouseY: number; nodeX: number; nodeY: number }>({
    mouseX: 0,
    mouseY: 0,
    nodeX: 0,
    nodeY: 0
  });

  /**
   * Force-Directed Graph Auto-Layout Algorithm
   * Computes non-overlapping, balanced node coordinates and centers on player location
   */
  const computeForceDirectedLayout = useCallback((nodes: Location[], playerLocId: string): Record<string, NodeCoord> => {
    const coords: Record<string, NodeCoord> = {};
    const count = nodes.length;
    const centerX = 400;
    const centerY = 300;
    const baseRadius = Math.min(260, Math.max(150, count * 38));

    // 1. Initial circular seed
    nodes.forEach((loc, index) => {
      if (loc.id === playerLocId) {
        coords[loc.id] = { x: centerX, y: centerY };
      } else {
        const otherLocs = nodes.filter(l => l.id !== playerLocId);
        const otherIndex = otherLocs.findIndex(l => l.id === loc.id);
        const angle = (otherIndex / Math.max(1, otherLocs.length)) * 2 * Math.PI - Math.PI / 2;
        coords[loc.id] = {
          x: Math.round(centerX + Math.cos(angle) * baseRadius),
          y: Math.round(centerY + Math.sin(angle) * baseRadius)
        };
      }
    });

    // 2. Iterative Force Simulation (Spring-Electrical Relaxer)
    const iterations = 40;
    const kRepulse = 8000;
    const kSpring = 0.05;
    const idealDist = 130;

    for (let iter = 0; iter < iterations; iter++) {
      const forces: Record<string, { fx: number; fy: number }> = {};
      nodes.forEach(l => { forces[l.id] = { fx: 0, fy: 0 }; });

      // Repulsion between all node pairs
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const n1 = nodes[i];
          const n2 = nodes[j];
          const p1 = coords[n1.id];
          const p2 = coords[n2.id];
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = kRepulse / (dist * dist);
          const fX = (dx / dist) * force;
          const fY = (dy / dist) * force;

          forces[n1.id].fx -= fX;
          forces[n1.id].fy -= fY;
          forces[n2.id].fx += fX;
          forces[n2.id].fy += fY;
        }
      }

      // Spring attraction along graph connections
      nodes.forEach(n1 => {
        (n1.connections || []).forEach(targetId => {
          if (coords[targetId]) {
            const p1 = coords[n1.id];
            const p2 = coords[targetId];
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const springForce = (dist - idealDist) * kSpring;
            const fX = (dx / dist) * springForce;
            const fY = (dy / dist) * springForce;

            forces[n1.id].fx += fX;
            forces[n1.id].fy += fY;
          }
        });
      });

      // Apply forces with damping (preserve player node stability)
      nodes.forEach(n => {
        if (n.id !== playerLocId) {
          coords[n.id].x += Math.max(-15, Math.min(15, forces[n.id].fx));
          coords[n.id].y += Math.max(-15, Math.min(15, forces[n.id].fy));
        }
      });
    }

    return coords;
  }, []);

  const [nodePositions, setNodePositions] = useState<Record<string, NodeCoord>>(() => {
    return computeForceDirectedLayout(locList, currentLocationId);
  });

  // Auto-center camera on player location
  const centerOnPlayer = useCallback(() => {
    const playerPos = nodePositions[currentLocationId] || { x: 400, y: 300 };
    // Center of 800x600 viewport is (400, 300)
    setZoom(1);
    setPan({
      x: 400 - playerPos.x,
      y: 300 - playerPos.y
    });
  }, [nodePositions, currentLocationId]);

  // Center on player on modal mount
  useEffect(() => {
    centerOnPlayer();
  }, []);

  // Recalculate auto-layout
  const handleAutoArrange = () => {
    const newCoords = computeForceDirectedLayout(locList, currentLocationId);
    setNodePositions(newCoords);
    centerOnPlayer();
  };

  // Zoom handlers
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.15 : 0.85;
    setZoom(prev => Math.max(0.4, Math.min(2.5, prev * zoomFactor)));
  };

  // Canvas Pan Handlers
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).tagName === "svg" || (e.target as HTMLElement).id === "map-canvas-bg") {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    }
  };

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isPanning) {
      setPan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y
      });
    } else if (draggingNodeId) {
      const deltaX = (e.clientX - dragStartPosRef.current.mouseX) / zoom;
      const deltaY = (e.clientY - dragStartPosRef.current.mouseY) / zoom;
      
      setNodePositions(prev => ({
        ...prev,
        [draggingNodeId]: {
          x: Math.round(dragStartPosRef.current.nodeX + deltaX),
          y: Math.round(dragStartPosRef.current.nodeY + deltaY)
        }
      }));
    }
  }, [isPanning, draggingNodeId, zoom]);

  const handleMouseUp = () => {
    setIsPanning(false);
    setDraggingNodeId(null);
  };

  const handleNodeMouseDown = (locId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedLocId(locId);
    setDraggingNodeId(locId);
    const curPos = nodePositions[locId] || { x: 400, y: 300 };
    dragStartPosRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      nodeX: curPos.x,
      nodeY: curPos.y
    };
  };

  const selectedLoc = locations[selectedLocId] || curLoc;
  const isDirectlyConnected = (curLoc?.connections || []).includes(selectedLocId);
  const npcsInSelected = Object.values(characters).filter(c => c.locationId === selectedLocId && c.isAlive !== false);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 animate-in fade-in duration-150">
      <div className="bg-[#101013] border border-stone-800 rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        
        {/* Header */}
        <div className="px-4 py-3 border-b border-stone-800 bg-[#141418] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-950/60 border border-indigo-700/50 rounded-xl text-indigo-400">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-serif font-bold text-white flex items-center gap-2">
                Интерактивная Карта Мира
                <span className="text-xs font-sans font-normal text-stone-400 bg-stone-900 px-2 py-0.5 rounded-full border border-stone-800">
                  {locList.length} узлов
                </span>
              </h2>
              <p className="text-xs text-stone-400">
                Текущее положение: <span className="text-indigo-300 font-semibold">{curLoc?.name}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-stone-900 border border-stone-800 rounded-lg p-0.5 text-xs">
              <button
                onClick={() => setViewMode("canvas")}
                className={cn(
                  "px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5",
                  viewMode === "canvas" ? "bg-indigo-600 text-white shadow-sm" : "text-stone-400 hover:text-white"
                )}
              >
                <Layers className="w-3.5 h-3.5" />
                Граф
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={cn(
                  "px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5",
                  viewMode === "list" ? "bg-indigo-600 text-white shadow-sm" : "text-stone-400 hover:text-white"
                )}
              >
                <MapPin className="w-3.5 h-3.5" />
                Список
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-stone-400 hover:text-white hover:bg-stone-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body (Canvas / Inspector Split) */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
          
          {/* Blindfold Overlay */}
          {isBlindfolded && (
            <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-fadeIn">
              <div className="w-16 h-16 rounded-2xl bg-amber-950/60 border border-amber-600/50 flex items-center justify-center text-amber-400 mb-4 shadow-xl">
                <EyeOff className="w-8 h-8 animate-pulse" />
              </div>
              <h3 className="text-lg font-serif font-bold text-white mb-2">Глаза закрыты повязкой</h3>
              <p className="text-xs sm:text-sm text-stone-300 max-w-sm font-serif leading-relaxed">
                Вы ничего не видите вокруг и не можете сверяться с картой местности. Снимите повязку или избавьтесь от слепоты, чтобы восстановить обзор.
              </p>
            </div>
          )}

          {/* Main View Area */}
          <div className={cn("flex-1 flex flex-col bg-[#0B0B0D] relative overflow-hidden", isBlindfolded && "filter blur-lg pointer-events-none select-none")}>
            
            {viewMode === "canvas" ? (
              <div 
                className="flex-1 relative cursor-grab active:cursor-grabbing select-none overflow-hidden"
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onWheel={handleWheel}
              >
                {/* SVG Graph View */}
                <svg
                  id="map-canvas-bg"
                  ref={useRef(null)}
                  onMouseDown={handleCanvasMouseDown}
                  className="w-full h-full absolute inset-0"
                >
                  <defs>
                    <pattern id="mapGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <circle cx="20" cy="20" r="1" fill="#25252d" />
                      <line x1="0" y1="40" x2="40" y2="40" stroke="#18181f" strokeWidth="1" />
                      <line x1="40" y1="0" x2="40" y2="40" stroke="#18181f" strokeWidth="1" />
                    </pattern>
                  </defs>

                  <rect id="map-canvas-bg" width="100%" height="100%" fill="url(#mapGrid)" />

                  <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                    
                    {/* Render Graph Connection Edges */}
                    {locList.map(loc => {
                      const fromPos = nodePositions[loc.id];
                      if (!fromPos || !loc.connections) return null;

                      return loc.connections.map(targetId => {
                        const toPos = nodePositions[targetId];
                        if (!toPos) return null;
                        
                        // Avoid double lines by rendering when fromId < toId
                        if (loc.id > targetId && (locations[targetId]?.connections || []).includes(loc.id)) {
                          return null;
                        }

                        const isCurEdge = loc.id === currentLocationId || targetId === currentLocationId;
                        return (
                          <g key={`${loc.id}-${targetId}`}>
                            <line
                              x1={fromPos.x}
                              y1={fromPos.y}
                              x2={toPos.x}
                              y2={toPos.y}
                              stroke={isCurEdge ? "#6366f1" : "#374151"}
                              strokeWidth={isCurEdge ? 2.5 : 1.5}
                              strokeDasharray={isCurEdge ? undefined : "4,4"}
                              strokeOpacity={isCurEdge ? 0.9 : 0.6}
                            />
                          </g>
                        );
                      });
                    })}

                    {/* Render Graph Nodes */}
                    {locList.map(loc => {
                      const pos = nodePositions[loc.id] || { x: 400, y: 300 };
                      const isCurrent = loc.id === currentLocationId;
                      const isSelected = loc.id === selectedLocId;
                      const isConnected = (curLoc?.connections || []).includes(loc.id);

                      return (
                        <g
                          key={loc.id}
                          transform={`translate(${pos.x}, ${pos.y})`}
                          onMouseDown={(e) => handleNodeMouseDown(loc.id, e)}
                          className="cursor-pointer"
                        >
                          {/* Pulsing ring for current player location */}
                          {isCurrent && (
                            <circle
                              r="26"
                              fill="none"
                              stroke="#10b981"
                              strokeWidth="2"
                              className="animate-ping opacity-30"
                            />
                          )}

                          {/* Outer Selection Highlight */}
                          {isSelected && (
                            <circle
                              r="22"
                              fill="none"
                              stroke="#6366f1"
                              strokeWidth="2.5"
                              strokeDasharray="4,2"
                            />
                          )}

                          {/* Main Node Body */}
                          <circle
                            r="16"
                            fill={isCurrent ? "#059669" : isConnected ? "#1e1b4b" : "#1c1917"}
                            stroke={isCurrent ? "#34d399" : isConnected ? "#6366f1" : "#44403c"}
                            strokeWidth="2"
                            className="transition-all hover:scale-110"
                          />

                          {/* Node Center Icon / Indicator */}
                          <circle
                            r="4"
                            fill={isCurrent ? "#ecfdf5" : isConnected ? "#a5b4fc" : "#a8a29e"}
                          />

                          {/* Location Label */}
                          <text
                            y="28"
                            textAnchor="middle"
                            fill={isCurrent ? "#34d399" : isSelected ? "#ffffff" : "#d1d5db"}
                            fontSize="11"
                            fontWeight={isCurrent || isSelected ? "bold" : "normal"}
                            className="font-serif drop-shadow-md select-none pointer-events-none"
                          >
                            {loc.name}
                          </text>

                          {/* Status Badge below label */}
                          {isCurrent && (
                            <text
                              y="40"
                              textAnchor="middle"
                              fill="#10b981"
                              fontSize="9"
                              fontWeight="bold"
                              className="font-mono select-none pointer-events-none"
                            >
                              [ВЫ ЗДЕСЬ]
                            </text>
                          )}
                        </g>
                      );
                    })}

                  </g>
                </svg>

                {/* Floating Map Controls */}
                <div className="absolute bottom-4 left-4 flex flex-wrap items-center gap-2 bg-[#141418]/90 border border-stone-800 p-1.5 rounded-xl backdrop-blur-md shadow-lg z-10">
                  <button
                    onClick={() => setZoom(prev => Math.min(2.5, prev + 0.2))}
                    className="p-1.5 text-stone-400 hover:text-white hover:bg-stone-800 rounded-lg"
                    title="Приблизить"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setZoom(prev => Math.max(0.4, prev - 0.2))}
                    className="p-1.5 text-stone-400 hover:text-white hover:bg-stone-800 rounded-lg"
                    title="Отдалить"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <div className="w-[1px] h-4 bg-stone-800" />
                  <button
                    onClick={centerOnPlayer}
                    className="px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:text-white bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-800/40 rounded-lg flex items-center gap-1.5 transition-all"
                    title="Сфокусировать камеру на персонаже"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
                    На Героя
                  </button>
                  <button
                    onClick={handleAutoArrange}
                    className="px-2.5 py-1 text-xs font-semibold text-indigo-300 hover:text-white bg-indigo-950/40 hover:bg-indigo-900/60 border border-indigo-800/40 rounded-lg flex items-center gap-1.5 transition-all"
                    title="Автоматическое силовое выравнивание графа"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-indigo-400" />
                    Авто-выравнивание
                  </button>
                </div>

                <div className="absolute top-3 left-3 text-[11px] text-stone-500 bg-[#121215]/80 px-2.5 py-1 rounded-lg border border-stone-800/60 flex items-center gap-1.5">
                  <Move className="w-3 h-3 text-stone-400" />
                  <span>Перетаскивайте узлы мышкой • Колесико — зум</span>
                </div>
              </div>
            ) : (
              // List View of Locations
              <div className="flex-1 p-4 overflow-y-auto space-y-2">
                {locList.map(loc => {
                  const isCurrent = loc.id === currentLocationId;
                  const isSelected = loc.id === selectedLocId;
                  const isConnected = (curLoc?.connections || []).includes(loc.id);

                  return (
                    <div
                      key={loc.id}
                      onClick={() => setSelectedLocId(loc.id)}
                      className={cn(
                        "p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between",
                        isCurrent 
                          ? "bg-emerald-950/20 border-emerald-800/50 text-emerald-200" 
                          : isSelected
                            ? "bg-indigo-950/30 border-indigo-700/60 text-white"
                            : "bg-[#141418] border-stone-800 text-stone-300 hover:border-stone-700"
                      )}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-serif font-bold text-sm">
                          <MapPin className={cn("w-4 h-4", isCurrent ? "text-emerald-400" : isConnected ? "text-indigo-400" : "text-stone-500")} />
                          <span>{loc.name}</span>
                          {isCurrent && (
                            <span className="text-[10px] bg-emerald-900/60 text-emerald-300 px-2 py-0.5 rounded-full">
                              Текущая
                            </span>
                          )}
                          {isConnected && !isCurrent && (
                            <span className="text-[10px] bg-indigo-900/60 text-indigo-300 px-2 py-0.5 rounded-full">
                              Доступен переход
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-400 line-clamp-1">{loc.description}</p>
                      </div>

                      {isConnected && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onTravel(loc.id);
                            onClose();
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          Перейти
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

          </div>

          {/* Right Inspector Panel */}
          <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-stone-800 bg-[#141417] p-5 flex flex-col justify-between overflow-y-auto shrink-0">
            <div className="space-y-4">
              <div className="border-b border-stone-800 pb-3">
                <div className="text-[10px] uppercase font-bold text-stone-500 tracking-wider flex items-center gap-1 mb-1">
                  <Info className="w-3.5 h-3.5 text-indigo-400" />
                  Инспектор узла
                </div>
                <h3 className="text-lg font-serif font-bold text-white">{selectedLoc.name}</h3>
                {selectedLoc.id === currentLocationId ? (
                  <div className="text-xs text-emerald-400 font-semibold flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5" /> Вы находитесь здесь
                  </div>
                ) : isDirectlyConnected ? (
                  <div className="text-xs text-indigo-400 font-semibold flex items-center gap-1 mt-1">
                    <Navigation className="w-3.5 h-3.5" /> Соединена прямым путем
                  </div>
                ) : (
                  <div className="text-xs text-stone-500 flex items-center gap-1 mt-1">
                    Далекая локация
                  </div>
                )}
              </div>

              {selectedLoc.weather && (
                <div className="bg-amber-950/20 border border-amber-800/30 p-2.5 rounded-xl text-xs text-amber-300 flex items-center gap-2">
                  <CloudSun className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Погода: {selectedLoc.weather}</span>
                </div>
              )}

              {selectedLoc.atmosphere && (
                <div className="bg-purple-950/20 border border-purple-800/30 p-2.5 rounded-xl text-xs text-purple-300 flex items-center gap-2">
                  <Wind className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Атмосфера: {selectedLoc.atmosphere}</span>
                </div>
              )}

              <div className="space-y-1">
                <div className="text-[11px] uppercase font-bold text-stone-500">Описание:</div>
                <p className="text-xs text-stone-300 font-serif leading-relaxed">
                  {selectedLoc.description}
                </p>
              </div>

              {selectedLoc.preHistory && (
                <div className="space-y-1 pt-2 border-t border-stone-800/60">
                  <div className="text-[11px] uppercase font-bold text-stone-500 flex items-center gap-1">
                    <History className="w-3.5 h-3.5 text-amber-400" />
                    История и происхождение:
                  </div>
                  <p className="text-xs text-stone-300 font-serif leading-relaxed">
                    {selectedLoc.preHistory}
                  </p>
                </div>
              )}

              {selectedLoc.architecture && (
                <div className="space-y-1 pt-2 border-t border-stone-800/60">
                  <div className="text-[11px] uppercase font-bold text-stone-500 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                    Архитектура и материалы:
                  </div>
                  <p className="text-xs text-stone-300 font-serif leading-relaxed">
                    {selectedLoc.architecture}
                  </p>
                </div>
              )}

              {selectedLoc.designDetails && (
                <div className="space-y-1 pt-2 border-t border-stone-800/60">
                  <div className="text-[11px] uppercase font-bold text-stone-500 flex items-center gap-1">
                    <Landmark className="w-3.5 h-3.5 text-teal-400" />
                    Особенности и секреты:
                  </div>
                  <p className="text-xs text-stone-300 font-serif leading-relaxed">
                    {selectedLoc.designDetails}
                  </p>
                </div>
              )}

              {Array.isArray(selectedLoc.pointsOfInterest) && selectedLoc.pointsOfInterest.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-stone-800/60">
                  <div className="text-[11px] uppercase font-bold text-stone-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-rose-400" />
                    Точки интереса:
                  </div>
                  <ul className="space-y-1 text-xs text-stone-400">
                    {selectedLoc.pointsOfInterest.map((poi, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-rose-400">•</span>
                        <span>{poi}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedLoc.laws && selectedLoc.laws.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-stone-800/60">
                  <div className="text-[11px] uppercase font-bold text-stone-500 flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                    Законы и правила:
                  </div>
                  <ul className="space-y-1 text-xs text-stone-400">
                    {selectedLoc.laws.map((law, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-amber-400">•</span>
                        <span>{law}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {npcsInSelected.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-stone-800/60">
                  <div className="text-[11px] uppercase font-bold text-stone-500 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-indigo-400" />
                    Персонажи в локации ({npcsInSelected.length}):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {npcsInSelected.map(npc => (
                      <span key={npc.id} className="px-2 py-0.5 bg-stone-900 border border-stone-800 rounded-md text-[11px] text-stone-300 font-medium">
                        {npc.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Travel Action Button */}
            <div className="pt-4 border-t border-stone-800 mt-4">
              {selectedLoc.id === currentLocationId ? (
                <div className="w-full py-2.5 text-center text-xs text-stone-500 bg-stone-900/50 rounded-xl border border-stone-800">
                  Вы уже находитесь в этой точке
                </div>
              ) : isDirectlyConnected ? (
                <button
                  onClick={() => {
                    onTravel(selectedLoc.id);
                    onClose();
                  }}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 transition-all"
                >
                  <Navigation className="w-4 h-4" />
                  Перейти в эту локацию
                </button>
              ) : (
                <div className="w-full py-2.5 text-center text-xs text-stone-500 bg-stone-900/50 rounded-xl border border-stone-800">
                  Нет прямого пути. Перемещайтесь через смежные узлы.
                </div>
              )}
            </div>

          </div>

        </div>

      </div>
    </div>
  );
}
