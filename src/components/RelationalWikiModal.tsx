import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { GameState } from "../types/game";
import { 
  buildRelationalGraph, 
  RelationalNode, 
  RelationalLink 
} from "../core/relational";
import HighlightedText from "./HighlightedText";
import { 
  BookOpen, 
  Globe, 
  MapPin, 
  User, 
  Shield, 
  Sparkles, 
  Package, 
  Scroll, 
  Dna, 
  Search, 
  X, 
  ArrowLeft, 
  ArrowRight, 
  Share2, 
  Link2, 
  Compass, 
  Network, 
  List,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Scale,
  Fingerprint,
  Coins,
  ShoppingBag
} from "lucide-react";
import { cn } from "../utils/cn";
import ForceGraph2D from 'react-force-graph-2d';

interface Props {
  gameState: GameState;
  initialEntityId?: string;
  onClose: () => void;
  onInspectNpc?: (npcId: string) => void;
  onInspectLocation?: (locationId: string) => void;
  onInspectItem?: (item: any) => void;
}

type CategoryFilter = "all" | "world" | "location" | "character" | "faction" | "deity" | "race" | "quest" | "item" | "glossary" | "law" | "trait" | "currency" | "shop" | "commodity";

export default function RelationalWikiModal({
  gameState,
  initialEntityId,
  onClose,
  onInspectNpc,
  onInspectLocation,
  onInspectItem
}: Props) {
  // Build relational database graph
  const relationalGraph = useMemo(() => buildRelationalGraph(gameState), [gameState]);

  // Find root or requested node
  const defaultNodeId = initialEntityId && relationalGraph.nodes[initialEntityId]
    ? initialEntityId
    : "node_world_root";

  // Article navigation history stack (Wikipedia / Obsidian back-forward)
  const [history, setHistory] = useState<string[]>([defaultNodeId]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [viewMode, setViewMode] = useState<"article" | "graph">("article");
  
  // By default, show all types except laws and traits (too many of them), user can toggle
  const [activeGraphTypes, setActiveGraphTypes] = useState<Set<string>>(new Set([
    "world", "location", "character", "faction", "deity", "race", "quest", "item", "glossary", "currency", "shop"
  ]));

  const toggleGraphType = (type: string) => {
    setActiveGraphTypes(prev => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const currentNodeId = history[historyIndex] || defaultNodeId;
  const currentNode = relationalGraph.nodes[currentNodeId] || relationalGraph.nodes["node_world_root"];

  const navigateTo = (nodeId: string) => {
    if (!relationalGraph.nodes[nodeId]) return;
    const nextHistory = history.slice(0, historyIndex + 1);
    nextHistory.push(nodeId);
    setHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
  };

  const handleBack = () => {
    if (historyIndex > 0) setHistoryIndex(historyIndex - 1);
  };

  const handleForward = () => {
    if (historyIndex < history.length - 1) setHistoryIndex(historyIndex + 1);
  };

  // Filtered node list for search drawer
  const filteredNodes = useMemo(() => {
    const list = Object.values(relationalGraph.nodes);
    return list.filter((node) => {
      if (categoryFilter !== "all" && node.type !== categoryFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return node.name.toLowerCase().includes(q) || node.description.toLowerCase().includes(q);
    });
  }, [relationalGraph, categoryFilter, searchQuery]);

  const getCategoryIcon = (type: string) => {
    switch (type) {
      case "world": return <Globe className="w-4 h-4 text-fuchsia-400" />;
      case "location": return <MapPin className="w-4 h-4 text-cyan-400" />;
      case "character": return <User className="w-4 h-4 text-amber-400" />;
      case "faction": return <Shield className="w-4 h-4 text-emerald-400" />;
      case "deity": return <Sparkles className="w-4 h-4 text-purple-400" />;
      case "race": return <Dna className="w-4 h-4 text-rose-400" />;
      case "item": return <Package className="w-4 h-4 text-orange-400" />;
      case "quest": return <Scroll className="w-4 h-4 text-blue-400" />;
      case "glossary": return <BookOpen className="w-4 h-4 text-indigo-400" />;
      case "law": return <Scale className="w-4 h-4 text-yellow-400" />;
      case "trait": return <Fingerprint className="w-4 h-4 text-teal-400" />;
      case "currency": return <Coins className="w-4 h-4 text-amber-400" />;
      case "shop": return <ShoppingBag className="w-4 h-4 text-emerald-400" />;
      case "commodity": return <Scale className="w-4 h-4 text-cyan-400" />;
      default: return <BookOpen className="w-4 h-4 text-stone-400" />;
    }
  };

  const getCategoryColor = (type: string) => {
    switch (type) {
      case "world": return "#e879f9"; // fuchsia-400
      case "location": return "#22d3ee"; // cyan-400
      case "character": return "#fbbf24"; // amber-400
      case "faction": return "#34d399"; // emerald-400
      case "deity": return "#c084fc"; // purple-400
      case "race": return "#fb7185"; // rose-400
      case "item": return "#fb923c"; // orange-400
      case "quest": return "#60a5fa"; // blue-400
      case "glossary": return "#818cf8"; // indigo-400
      case "law": return "#facc15"; // yellow-400
      case "trait": return "#2dd4bf"; // teal-400
      case "currency": return "#f59e0b"; // amber-500
      case "shop": return "#10b981"; // emerald-500
      case "commodity": return "#06b6d4"; // cyan-500
      default: return "#a8a29e"; // stone-400
    }
  };

  const getCategoryBadgeClass = (type: string) => {
    switch (type) {
      case "world": return "bg-fuchsia-950/60 text-fuchsia-300 border-fuchsia-800/40";
      case "location": return "bg-cyan-950/60 text-cyan-300 border-cyan-800/40";
      case "character": return "bg-amber-950/60 text-amber-300 border-amber-800/40";
      case "faction": return "bg-emerald-950/60 text-emerald-300 border-emerald-800/40";
      case "deity": return "bg-purple-950/60 text-purple-300 border-purple-800/40";
      case "race": return "bg-rose-950/60 text-rose-300 border-rose-800/40";
      case "item": return "bg-orange-950/60 text-orange-300 border-orange-800/40";
      case "quest": return "bg-blue-950/60 text-blue-300 border-blue-800/40";
      case "glossary": return "bg-indigo-950/60 text-indigo-300 border-indigo-800/40";
      case "law": return "bg-yellow-950/60 text-yellow-300 border-yellow-800/40";
      case "trait": return "bg-teal-950/60 text-teal-300 border-teal-800/40";
      case "currency": return "bg-amber-950/60 text-amber-300 border-amber-800/40";
      case "shop": return "bg-emerald-950/60 text-emerald-300 border-emerald-800/40";
      case "commodity": return "bg-cyan-950/60 text-cyan-300 border-cyan-800/40";
      default: return "bg-stone-900 text-stone-300 border-stone-700";
    }
  };

  // Convert to react-force-graph-2d format
  const graphData = useMemo(() => {
    const validNodes = Object.values(relationalGraph.nodes).filter(n => activeGraphTypes.has(n.type));
    const validNodeIds = new Set(validNodes.map(n => n.id));
    
    return {
      nodes: validNodes.map(node => ({
        id: node.id,
        name: node.name,
        type: node.type,
        val: node.id === "node_world_root" ? 8 : ((node.incomingLinks?.length || 1) + (node.outgoingLinks?.length || 1))
      })),
      links: relationalGraph.edges
        .filter(edge => validNodeIds.has(edge.source) && validNodeIds.has(edge.target))
        .map(edge => ({
          source: edge.source,
          target: edge.target,
          label: edge.label
        }))
    };
  }, [relationalGraph, activeGraphTypes]);

  const fgRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  useEffect(() => {
    if (containerRef.current) {
      const { width, height } = containerRef.current.getBoundingClientRect();
      setDimensions({ width, height });
    }
  }, [viewMode]);

  useEffect(() => {
    // Center camera on current node when switching to graph mode or navigating
    if (viewMode === "graph" && fgRef.current && currentNodeId) {
      fgRef.current.centerAt(0, 0, 1000);
      fgRef.current.zoom(2.5, 1000);
    }
  }, [viewMode, currentNodeId]);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-[#111115] border border-stone-800 w-full max-w-6xl h-[92vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden text-stone-200">
        
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-stone-800/80 bg-stone-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-950/60 border border-indigo-800/50 rounded-xl text-indigo-400">
              <Network className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white font-serif">
                  Реляционная База Знаний
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-indigo-950/80 text-indigo-300 border border-indigo-800/50">
                  Obsidian Graph & Wiki
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Связанный граф сущностей, фракций, персонажей и хроник
              </p>
            </div>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-stone-900 rounded-xl p-1 border border-stone-800">
              <button
                onClick={handleBack}
                disabled={historyIndex <= 0}
                className="p-1.5 text-stone-400 hover:text-white disabled:opacity-30 disabled:hover:text-stone-400 rounded-lg transition-colors"
                title="Назад по истории браузера"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleForward}
                disabled={historyIndex >= history.length - 1}
                className="p-1.5 text-stone-400 hover:text-white disabled:opacity-30 disabled:hover:text-stone-400 rounded-lg transition-colors"
                title="Вперед по истории браузера"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center bg-stone-900 rounded-xl p-1 border border-stone-800">
              <button
                onClick={() => setViewMode("article")}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors",
                  viewMode === "article" ? "bg-stone-800 text-white" : "text-stone-400 hover:text-stone-200"
                )}
              >
                <List className="w-3.5 h-3.5" />
                <span>Статья</span>
              </button>
              <button
                onClick={() => setViewMode("graph")}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors",
                  viewMode === "graph" ? "bg-indigo-950 text-indigo-300 border border-indigo-800/50" : "text-stone-400 hover:text-stone-200"
                )}
              >
                <Network className="w-3.5 h-3.5" />
                <span>Интерактивный Граф</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 text-stone-400 hover:text-white rounded-xl hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Body: Sidebar Drawer + Content Area */}
        <div className="flex-1 flex overflow-hidden">

          {/* Left Index Sidebar Drawer */}
          <div className="w-64 sm:w-72 border-r border-stone-800/80 bg-stone-950/40 flex flex-col shrink-0">
            {/* Search Box */}
            <div className="p-3 border-b border-stone-800/60 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-stone-500" />
                <input
                  type="text"
                  placeholder="Поиск по реляционной базе..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-stone-900 text-xs text-white pl-9 pr-3 py-2 rounded-xl border border-stone-800 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              {/* Category Pills */}
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto custom-scrollbar pt-1">
                {[
                  { id: "all", label: "Все" },
                  { id: "world", label: "Мир" },
                  { id: "location", label: "Локации" },
                  { id: "character", label: "НПС" },
                  { id: "faction", label: "Фракции" },
                  { id: "currency", label: "Валюты" },
                  { id: "shop", label: "Лавки" },
                  { id: "deity", label: "Боги" },
                  { id: "race", label: "Расы" },
                  { id: "quest", label: "Квесты" },
                  { id: "item", label: "Предметы" },
                  { id: "glossary", label: "Лор" },
                  { id: "law", label: "Законы" },
                  { id: "trait", label: "Черты" }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setCategoryFilter(cat.id as CategoryFilter)}
                    className={cn(
                      "px-2 py-0.5 text-[10px] rounded-lg border font-medium transition-colors",
                      categoryFilter === cat.id
                        ? "bg-indigo-950 text-indigo-300 border-indigo-700"
                        : "bg-stone-900/80 text-stone-400 border-stone-800 hover:text-stone-200"
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* List of Entities */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
              {filteredNodes.length === 0 ? (
                <div className="text-center py-8 text-xs text-stone-500">
                  Записи не найдены.
                </div>
              ) : (
                filteredNodes.map((node) => {
                  const isActive = node.id === currentNodeId;
                  return (
                    <button
                      key={node.id}
                      onClick={() => navigateTo(node.id)}
                      className={cn(
                        "w-full text-left p-2 rounded-xl text-xs flex items-center justify-between border transition-all",
                        isActive
                          ? "bg-stone-900 text-white border-stone-700 shadow-sm"
                          : "border-transparent text-stone-400 hover:text-stone-200 hover:bg-stone-900/50"
                      )}
                    >
                      <div className="flex items-center gap-2 truncate pr-1">
                        {getCategoryIcon(node.type)}
                        <span className="font-medium truncate font-serif">{node.name}</span>
                      </div>
                      <span className="text-[9px] px-1.5 py-0.5 rounded font-mono shrink-0 bg-stone-950 text-stone-500 border border-stone-800">
                        {node.type}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Main Content Panel */}
          <div className={cn(
            "flex-1 overflow-hidden relative bg-stone-950/20",
            viewMode !== "graph" && "overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar"
          )}>
            {viewMode === "graph" ? (
              /* Beautiful Interactive 2D Graph Mode Visualizer */
              <div 
                className="w-full h-full relative overflow-hidden bg-[#0A0A0D]"
                ref={containerRef}
              >
                {/* Graph Filters Overlay */}
                <div className="absolute top-4 left-4 z-10 bg-stone-950/80 p-3 border border-stone-800/80 rounded-xl backdrop-blur-sm flex flex-col gap-2 max-w-[200px]">
                  <div className="text-[10px] uppercase font-bold text-stone-500 mb-1">Фильтры Графа</div>
                  <div className="flex flex-col gap-1.5 max-h-[60vh] overflow-y-auto custom-scrollbar pr-2">
                    {[
                      { id: "world", label: "Мир" },
                      { id: "location", label: "Локации" },
                      { id: "character", label: "Персонажи" },
                      { id: "faction", label: "Фракции" },
                      { id: "deity", label: "Боги" },
                      { id: "race", label: "Расы" },
                      { id: "quest", label: "Квесты" },
                      { id: "item", label: "Предметы" },
                      { id: "glossary", label: "Словарь" },
                      { id: "law", label: "Законы/Догмы" },
                      { id: "trait", label: "Традиции" }
                    ].map((type) => (
                      <label key={type.id} className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer hover:text-white transition-colors">
                        <input 
                          type="checkbox" 
                          checked={activeGraphTypes.has(type.id)}
                          onChange={() => toggleGraphType(type.id)}
                          className="rounded border-stone-700 bg-stone-900 text-indigo-500 focus:ring-indigo-500 focus:ring-offset-stone-900"
                        />
                        <span className="truncate">{type.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* react-force-graph-2d canvas implementation */}
                <ForceGraph2D
                  ref={fgRef}
                  width={dimensions.width}
                  height={dimensions.height}
                  graphData={graphData}
                  nodeId="id"
                  nodeVal="val"
                  nodeLabel="name"
                  nodeColor={(node: any) => getCategoryColor(node.type)}
                  nodeRelSize={4}
                  linkColor={() => "#2d2d39"}
                  linkWidth={1.5}
                  linkDirectionalParticles={2}
                  linkDirectionalParticleWidth={2}
                  d3VelocityDecay={0.3}
                  onNodeClick={(node: any) => navigateTo(node.id)}
                  nodeCanvasObject={(node: any, ctx, globalScale) => {
                    const label = node.name;
                    const fontSize = 12/globalScale;
                    ctx.font = `${fontSize}px Sans-Serif`;
                    const textWidth = ctx.measureText(label).width;
                    const bckgDimensions = [textWidth, fontSize].map(n => n + fontSize * 0.2); // some padding

                    ctx.fillStyle = 'rgba(10, 10, 13, 0.8)';
                    ctx.fillRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, bckgDimensions[0], bckgDimensions[1]);

                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = node.id === currentNodeId ? '#ffffff' : getCategoryColor(node.type);
                    
                    // Highlight selected node
                    if (node.id === currentNodeId) {
                      ctx.strokeStyle = '#6366f1';
                      ctx.lineWidth = 2 / globalScale;
                      ctx.strokeRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, bckgDimensions[0], bckgDimensions[1]);
                    }
                    
                    ctx.fillText(label, node.x, node.y);
                    node.__bckgDimensions = bckgDimensions; // to re-use in nodePointerAreaPaint
                  }}
                  nodePointerAreaPaint={(node: any, color, ctx) => {
                    ctx.fillStyle = color;
                    const bckgDimensions = node.__bckgDimensions;
                    bckgDimensions && ctx.fillRect(node.x - bckgDimensions[0] / 2, node.y - bckgDimensions[1] / 2, bckgDimensions[0], bckgDimensions[1]);
                  }}
                />

                {/* Floating Map Zoom/Pan Controls */}
                <div className="absolute left-4 bottom-4 flex flex-col gap-1.5 p-1.5 bg-stone-900/90 backdrop-blur border border-stone-800 rounded-xl shadow-lg pointer-events-auto z-10">
                  <button
                    onClick={() => fgRef.current?.zoom(fgRef.current.zoom() * 1.25, 400)}
                    className="p-1.5 hover:bg-stone-800 text-stone-300 hover:text-white rounded-lg transition-colors"
                    title="Приблизить"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => fgRef.current?.zoom(fgRef.current.zoom() * 0.75, 400)}
                    className="p-1.5 hover:bg-stone-800 text-stone-300 hover:text-white rounded-lg transition-colors"
                    title="Отдалить"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      fgRef.current?.centerAt(0, 0, 400);
                      fgRef.current?.zoom(1.5, 400);
                    }}
                    className="p-1.5 hover:bg-stone-800 text-stone-300 hover:text-white rounded-lg transition-colors"
                    title="Сбросить масштаб"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      fgRef.current?.d3ReheatSimulation();
                    }}
                    className="p-1.5 hover:bg-stone-800 text-stone-300 hover:text-white rounded-lg transition-colors"
                    title="Выровнять узлы"
                  >
                    <Network className="w-4 h-4 text-indigo-400" />
                  </button>
                </div>

                {/* Sleek Floating Node Inspector Side Card */}
                {currentNode && (
                  <div className="absolute right-4 top-4 bottom-4 w-72 sm:w-80 bg-[#121217]/95 backdrop-blur border border-stone-800 rounded-2xl p-4 flex flex-col justify-between shadow-2xl pointer-events-auto z-10 max-h-[calc(100%-2rem)]">
                    <div className="space-y-4 overflow-y-auto custom-scrollbar flex-1 pb-4">
                      {/* Category Tag Header */}
                      <div className="flex items-center justify-between">
                        <span className={cn("text-[9px] px-2 py-0.5 rounded-full border font-mono font-bold uppercase", getCategoryBadgeClass(currentNode.type))}>
                          {currentNode.categoryLabel}
                        </span>
                        <span className="text-[10px] text-stone-500 font-mono">ID: {currentNode.id}</span>
                      </div>

                      {/* Header title */}
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-stone-950 border border-stone-800 rounded-xl text-stone-300 shrink-0">
                          {getCategoryIcon(currentNode.type)}
                        </div>
                        <h3 className="text-base font-bold font-serif text-white tracking-tight">{currentNode.name}</h3>
                      </div>

                      {/* Attribute Badges inside inspector */}
                      {Object.keys(currentNode.attributes).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {Object.entries(currentNode.attributes).slice(0, 4).map(([key, val]) => {
                            if (val === undefined || val === null || val === "" || (Array.isArray(val) && val.length === 0)) return null;
                            const displayVal = typeof val === "object" ? JSON.stringify(val) : String(val);
                            return (
                              <div key={key} className="bg-stone-950 px-2 py-0.5 rounded-lg border border-stone-800/60 text-[10px] flex items-center gap-1 max-w-full">
                                <span className="text-stone-500 capitalize">{key}:</span>
                                <span className="text-stone-300 font-medium truncate max-w-[120px]">{displayVal}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Description extract */}
                      <div className="space-y-1">
                        <div className="text-[10px] uppercase font-bold text-stone-500 font-mono">Аннотация лора:</div>
                        <p className="text-xs text-stone-300 font-serif leading-relaxed line-clamp-[8] bg-stone-950/60 p-3 rounded-xl border border-stone-800/50 italic whitespace-pre-wrap">
                          {currentNode.description.length > 400
                            ? `${currentNode.description.slice(0, 400)}...`
                            : currentNode.description}
                        </p>
                      </div>

                      {/* Direct links summary list */}
                      {currentNode.outgoingLinks.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] uppercase font-bold text-stone-500 font-mono">Прямые связи ({currentNode.outgoingLinks.length}):</div>
                          <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                            {currentNode.outgoingLinks.slice(0, 4).map((link, lIdx) => (
                              <button
                                key={lIdx}
                                onClick={() => navigateTo(link.targetId)}
                                className="w-full text-left bg-stone-950 hover:bg-stone-900 border border-stone-800/80 px-2.5 py-1.5 rounded-lg text-[11px] flex items-center justify-between transition-colors"
                              >
                                <span className="text-stone-300 truncate font-serif">{link.targetName}</span>
                                <span className="text-[9px] text-indigo-400 font-sans font-medium shrink-0">{link.relationLabel}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Quick navigation actions */}
                    <div className="pt-3 border-t border-stone-800/80 flex flex-col gap-2 shrink-0">
                      <button
                        onClick={() => setViewMode("article")}
                        className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500/30 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>Читать статью лора</span>
                      </button>

                      <div className="flex gap-2">
                        {currentNode.type === "location" && onInspectLocation && (
                          <button
                            onClick={() => {
                              onClose();
                              onInspectLocation(currentNode.id);
                            }}
                            className="flex-1 py-1.5 bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-800/60 rounded-lg text-[10px] font-medium flex items-center justify-center gap-1 transition-colors"
                          >
                            <Compass className="w-3.5 h-3.5" />
                            <span>Карта</span>
                          </button>
                        )}
                        {currentNode.type === "character" && onInspectNpc && currentNode.id !== "player" && (
                          <button
                            onClick={() => {
                              onClose();
                              onInspectNpc(currentNode.id);
                            }}
                            className="flex-1 py-1.5 bg-amber-950 hover:bg-amber-900 text-amber-300 border border-amber-800/60 rounded-lg text-[10px] font-medium flex items-center justify-center gap-1 transition-colors"
                          >
                            <User className="w-3.5 h-3.5" />
                            <span>Беседа</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Article View Mode */
              <div className="space-y-6 max-w-4xl mx-auto">
                {/* Article Top Header Card */}
                <div className="bg-stone-900/90 border border-stone-800 p-5 rounded-2xl space-y-3 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800/80 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-stone-950 border border-stone-800 rounded-xl">
                        {getCategoryIcon(currentNode.type)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={cn("text-[10px] px-2 py-0.5 rounded-full border font-mono font-semibold uppercase", getCategoryBadgeClass(currentNode.type))}>
                            {currentNode.categoryLabel}
                          </span>
                          <span className="text-[10px] text-stone-500 font-mono">ID: {currentNode.id}</span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-bold text-white font-serif tracking-tight mt-0.5">
                          {currentNode.name}
                        </h1>
                      </div>
                    </div>

                    {/* Inspection Quick Actions */}
                    <div className="flex items-center gap-2">
                      {currentNode.type === "location" && onInspectLocation && (
                        <button
                          onClick={() => {
                            onClose();
                            onInspectLocation(currentNode.id);
                          }}
                          className="px-3 py-1.5 bg-cyan-950 hover:bg-cyan-900 text-cyan-200 border border-cyan-800/60 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Перейти на карту</span>
                        </button>
                      )}
                      {currentNode.type === "character" && onInspectNpc && currentNode.id !== "player" && (
                        <button
                          onClick={() => {
                            onClose();
                            onInspectNpc(currentNode.id);
                          }}
                          className="px-3 py-1.5 bg-amber-950 hover:bg-amber-900 text-amber-200 border border-amber-800/60 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors"
                        >
                          <User className="w-3.5 h-3.5" />
                          <span>Заговорить</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Attributes Badges Grid */}
                  {Object.keys(currentNode.attributes).length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {Object.entries(currentNode.attributes).map(([key, val]) => {
                        if (val === undefined || val === null || val === "" || (Array.isArray(val) && val.length === 0)) return null;
                        const displayVal = typeof val === "object" ? JSON.stringify(val) : String(val);
                        return (
                          <div key={key} className="bg-stone-950/80 border border-stone-800/80 px-2.5 py-1 rounded-xl text-xs flex items-center gap-1.5">
                            <span className="text-stone-500 font-mono capitalize">{key}:</span>
                            <span className="text-stone-200 font-medium">{displayVal}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Original World Prompt Callout for World / Setting article */}
                {currentNode.type === "world" && (gameState.lore?.originalPrompt || gameState.worldContext) && (
                  <div className="bg-gradient-to-br from-amber-950/40 via-stone-900/60 to-stone-950 border border-amber-800/40 p-5 rounded-2xl space-y-2 shadow-md">
                    <div className="flex items-center gap-2 text-amber-400 font-mono text-xs font-semibold uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Изначальный Замысел Создателя (Оригинальный Запрос)</span>
                    </div>
                    <blockquote className="text-sm sm:text-base text-amber-100/90 font-serif italic border-l-2 border-amber-500/60 pl-3 py-1 leading-relaxed bg-amber-950/20 rounded-r-xl">
                      "{gameState.lore?.originalPrompt || gameState.worldContext}"
                    </blockquote>
                  </div>
                )}

                {/* Article Main Text Section */}
                <div className="bg-stone-900/60 border border-stone-800 p-5 rounded-2xl space-y-3 shadow-md">
                  <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider font-mono flex items-center gap-2 border-b border-stone-800 pb-2">
                    <BookOpen className="w-4 h-4 text-indigo-400" />
                    <span>Описание и хроника статьи</span>
                  </h3>
                  <div className="text-sm sm:text-base leading-relaxed text-stone-200 font-serif">
                    <HighlightedText
                      text={currentNode.description}
                      gameState={gameState}
                      onInspectNpc={(npcId) => navigateTo(npcId)}
                      onInspectLocation={(locId) => navigateTo(locId)}
                    />
                  </div>
                </div>

                {/* Relational Outgoing Connections */}
                {currentNode.outgoingLinks.length > 0 && (
                  <div className="bg-stone-900/60 border border-stone-800 p-5 rounded-2xl space-y-3 shadow-md">
                    <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider font-mono flex items-center gap-2 border-b border-stone-800 pb-2">
                      <Link2 className="w-4 h-4 text-emerald-400" />
                      <span>Связанные узлы и связи (Outgoing Links)</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {currentNode.outgoingLinks.map((link, idx) => (
                        <button
                          key={idx}
                          onClick={() => navigateTo(link.targetId)}
                          className="text-left bg-stone-950/80 hover:bg-stone-900 border border-stone-800/80 p-2.5 rounded-xl text-xs flex items-center justify-between group transition-all"
                        >
                          <div className="flex items-center gap-2 truncate">
                            {getCategoryIcon(link.type)}
                            <div>
                              <div className="font-semibold text-stone-200 group-hover:text-white font-serif truncate">
                                {link.targetName}
                              </div>
                              <div className="text-[10px] text-stone-500 font-sans">
                                {link.relationLabel}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-stone-600 group-hover:text-indigo-400 transition-colors shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Obsidian Linked References (Backlinks) Section */}
                {currentNode.incomingLinks.length > 0 && (
                  <div className="bg-stone-900/60 border border-stone-800 p-5 rounded-2xl space-y-3 shadow-md">
                    <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider font-mono flex items-center gap-2 border-b border-stone-800 pb-2">
                      <Share2 className="w-4 h-4 text-amber-400" />
                      <span>Обратные ссылки лора (Obsidian Backlinks - {currentNode.incomingLinks.length})</span>
                    </h3>
                    <p className="text-xs text-stone-400">
                      Статьи и элементы базы данных, которые открыто упоминают или ссылаются на эту запись:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {currentNode.incomingLinks.map((backlink, idx) => (
                        <button
                          key={idx}
                          onClick={() => navigateTo(backlink.sourceId)}
                          className="text-left bg-stone-950/80 hover:bg-stone-900 border border-amber-900/30 p-2.5 rounded-xl text-xs flex items-center justify-between group transition-all"
                        >
                          <div className="flex items-center gap-2 truncate">
                            {getCategoryIcon(backlink.type)}
                            <div>
                              <div className="font-semibold text-amber-200 group-hover:text-white font-serif truncate">
                                {backlink.sourceName}
                              </div>
                              <div className="text-[10px] text-stone-500 font-sans">
                                {backlink.relationLabel}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-stone-600 group-hover:text-amber-400 transition-colors shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}
