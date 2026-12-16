import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  GitBranch,
  Maximize2,
  Network,
  Newspaper,
  X,
} from 'lucide-react';
import { CausalGraphCanvas } from './CausalGraphCanvas';
import {
  formatShortDate,
  getCategoryStyle,
  getRelationStyle,
  isSafeHttpUrl,
  type GraphEdgeData,
  type GraphNodeData,
  type NewsStoryItem,
} from '../types/graph';

interface NewsGraphDrawerProps {
  story: NewsStoryItem;
  allNodes: GraphNodeData[];
  allEdges: GraphEdgeData[];
  allStories: NewsStoryItem[];
  onSelectStory: (story: NewsStoryItem) => void;
  onOpenFullGraph: (edgeKey: string) => void;
  onClose: () => void;
}

export function NewsGraphDrawer({
  story,
  allNodes,
  allEdges,
  allStories,
  onSelectStory,
  onOpenFullGraph,
  onClose,
}: NewsGraphDrawerProps) {
  const [graphScope, setGraphScope] = useState<'focused' | 'full'>('focused');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeKey, setSelectedEdgeKey] = useState<string | null>(story.edgeKey);

  // Sync active edge when the user clicks a different news story
  const effectiveEdgeKey = selectedNodeId ? null : selectedEdgeKey ?? story.edgeKey;

  // Build focused 1-hop neighborhood around all cause & effect nodes of the selected story
  const subgraph = useMemo(() => {
    if (graphScope === 'full') {
      return { nodes: allNodes, edges: allEdges };
    }

    const coreIds = new Set<string>();
    for (const link of story.causalLinks) {
      coreIds.add(link.sourceId);
      coreIds.add(link.targetId);
    }
    const relevantEdges = allEdges.filter(
      (e) => coreIds.has(e.source) || coreIds.has(e.target)
    );
    const relevantNodeIds = new Set<string>(coreIds);
    for (const e of relevantEdges) {
      relevantNodeIds.add(e.source);
      relevantNodeIds.add(e.target);
    }

    return {
      nodes: allNodes.filter((n) => relevantNodeIds.has(n.id)),
      edges: relevantEdges,
    };
  }, [allEdges, allNodes, graphScope, story.causalLinks]);

  // Related stories on the active edge (or connected to a clicked node in the graph)
  const relatedStories = useMemo(() => {
    if (selectedNodeId) {
      return allStories
        .filter((s) =>
          s.causalLinks.some((l) => l.sourceId === selectedNodeId || l.targetId === selectedNodeId)
        )
        .slice(0, 6);
    }
    const edgeKey = effectiveEdgeKey ?? story.edgeKey;
    return allStories.filter((s) => s.causalLinks.some((l) => l.edgeKey === edgeKey));
  }, [allStories, effectiveEdgeKey, selectedNodeId, story.edgeKey]);

  const activeStoryLink =
    story.causalLinks.find((l) => l.edgeKey === effectiveEdgeKey) ?? story.causalLinks[0];
  const hasSafeUrl = isSafeHttpUrl(story.url);

  const selectedNodeLabel = useMemo(() => {
    if (!selectedNodeId) return null;
    return allNodes.find((n) => n.id === selectedNodeId)?.label ?? selectedNodeId;
  }, [allNodes, selectedNodeId]);

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800/90 bg-[#090F1E] shadow-2xl">
      {/* Top Drawer Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0B1224] px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Network className="h-4 w-4 shrink-0 text-cyan-400" />
          <span className="font-display truncate text-sm font-semibold text-slate-100">
            Causal Impact Graph
          </span>
          <span className="hidden rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono-tech text-[10px] text-cyan-300 sm:inline-block">
            {subgraph.nodes.length} entities · {subgraph.edges.length} links
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Scope Toggle: Focused Chain vs Full World Graph */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5">
            <button
              type="button"
              onClick={() => setGraphScope('focused')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                graphScope === 'focused'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Story Chain
            </button>
            <button
              type="button"
              onClick={() => setGraphScope('full')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                graphScope === 'full'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({allNodes.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenFullGraph(effectiveEdgeKey ?? story.edgeKey)}
            title="Expand to full-screen graph"
            aria-label="Expand to full-screen graph"
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-cyan-300"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close causal graph"
            aria-label="Close causal graph"
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Selected News Story Context Header */}
      <div className="shrink-0 border-b border-slate-800/80 bg-[#0A1020] px-4 py-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
              {story.publisher}
            </span>
            <span className="flex items-center gap-1 font-mono-tech text-[11px] text-slate-400">
              <Calendar className="h-3 w-3 text-slate-500" />
              {formatShortDate(story.date)}
            </span>
          </div>
          {hasSafeUrl && (
            <a
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300 transition hover:bg-cyan-500/20"
            >
              <span>Read Source</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <h2 className="font-display text-sm font-bold leading-snug text-slate-50">
          {story.headline}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          {activeStoryLink?.summary ?? story.summary}
        </p>

        {/* Causal Equation Strip(s) */}
        <div className="mt-2.5 flex flex-col gap-1.5">
          {story.causalLinks.map((link) => {
            const srcStyle = getCategoryStyle(link.sourceCategory);
            const tgtStyle = getCategoryStyle(link.targetCategory);
            const relStyle = getRelationStyle(link.relation);
            const isActiveLink = link.edgeKey === effectiveEdgeKey;
            const isMulti = story.causalLinks.length > 1;

            const content = (
              <>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium"
                  style={{
                    backgroundColor: srcStyle.badgeBg,
                    borderColor: srcStyle.badgeBorder,
                    color: srcStyle.text,
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: srcStyle.color }}
                  />
                  {link.sourceLabel}
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold"
                  style={{ backgroundColor: `${relStyle.color}20`, color: relStyle.color }}
                >
                  {relStyle.label}
                  <ArrowRight className="h-3 w-3" />
                </span>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium"
                  style={{
                    backgroundColor: tgtStyle.badgeBg,
                    borderColor: tgtStyle.badgeBorder,
                    color: tgtStyle.text,
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: tgtStyle.color }}
                  />
                  {link.targetLabel}
                </span>
              </>
            );

            return isMulti ? (
              <button
                key={link.edgeKey}
                type="button"
                aria-pressed={isActiveLink}
                onClick={() => {
                  setSelectedNodeId(null);
                  setSelectedEdgeKey(link.edgeKey);
                }}
                className={`flex flex-wrap items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left text-[11px] transition ${
                  isActiveLink
                    ? 'border-cyan-500/40 bg-cyan-500/10'
                    : 'border-transparent hover:border-slate-800 hover:bg-slate-900/60'
                }`}
              >
                {content}
              </button>
            ) : (
              <div key={link.edgeKey} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {content}
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Secondary Force Graph Viewport */}
      <div className="relative min-h-[280px] flex-1">
        <CausalGraphCanvas
          nodes={subgraph.nodes}
          edges={subgraph.edges}
          selectedNodeId={selectedNodeId}
          selectedEdgeKey={effectiveEdgeKey}
          searchQuery=""
          focusTrigger={null}
          compact
          onSelectNode={(id) => {
            setSelectedNodeId(id);
            if (!id) setSelectedEdgeKey(story.edgeKey);
          }}
          onSelectEdge={(key) => {
            setSelectedNodeId(null);
            setSelectedEdgeKey(key ?? story.edgeKey);
            if (key) {
              const match = allStories.find((s) =>
                s.causalLinks.some((l) => l.edgeKey === key)
              );
              if (match && match.id !== story.id) {
                onSelectStory(match);
              }
            }
          }}
        />
      </div>

      {/* Bottom Corroborating & Connected News Strip */}
      <div className="max-h-52 shrink-0 overflow-y-auto border-t border-slate-800/90 bg-[#0A1020] px-4 py-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            {selectedNodeLabel ? (
              <>
                <GitBranch className="h-3.5 w-3.5 text-violet-400" />
                <span>Connected to {selectedNodeLabel}</span>
              </>
            ) : (
              <>
                <Newspaper className="h-3.5 w-3.5 text-cyan-400" />
                <span>Historical Evidence on This Link</span>
              </>
            )}
          </h3>
          <span className="font-mono-tech text-[10px] text-slate-500">
            {relatedStories.length} {relatedStories.length === 1 ? 'story' : 'stories'}
          </span>
        </div>

        <div className="space-y-1.5">
          {relatedStories.map((item) => {
            const active = item.id === story.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedNodeId(null);
                  setSelectedEdgeKey(item.edgeKey);
                  onSelectStory(item);
                }}
                className={`flex w-full items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-100'
                    : 'border-slate-800/80 bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium">{item.headline}</div>
                  <div className="mt-0.5 flex items-center gap-2 font-mono-tech text-[10px] text-slate-500">
                    <span>{item.publisher}</span>
                    <span>·</span>
                    <span>{item.date}</span>
                    {selectedNodeLabel && (
                      <>
                        <span>·</span>
                        <span className="text-cyan-400/90">
                          {item.sourceLabel} → {item.targetLabel}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
