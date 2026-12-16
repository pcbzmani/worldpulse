import { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ExternalLink,
  Flame,
  GitBranch,
  Layers,
  Newspaper,
  X,
} from 'lucide-react';
import {
  getCategoryStyle,
  getEdgeKey,
  getRelationStyle,
  isSafeHttpUrl,
  type GraphEdgeData,
  type GraphNodeData,
} from '../types/graph';

interface InspectorPanelProps {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  selectedNodeId: string | null;
  selectedEdgeKey: string | null;
  onSelectNode: (nodeId: string) => void;
  onSelectEdge: (edgeKey: string) => void;
  onClearSelection: () => void;
  onCloseMobile: () => void;
}

export function InspectorPanel({
  nodes,
  edges,
  selectedNodeId,
  selectedEdgeKey,
  onSelectNode,
  onSelectEdge,
  onClearSelection,
  onCloseMobile,
}: InspectorPanelProps) {
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;
  const selectedEdge = useMemo(
    () => (selectedEdgeKey ? edges.find((e) => getEdgeKey(e) === selectedEdgeKey) ?? null : null),
    [edges, selectedEdgeKey]
  );

  // Incoming & outgoing causal links for selected node
  const nodeConnections = useMemo(() => {
    if (!selectedNode) return { causes: [] as GraphEdgeData[], effects: [] as GraphEdgeData[] };
    const causes = edges
      .filter((e) => e.target === selectedNode.id)
      .sort((a, b) => b.weight - a.weight);
    const effects = edges
      .filter((e) => e.source === selectedNode.id)
      .sort((a, b) => b.weight - a.weight);
    return { causes, effects };
  }, [edges, selectedNode]);

  // Flatten most recent causal briefings across the graph for the default Pulse feed
  const recentBriefings = useMemo(() => {
    const items: Array<{
      edgeKey: string;
      edge: GraphEdgeData;
      sourceLabel: string;
      targetLabel: string;
      date: string;
      headline: string;
      summary: string;
      url: string;
    }> = [];

    for (const edge of edges) {
      const sourceLabel = nodeMap.get(edge.source)?.label ?? edge.source;
      const targetLabel = nodeMap.get(edge.target)?.label ?? edge.target;
      const edgeKey = getEdgeKey(edge);
      for (const h of edge.history) {
        items.push({
          edgeKey,
          edge,
          sourceLabel,
          targetLabel,
          date: h.date,
          headline: h.headline,
          summary: h.summary,
          url: h.url,
        });
      }
    }

    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  }, [edges, nodeMap]);

  const topEntities = useMemo(() => {
    return [...nodes].sort((a, b) => b.mentions - a.mentions).slice(0, 6);
  }, [nodes]);

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800/90 bg-[#0A0F1E]/95 backdrop-blur-xl">
      {/* Drawer Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
        {selectedNode || selectedEdge ? (
          <button
            type="button"
            onClick={onClearSelection}
            className="flex items-center gap-1.5 text-xs font-medium text-cyan-300 transition hover:text-cyan-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Daily Pulse</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-cyan-400" />
            <span className="font-display text-sm font-semibold tracking-tight text-slate-100">
              Daily Causal Pulse
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 lg:hidden"
          aria-label="Close inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {/* MODE 1: EDGE INSPECTOR */}
        {selectedEdge && (() => {
          const srcNode = nodeMap.get(selectedEdge.source);
          const tgtNode = nodeMap.get(selectedEdge.target);
          const relStyle = getRelationStyle(selectedEdge.relation);
          const srcStyle = getCategoryStyle(srcNode?.category ?? 'Macro');
          const tgtStyle = getCategoryStyle(tgtNode?.category ?? 'Macro');

          return (
            <div className="space-y-5">
              {/* Causal Equation Card */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span
                    className="rounded-md border px-2 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider"
                    style={{
                      backgroundColor: `${relStyle.color}20`,
                      borderColor: `${relStyle.color}66`,
                      color: relStyle.color,
                    }}
                  >
                    {selectedEdge.relation}
                  </span>
                  <span className="font-mono-tech text-[11px] text-slate-400">
                    Weight <strong className="text-slate-100">{selectedEdge.weight}</strong>
                  </span>
                </div>

                {/* Source -> Target visual */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onSelectNode(selectedEdge.source)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-left transition hover:border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: srcStyle.color }}
                      />
                      <span className="text-sm font-semibold text-slate-100">
                        {srcNode?.label ?? selectedEdge.source}
                      </span>
                    </div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-400">
                      Cause
                    </span>
                  </button>

                  <div className="flex items-center justify-center gap-2 py-0.5">
                    <span
                      className="h-px flex-1"
                      style={{ backgroundColor: `${relStyle.color}55` }}
                    />
                    <span className="text-[11px] font-medium" style={{ color: relStyle.color }}>
                      {relStyle.label}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" style={{ color: relStyle.color }} />
                    <span
                      className="h-px flex-1"
                      style={{ backgroundColor: `${relStyle.color}55` }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectNode(selectedEdge.target)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-left transition hover:border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: tgtStyle.color }}
                      />
                      <span className="text-sm font-semibold text-slate-100">
                        {tgtNode?.label ?? selectedEdge.target}
                      </span>
                    </div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-400">
                      Effect
                    </span>
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
                  <span>{relStyle.description}</span>
                  <span className="flex items-center gap-1 font-mono-tech">
                    <Calendar className="h-3 w-3 text-slate-500" />
                    {selectedEdge.last_seen}
                  </span>
                </div>
              </div>

              {/* Chronological Evidence Timeline */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    <Newspaper className="h-3.5 w-3.5 text-cyan-400" />
                    Causal Evidence Timeline
                  </h3>
                  <span className="font-mono-tech text-[11px] text-slate-500">
                    {selectedEdge.history.length} reports
                  </span>
                </div>

                <div className="relative space-y-3 pl-4 before:absolute before:bottom-2 before:left-1.5 before:top-2 before:w-px before:bg-slate-800">
                  {selectedEdge.history.map((item, idx) => (
                    <article
                      key={`${item.date}-${idx}`}
                      className="relative rounded-xl border border-slate-800/90 bg-slate-900/50 p-3.5 transition hover:border-slate-700/90"
                    >
                      <span
                        className="absolute -left-[13px] top-4 h-2 w-2 rounded-full ring-4 ring-[#0A0F1E]"
                        style={{ backgroundColor: relStyle.color }}
                      />
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-[11px] font-medium text-cyan-300">
                          {item.date}
                        </span>
                        {isSafeHttpUrl(item.url) && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open source article: ${item.headline}`}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition hover:text-cyan-300"
                          >
                            <span>Source</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold leading-snug text-slate-100">
                        {item.headline}
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {item.summary}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* MODE 2: NODE INSPECTOR */}
        {!selectedEdge && selectedNode && (() => {
          const style = getCategoryStyle(selectedNode.category);
          return (
            <div className="space-y-5">
              {/* Entity Summary Header */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: style.badgeBg,
                        borderColor: style.badgeBorder,
                        color: style.text,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: style.color }}
                      />
                      {selectedNode.category}
                    </span>
                    <h2 className="font-display mt-2 text-lg font-bold tracking-tight text-slate-50">
                      {selectedNode.label}
                    </h2>
                    <div className="mt-0.5 font-mono-tech text-[11px] text-slate-500">
                      id: {selectedNode.id}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3 text-center">
                  <div className="rounded-lg bg-slate-950/60 p-2">
                    <div className="font-mono-tech text-base font-bold text-slate-100">
                      {selectedNode.mentions}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Mentions
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 p-2">
                    <div className="font-mono-tech text-base font-bold text-cyan-300">
                      {nodeConnections.causes.length}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Drivers
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 p-2">
                    <div className="font-mono-tech text-base font-bold text-violet-300">
                      {nodeConnections.effects.length}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Effects
                    </div>
                  </div>
                </div>
              </div>

              {/* Outgoing Causal Effects */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <GitBranch className="h-3.5 w-3.5 text-cyan-400" />
                  Impacts (Downstream Effects)
                </h3>
                {nodeConnections.effects.length > 0 ? (
                  <div className="space-y-2">
                    {nodeConnections.effects.map((edge) => {
                      const targetNode = nodeMap.get(edge.target);
                      const relStyle = getRelationStyle(edge.relation);
                      const edgeKey = getEdgeKey(edge);
                      return (
                        <button
                          key={edgeKey}
                          type="button"
                          onClick={() => onSelectEdge(edgeKey)}
                          className="group w-full rounded-xl border border-slate-800/90 bg-slate-900/50 p-3 text-left transition hover:border-cyan-500/40 hover:bg-slate-900"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="font-mono-tech text-[10px] font-semibold uppercase"
                              style={{ color: relStyle.color }}
                            >
                              {relStyle.shortLabel} →
                            </span>
                            <span className="font-mono-tech text-[10px] text-slate-400">
                              w:{edge.weight} · {edge.last_seen}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between">
                            <span className="text-sm font-semibold text-slate-100 group-hover:text-cyan-200">
                              {targetNode?.label ?? edge.target}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-cyan-300" />
                          </div>
                          {edge.history[0] && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                              {edge.history[0].headline}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-800 px-3 py-2.5 text-xs text-slate-500">
                    No downstream effects recorded in the current view.
                  </p>
                )}
              </div>

              {/* Incoming Causal Drivers */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <Layers className="h-3.5 w-3.5 text-violet-400" />
                  Driven By (Upstream Causes)
                </h3>
                {nodeConnections.causes.length > 0 ? (
                  <div className="space-y-2">
                    {nodeConnections.causes.map((edge) => {
                      const sourceNode = nodeMap.get(edge.source);
                      const relStyle = getRelationStyle(edge.relation);
                      const edgeKey = getEdgeKey(edge);
                      return (
                        <button
                          key={edgeKey}
                          type="button"
                          onClick={() => onSelectEdge(edgeKey)}
                          className="group w-full rounded-xl border border-slate-800/90 bg-slate-900/50 p-3 text-left transition hover:border-violet-500/40 hover:bg-slate-900"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-100 group-hover:text-violet-200">
                              {sourceNode?.label ?? edge.source}
                            </span>
                            <span className="font-mono-tech text-[10px] text-slate-400">
                              w:{edge.weight}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span
                              className="font-mono-tech text-[10px] font-semibold uppercase"
                              style={{ color: relStyle.color }}
                            >
                              {relStyle.shortLabel}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              this entity · {edge.last_seen}
                            </span>
                          </div>
                          {edge.history[0] && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                              {edge.history[0].headline}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-800 px-3 py-2.5 text-xs text-slate-500">
                    No upstream drivers recorded in the current view.
                  </p>
                )}
              </div>
            </div>
          );
        })()}

        {/* MODE 3: DEFAULT OVERVIEW ("DAILY CAUSAL PULSE") */}
        {!selectedEdge && !selectedNode && (
          <div className="space-y-6">
            {/* Key Entities */}
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Most Active Macro Hubs
                </h2>
                <span className="font-mono-tech text-[10px] text-slate-500">by mentions</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {topEntities.map((node) => {
                  const style = getCategoryStyle(node.category);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onSelectNode(node.id)}
                      className="group flex flex-col justify-between rounded-xl border border-slate-800/90 bg-slate-900/55 p-2.5 text-left transition hover:border-slate-700 hover:bg-slate-900"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: style.color }}
                        />
                        <span className="font-mono-tech text-[10px] text-slate-400">
                          {node.mentions}×
                        </span>
                      </div>
                      <div className="mt-1.5 truncate text-xs font-semibold text-slate-100 group-hover:text-cyan-200">
                        {node.label}
                      </div>
                      <div className="text-[10px]" style={{ color: style.text }}>
                        {node.category}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Latest Causal Dispatches */}
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Latest Causal Signals
                </h2>
                <span className="font-mono-tech text-[10px] text-slate-500">
                  click to inspect
                </span>
              </div>
              <div className="space-y-2.5">
                {recentBriefings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-800 px-3.5 py-4 text-center text-xs text-slate-400">
                    No causal signals match the current filter combination. Reset or widen filters to explore more links.
                  </p>
                ) : (
                  recentBriefings.map((item, idx) => {
                    const relStyle = getRelationStyle(item.edge.relation);
                    return (
                      <button
                        key={`${item.edgeKey}-${item.date}-${idx}`}
                        type="button"
                        onClick={() => onSelectEdge(item.edgeKey)}
                        className="group block w-full rounded-xl border border-slate-800/90 bg-slate-900/50 p-3 text-left transition hover:border-cyan-500/40 hover:bg-slate-900"
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-wider"
                            style={{
                              backgroundColor: `${relStyle.color}1E`,
                              color: relStyle.color,
                            }}
                          >
                            {item.sourceLabel} → {item.targetLabel}
                          </span>
                          <span className="font-mono-tech text-[10px] text-slate-500">
                            {item.date}
                          </span>
                        </div>
                        <h3 className="text-xs font-semibold leading-snug text-slate-100 group-hover:text-cyan-200">
                          {item.headline}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                          {item.summary}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Subtle Portfolio Attribution Footer */}
      <footer className="shrink-0 border-t border-slate-800/80 px-4 py-2.5 text-center text-[11px] text-slate-500">
        Built by{' '}
        <a
          href="https://manikandanmuthiah.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-slate-400 underline decoration-slate-700 underline-offset-4 transition hover:text-cyan-300 hover:decoration-cyan-400/60"
        >
          Manikandan Muthiah
        </a>
      </footer>
    </aside>
  );
}
