import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d';
import {
  Crosshair,
  Eye,
  EyeOff,
  Maximize2,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getCategoryStyle,
  getEdgeKey,
  getRelationStyle,
  type GraphEdgeData,
  type GraphNodeData,
  type SimLink,
  type SimNode,
} from '../types/graph';

interface CausalGraphCanvasProps {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  selectedNodeId: string | null;
  selectedEdgeKey: string | null;
  searchQuery: string;
  focusTrigger: { nodeId?: string; edgeKey?: string; seq: number } | null;
  compact?: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeKey: string | null) => void;
}

export function CausalGraphCanvas({
  nodes,
  edges,
  selectedNodeId,
  selectedEdgeKey,
  searchQuery,
  focusTrigger,
  compact = false,
  onSelectNode,
  onSelectEdge,
}: CausalGraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods | undefined>(undefined);
  const shouldAutoFitRef = useRef(true);
  const pendingFocusRef = useRef<{ nodeId?: string; edgeKey?: string; seq: number } | null>(null);
  const appliedFocusSeqRef = useRef<number | null>(null);
  const hoveredNodeRef = useRef<string | null>(null);
  const hoveredEdgeRef = useRef<string | null>(null);

  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);
  const [showParticles, setShowParticles] = useState(true);
  const [showAllEdgeLabels, setShowAllEdgeLabels] = useState(false);

  const syncCursor = useCallback(() => {
    if (!containerRef.current) return;
    containerRef.current.style.cursor =
      hoveredNodeRef.current || hoveredEdgeRef.current ? 'pointer' : 'grab';
  }, []);

  // Prevent auto-fit from overriding user pan, zoom, or drag gestures on the canvas
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const cancelAutoFitOnCanvasGesture = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target && target.tagName === 'CANVAS') {
        shouldAutoFitRef.current = false;
        pendingFocusRef.current = null;
      }
    };

    el.addEventListener('wheel', cancelAutoFitOnCanvasGesture, { passive: true });
    el.addEventListener('pointerdown', cancelAutoFitOnCanvasGesture, { passive: true });
    el.addEventListener('touchstart', cancelAutoFitOnCanvasGesture, { passive: true });

    return () => {
      el.removeEventListener('wheel', cancelAutoFitOnCanvasGesture);
      el.removeEventListener('pointerdown', cancelAutoFitOnCanvasGesture);
      el.removeEventListener('touchstart', cancelAutoFitOnCanvasGesture);
    };
  }, []);

  // Track container dimensions cleanly via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDimensions({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Build fresh force-graph dataset with automatic curvature for opposing pairs
  const graphData = useMemo(() => {
    const degreeMap = new Map<string, number>();
    const pairCount = new Map<string, number>();

    for (const e of edges) {
      degreeMap.set(e.source, (degreeMap.get(e.source) ?? 0) + 1);
      degreeMap.set(e.target, (degreeMap.get(e.target) ?? 0) + 1);
      const pairKey = [e.source, e.target].sort().join('::');
      pairCount.set(pairKey, (pairCount.get(pairKey) ?? 0) + 1);
    }

    const simNodes: SimNode[] = nodes.map((n) => ({
      ...n,
      degree: degreeMap.get(n.id) ?? 0,
    }));

    const seenPairs = new Map<string, number>();
    const simLinks: SimLink[] = edges.map((e) => {
      const pairKey = [e.source, e.target].sort().join('::');
      const totalForPair = pairCount.get(pairKey) ?? 1;
      const idx = seenPairs.get(pairKey) ?? 0;
      seenPairs.set(pairKey, idx + 1);

      let curvature = 0.08;
      if (totalForPair > 1) {
        curvature = idx % 2 === 0 ? 0.24 : -0.24;
      }

      return {
        id: getEdgeKey(e),
        source: e.source,
        target: e.target,
        sourceId: e.source,
        targetId: e.target,
        relation: e.relation,
        weight: e.weight,
        last_seen: e.last_seen,
        history: e.history,
        curvature,
      };
    });

    return { nodes: simNodes, links: simLinks };
  }, [nodes, edges]);

  // Helper to apply a pending camera fly-to target once node simulation coordinates exist
  const applyFocusTarget = useCallback(
    (target: { nodeId?: string; edgeKey?: string; seq: number }): boolean => {
      const fg = fgRef.current;
      if (!fg) return false;

      if (target.nodeId) {
        const targetNode = graphData.nodes.find((n) => n.id === target.nodeId);
        if (
          targetNode &&
          typeof targetNode.x === 'number' &&
          typeof targetNode.y === 'number' &&
          Number.isFinite(targetNode.x) &&
          Number.isFinite(targetNode.y)
        ) {
          fg.centerAt(targetNode.x, targetNode.y, 550);
          fg.zoom(2.15, 550);
          appliedFocusSeqRef.current = target.seq;
          pendingFocusRef.current = null;
          shouldAutoFitRef.current = false;
          return true;
        }
        return false;
      }

      if (target.edgeKey) {
        const targetLink = graphData.links.find((l) => l.id === target.edgeKey);
        if (targetLink) {
          const src =
            typeof targetLink.source === 'object'
              ? targetLink.source
              : graphData.nodes.find((n) => n.id === targetLink.sourceId);
          const tgt =
            typeof targetLink.target === 'object'
              ? targetLink.target
              : graphData.nodes.find((n) => n.id === targetLink.targetId);

          if (
            src &&
            tgt &&
            typeof src.x === 'number' &&
            typeof src.y === 'number' &&
            typeof tgt.x === 'number' &&
            typeof tgt.y === 'number' &&
            Number.isFinite(src.x) &&
            Number.isFinite(src.y) &&
            Number.isFinite(tgt.x) &&
            Number.isFinite(tgt.y)
          ) {
            fg.centerAt((src.x + tgt.x) / 2, (src.y + tgt.y) / 2, 550);
            fg.zoom(1.85, 550);
            appliedFocusSeqRef.current = target.seq;
            pendingFocusRef.current = null;
            shouldAutoFitRef.current = false;
            return true;
          }
        }
        return false;
      }

      return false;
    },
    [graphData]
  );

  // Configure spacing forces so nodes spread elegantly and fit cleanly once settled
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;

    const hasUnappliedFocus =
      pendingFocusRef.current !== null ||
      (focusTrigger !== null && appliedFocusSeqRef.current !== focusTrigger.seq);

    shouldAutoFitRef.current = !hasUnappliedFocus;

    const chargeForce = fg.d3Force('charge') as
      | { strength?: (s: number) => void }
      | undefined;
    if (chargeForce?.strength) {
      chargeForce.strength(-360);
    }

    const linkForce = fg.d3Force('link') as
      | { distance?: (fn: (l: SimLink) => number) => void }
      | undefined;
    if (linkForce?.distance) {
      linkForce.distance(() => 125);
    }

    fg.d3ReheatSimulation();

    const timer = window.setTimeout(() => {
      if (pendingFocusRef.current) {
        applyFocusTarget(pendingFocusRef.current);
        return;
      }
      if (shouldAutoFitRef.current) {
        fg.zoomToFit(450, 105);
      }
    }, 650);
    return () => window.clearTimeout(timer);
    // Intentionally keyed on graphData changes; focusTrigger is handled in its dedicated effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphData, applyFocusTarget]);

  // Smooth camera fly-to when user selects from Search, Inspector, or expands from NewsGraphDrawer
  useEffect(() => {
    if (!focusTrigger) return;
    if (appliedFocusSeqRef.current === focusTrigger.seq) return;

    pendingFocusRef.current = focusTrigger;
    shouldAutoFitRef.current = false;

    applyFocusTarget(focusTrigger);
  }, [focusTrigger, applyFocusTarget]);

  // Compute highlighted nodes & edges for crisp 1-hop focus mode
  const highlightState = useMemo(() => {
    const activeNodes = new Set<string>();
    const activeEdges = new Set<string>();
    const normalizedSearch = searchQuery.trim().toLowerCase();

    const focusNodeId = hoveredNodeId ?? selectedNodeId;
    const focusEdgeKey = hoveredEdgeKey ?? selectedEdgeKey;

    if (focusEdgeKey) {
      const link = graphData.links.find((l) => l.id === focusEdgeKey);
      if (link) {
        activeEdges.add(link.id);
        activeNodes.add(link.sourceId);
        activeNodes.add(link.targetId);
      }
    } else if (focusNodeId) {
      activeNodes.add(focusNodeId);
      for (const link of graphData.links) {
        if (link.sourceId === focusNodeId || link.targetId === focusNodeId) {
          activeEdges.add(link.id);
          activeNodes.add(link.sourceId);
          activeNodes.add(link.targetId);
        }
      }
    } else if (normalizedSearch.length > 0) {
      for (const node of graphData.nodes) {
        if (
          node.label.toLowerCase().includes(normalizedSearch) ||
          node.id.toLowerCase().includes(normalizedSearch) ||
          node.category.toLowerCase().includes(normalizedSearch)
        ) {
          activeNodes.add(node.id);
        }
      }
      for (const link of graphData.links) {
        if (activeNodes.has(link.sourceId) || activeNodes.has(link.targetId)) {
          activeEdges.add(link.id);
        }
      }
    }

    const hasFocus = activeNodes.size > 0 || activeEdges.size > 0 || normalizedSearch.length > 0;
    return { activeNodes, activeEdges, hasFocus };
  }, [graphData, hoveredNodeId, hoveredEdgeKey, selectedNodeId, selectedEdgeKey, searchQuery]);

  const getNodeRadius = useCallback((node: SimNode) => {
    return 6 + Math.sqrt(Math.max(1, node.mentions)) * 2.3;
  }, []);

  const paintNode = useCallback(
    (rawNode: object, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const node = rawNode as SimNode;
      if (typeof node.x !== 'number' || typeof node.y !== 'number') return;

      const style = getCategoryStyle(node.category);
      const radius = getNodeRadius(node);
      const isSelected = node.id === selectedNodeId;
      const isHovered = node.id === hoveredNodeId;
      const isHighlighted = !highlightState.hasFocus || highlightState.activeNodes.has(node.id);

      ctx.save();
      ctx.globalAlpha = isHighlighted ? 1 : 0.2;

      // Ambient glow halo
      const haloRadius = radius + (isSelected ? 10 : isHovered ? 7 : 4);
      const gradient = ctx.createRadialGradient(
        node.x,
        node.y,
        radius * 0.4,
        node.x,
        node.y,
        haloRadius
      );
      gradient.addColorStop(0, style.glow);
      gradient.addColorStop(1, 'rgba(7, 11, 20, 0)');
      ctx.beginPath();
      ctx.arc(node.x, node.y, haloRadius, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      // Selection pulse ring
      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + 3.2, 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? '#F8FAFC' : style.color;
        ctx.lineWidth = (isSelected ? 1.8 : 1.2) / Math.sqrt(globalScale);
        ctx.stroke();
      }

      // Main sphere
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#0D1526';
      ctx.fill();
      ctx.lineWidth = 2.2 / Math.sqrt(globalScale);
      ctx.strokeStyle = style.color;
      ctx.stroke();

      // Inner bright core
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius * 0.46, 0, Math.PI * 2);
      ctx.fillStyle = style.color;
      ctx.fill();

      // High-contrast label pill below node
      const fontSize = Math.max(9.5, Math.min(13, 12.5 / Math.pow(globalScale, 0.35)));
      ctx.font = `${isSelected || isHovered ? 600 : 500} ${fontSize}px Inter, system-ui, sans-serif`;
      const textWidth = ctx.measureText(node.label).width;
      const padX = 5.5;
      const padY = 2.5;
      const boxW = textWidth + padX * 2;
      const boxH = fontSize + padY * 2;
      const labelY = node.y + radius + 5;

      // Rounded rect background for label
      const rx = node.x - boxW / 2;
      const ry = labelY;
      const r = 4;
      ctx.beginPath();
      ctx.moveTo(rx + r, ry);
      ctx.lineTo(rx + boxW - r, ry);
      ctx.quadraticCurveTo(rx + boxW, ry, rx + boxW, ry + r);
      ctx.lineTo(rx + boxW, ry + boxH - r);
      ctx.quadraticCurveTo(rx + boxW, ry + boxH, rx + boxW - r, ry + boxH);
      ctx.lineTo(rx + r, ry + boxH);
      ctx.quadraticCurveTo(rx, ry + boxH, rx, ry + boxH - r);
      ctx.lineTo(rx, ry + r);
      ctx.quadraticCurveTo(rx, ry, rx + r, ry);
      ctx.closePath();

      ctx.fillStyle = isSelected ? 'rgba(15, 23, 42, 0.96)' : 'rgba(7, 11, 20, 0.82)';
      ctx.fill();
      ctx.strokeStyle = isSelected
        ? style.color
        : isHovered
          ? style.badgeBorder
          : 'rgba(51, 65, 85, 0.55)';
      ctx.lineWidth = 0.9 / Math.sqrt(globalScale);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isSelected || isHovered ? '#F8FAFC' : '#E2E8F0';
      ctx.fillText(node.label, node.x, ry + boxH / 2 + 0.3);

      ctx.restore();
    },
    [getNodeRadius, highlightState, hoveredNodeId, selectedNodeId]
  );

  const paintNodePointerArea = useCallback(
    (rawNode: object, color: string, ctx: CanvasRenderingContext2D) => {
      const node = rawNode as SimNode;
      if (typeof node.x !== 'number' || typeof node.y !== 'number') return;
      const radius = getNodeRadius(node) + 6;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      ctx.fill();
    },
    [getNodeRadius]
  );

  const paintLinkLabel = useCallback(
    (rawLink: object, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const link = rawLink as SimLink;
      const isSelected = link.id === selectedEdgeKey;
      const isHovered = link.id === hoveredEdgeKey;
      const shouldShow =
        showAllEdgeLabels ||
        isSelected ||
        isHovered ||
        (highlightState.hasFocus && highlightState.activeEdges.has(link.id));

      if (!shouldShow) return;

      const src = link.source as SimNode;
      const tgt = link.target as SimNode;
      if (
        typeof src?.x !== 'number' ||
        typeof src?.y !== 'number' ||
        typeof tgt?.x !== 'number' ||
        typeof tgt?.y !== 'number'
      ) {
        return;
      }

      const relStyle = getRelationStyle(link.relation);
      // Approximate midpoint along curved quadratic link
      const dx = tgt.x - src.x;
      const dy = tgt.y - src.y;
      const mx = (src.x + tgt.x) / 2 - dy * link.curvature * 0.5;
      const my = (src.y + tgt.y) / 2 + dx * link.curvature * 0.5;

      const label = relStyle.shortLabel;
      const fontSize = Math.max(7.5, Math.min(10, 9.5 / Math.pow(globalScale, 0.35)));

      ctx.save();
      ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
      const tw = ctx.measureText(label).width;
      const padX = 4.5;
      const padY = 2;
      const bw = tw + padX * 2;
      const bh = fontSize + padY * 2;

      ctx.fillStyle = 'rgba(9, 14, 26, 0.92)';
      ctx.strokeStyle = isSelected || isHovered ? relStyle.color : `${relStyle.color}88`;
      ctx.lineWidth = (isSelected || isHovered ? 1.2 : 0.8) / Math.sqrt(globalScale);

      ctx.beginPath();
      ctx.roundRect(mx - bw / 2, my - bh / 2, bw, bh, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = relStyle.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mx, my + 0.3);
      ctx.restore();
    },
    [highlightState, hoveredEdgeKey, selectedEdgeKey, showAllEdgeLabels]
  );

  const handleZoomIn = () => {
    const fg = fgRef.current;
    if (!fg) return;
    shouldAutoFitRef.current = false;
    pendingFocusRef.current = null;
    const currentZoom = fg.zoom();
    fg.zoom(currentZoom * 1.35, 300);
  };

  const handleZoomOut = () => {
    const fg = fgRef.current;
    if (!fg) return;
    shouldAutoFitRef.current = false;
    pendingFocusRef.current = null;
    const currentZoom = fg.zoom();
    fg.zoom(Math.max(0.35, currentZoom / 1.35), 300);
  };

  const handleFitView = () => {
    shouldAutoFitRef.current = false;
    pendingFocusRef.current = null;
    fgRef.current?.zoomToFit(450, 85);
  };

  const handleResetFocus = () => {
    shouldAutoFitRef.current = false;
    pendingFocusRef.current = null;
    onSelectNode(null);
    onSelectEdge(null);
    fgRef.current?.zoomToFit(450, 85);
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full cursor-grab overflow-hidden bg-tactical-grid"
    >
      <ForceGraph2D
        ref={fgRef}
        width={dimensions.width}
        height={dimensions.height}
        graphData={graphData}
        backgroundColor="rgba(0,0,0,0)"
        nodeId="id"
        cooldownTicks={95}
        d3AlphaDecay={0.032}
        d3VelocityDecay={0.35}
        enableNodeDrag
        onNodeDrag={() => {
          shouldAutoFitRef.current = false;
          pendingFocusRef.current = null;
        }}
        onEngineStop={() => {
          if (pendingFocusRef.current) {
            applyFocusTarget(pendingFocusRef.current);
            return;
          }
          if (shouldAutoFitRef.current && fgRef.current) {
            shouldAutoFitRef.current = false;
            fgRef.current.zoomToFit(450, 105);
          }
        }}
        nodeCanvasObject={paintNode}
        nodePointerAreaPaint={paintNodePointerArea}
        linkCurvature={(rawLink) => (rawLink as SimLink).curvature}
        linkWidth={(rawLink) => {
          const link = rawLink as SimLink;
          const isFocus = link.id === selectedEdgeKey || link.id === hoveredEdgeKey;
          const base = 1.2 + Math.min(link.weight, 8) * 0.55;
          return isFocus ? base + 1.4 : base;
        }}
        linkColor={(rawLink) => {
          const link = rawLink as SimLink;
          const style = getRelationStyle(link.relation);
          const isFocus = link.id === selectedEdgeKey || link.id === hoveredEdgeKey;
          const isActive = !highlightState.hasFocus || highlightState.activeEdges.has(link.id);
          if (isFocus) return style.color;
          if (!isActive) return 'rgba(71, 85, 105, 0.16)';
          return `${style.color}AA`;
        }}
        linkDirectionalArrowLength={(rawLink) => {
          const link = rawLink as SimLink;
          const isActive = !highlightState.hasFocus || highlightState.activeEdges.has(link.id);
          return isActive ? 5.5 : 3;
        }}
        linkDirectionalArrowRelPos={0.92}
        linkDirectionalArrowColor={(rawLink) => {
          const link = rawLink as SimLink;
          const style = getRelationStyle(link.relation);
          const isActive = !highlightState.hasFocus || highlightState.activeEdges.has(link.id);
          return isActive ? style.color : 'rgba(71, 85, 105, 0.2)';
        }}
        linkDirectionalParticles={(rawLink) => {
          if (!showParticles) return 0;
          const link = rawLink as SimLink;
          const isActive = !highlightState.hasFocus || highlightState.activeEdges.has(link.id);
          if (!isActive) return 0;
          return Math.min(4, Math.max(1, Math.ceil(link.weight / 2)));
        }}
        linkDirectionalParticleWidth={(rawLink) => {
          const link = rawLink as SimLink;
          return link.id === selectedEdgeKey || link.id === hoveredEdgeKey ? 3.4 : 2.3;
        }}
        linkDirectionalParticleSpeed={(rawLink) => {
          const link = rawLink as SimLink;
          return 0.0032 + Math.min(link.weight, 6) * 0.0005;
        }}
        linkDirectionalParticleColor={(rawLink) => {
          const link = rawLink as SimLink;
          return getRelationStyle(link.relation).color;
        }}
        linkCanvasObjectMode={() => 'after'}
        linkCanvasObject={paintLinkLabel}
        onNodeHover={(rawNode) => {
          const node = rawNode as SimNode | null;
          const id = node ? node.id : null;
          hoveredNodeRef.current = id;
          setHoveredNodeId(id);
          syncCursor();
        }}
        onLinkHover={(rawLink) => {
          const link = rawLink as SimLink | null;
          const id = link ? link.id : null;
          hoveredEdgeRef.current = id;
          setHoveredEdgeKey(id);
          syncCursor();
        }}
        onNodeClick={(rawNode) => {
          const node = rawNode as SimNode;
          shouldAutoFitRef.current = false;
          pendingFocusRef.current = null;
          onSelectEdge(null);
          onSelectNode(node.id);
          if (typeof node.x === 'number' && typeof node.y === 'number') {
            fgRef.current?.centerAt(node.x, node.y, 450);
          }
        }}
        onLinkClick={(rawLink) => {
          const link = rawLink as SimLink;
          shouldAutoFitRef.current = false;
          pendingFocusRef.current = null;
          onSelectNode(null);
          onSelectEdge(link.id);
        }}
        onBackgroundClick={() => {
          onSelectNode(null);
          onSelectEdge(null);
        }}
      />

      {/* Empty Filter State */}
      {nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1120]/90 px-6 py-5 text-center shadow-2xl backdrop-blur-md">
            <p className="font-display text-base font-semibold text-slate-100">
              No causal entities match your active filters
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Lower the minimum signal weight or reset entity/relation filters to restore the graph.
            </p>
          </div>
        </div>
      )}

      {/* Bottom-Left Floating Canvas Controls */}
      <div className="pointer-events-auto absolute bottom-4 left-4 z-20 flex items-center gap-1.5 rounded-xl border border-slate-800/90 bg-[#0B1120]/85 p-1.5 shadow-xl backdrop-blur-md">
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom in"
          aria-label="Zoom in"
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-cyan-300"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom out"
          aria-label="Zoom out"
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-cyan-300"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleFitView}
          title="Fit graph to viewport"
          aria-label="Fit graph to viewport"
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-cyan-300"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        <span className="mx-0.5 h-4 w-px bg-slate-700/80" />

        <button
          type="button"
          onClick={() => setShowParticles((v) => !v)}
          title={showParticles ? 'Pause causal flow particles' : 'Show causal flow particles'}
          aria-label="Toggle causal flow particles"
          className={`rounded-lg p-1.5 transition ${
            showParticles
              ? 'bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setShowAllEdgeLabels((v) => !v)}
          title={showAllEdgeLabels ? 'Show relation labels on focus only' : 'Show all relation labels'}
          aria-label="Toggle all relation labels"
          className={`rounded-lg p-1.5 transition ${
            showAllEdgeLabels
              ? 'bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          {showAllEdgeLabels ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        </button>

        {(selectedNodeId || selectedEdgeKey) && (
          <>
            <span className="mx-0.5 h-4 w-px bg-slate-700/80" />
            <button
              type="button"
              onClick={handleResetFocus}
              title="Clear selection & recenter"
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 hover:text-cyan-200"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Recenter</span>
            </button>
          </>
        )}
      </div>

      {/* Subtle Bottom-Right Interaction Hint (hidden in compact drawer) */}
      {!compact && (
        <div className="pointer-events-none absolute bottom-4 right-4 z-10 hidden rounded-lg border border-slate-800/70 bg-[#0B1120]/70 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-sm xl:block">
          Click any <span className="text-slate-200">entity</span> or{' '}
          <span className="text-cyan-300">causal arrow</span> to inspect news evidence · Drag to rearrange
        </div>
      )}
    </div>
  );
}
