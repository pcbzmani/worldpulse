import { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { CausalGraphCanvas } from './components/CausalGraphCanvas';
import { FilterBar } from './components/FilterBar';
import { HeaderBar, type AppViewMode } from './components/HeaderBar';
import { InspectorPanel } from './components/InspectorPanel';
import { NewsFeedView } from './components/NewsFeedView';
import { NewsGraphDrawer } from './components/NewsGraphDrawer';
import { useGraphData } from './hooks/useGraphData';
import {
  extractPublisher,
  getEdgeKey,
  type NewsStoryItem,
} from './types/graph';

export default function App() {
  const { data, loading, error, reload } = useGraphData();

  // News-first primary experience; graph opens as secondary drawer on story click or via Full Graph tab
  const [viewMode, setViewMode] = useState<AppViewMode>('news');
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategories, setActiveCategories] = useState<Set<string>>(() => new Set());
  const [activeRelations, setActiveRelations] = useState<Set<string>>(() => new Set());
  const [minWeight, setMinWeight] = useState(1);

  // Full Graph mode state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeKey, setSelectedEdgeKey] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [focusTrigger, setFocusTrigger] = useState<{
    nodeId?: string;
    edgeKey?: string;
    seq: number;
  } | null>(null);

  // Flatten all causal news dispatches sorted chronologically (newest first, then highest weight)
  const allStories = useMemo<NewsStoryItem[]>(() => {
    if (!data) return [];
    const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
    const list: NewsStoryItem[] = [];

    for (const edge of data.edges) {
      const src = nodeMap.get(edge.source);
      const tgt = nodeMap.get(edge.target);
      const edgeKey = getEdgeKey(edge);

      edge.history.forEach((h, idx) => {
        list.push({
          id: `${edgeKey}::${h.date}::${idx}`,
          edgeKey,
          sourceId: edge.source,
          sourceLabel: src?.label ?? edge.source,
          sourceCategory: src?.category ?? 'Macro',
          targetId: edge.target,
          targetLabel: tgt?.label ?? edge.target,
          targetCategory: tgt?.category ?? 'Macro',
          relation: edge.relation,
          weight: edge.weight,
          date: h.date,
          headline: h.headline,
          url: h.url,
          summary: h.summary,
          publisher: extractPublisher(h.url),
          historyCount: edge.history.length,
        });
      });
    }

    return list.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.weight - a.weight;
    });
  }, [data]);

  const { categories, relations, maxWeight } = useMemo(() => {
    if (!data) {
      return { categories: [] as string[], relations: [] as string[], maxWeight: 1 };
    }
    const catSet = new Set<string>();
    for (const n of data.nodes) catSet.add(n.category);

    const relSet = new Set<string>();
    let highestWeight = 1;
    for (const e of data.edges) {
      relSet.add(e.relation);
      if (e.weight > highestWeight) highestWeight = e.weight;
    }

    return {
      categories: Array.from(catSet).sort(),
      relations: Array.from(relSet).sort(),
      maxWeight: highestWeight,
    };
  }, [data]);

  // Filter stories for the primary News Feed
  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStories.filter((story) => {
      if (
        activeCategories.size > 0 &&
        !activeCategories.has(story.sourceCategory) &&
        !activeCategories.has(story.targetCategory)
      ) {
        return false;
      }
      if (activeRelations.size > 0 && !activeRelations.has(story.relation)) {
        return false;
      }
      if (story.weight < minWeight) return false;
      if (q) {
        const haystack =
          `${story.headline} ${story.summary} ${story.sourceLabel} ${story.targetLabel} ${story.publisher} ${story.sourceCategory} ${story.targetCategory} ${story.relation}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allStories, activeCategories, activeRelations, minWeight, searchQuery]);

  // Filter graph dataset for Full Graph view
  const filteredGraph = useMemo(() => {
    if (!data) return { nodes: [], edges: [] };

    const matchingCategoryNodeIds = new Set(
      data.nodes
        .filter((n) => activeCategories.size === 0 || activeCategories.has(n.category))
        .map((n) => n.id)
    );

    const filteredEdges = data.edges.filter((e) => {
      if (
        activeCategories.size > 0 &&
        !matchingCategoryNodeIds.has(e.source) &&
        !matchingCategoryNodeIds.has(e.target)
      ) {
        return false;
      }
      if (activeRelations.size > 0 && !activeRelations.has(e.relation)) return false;
      if (e.weight < minWeight) return false;
      return true;
    });

    const connectedIds = new Set<string>();
    for (const e of filteredEdges) {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    }

    const edgeFiltersActive = activeRelations.size > 0 || minWeight > 1;
    const filteredNodes = data.nodes.filter((n) => {
      if (edgeFiltersActive) return connectedIds.has(n.id);
      if (activeCategories.size > 0) {
        return matchingCategoryNodeIds.has(n.id) || connectedIds.has(n.id);
      }
      return true;
    });

    return { nodes: filteredNodes, edges: filteredEdges };
  }, [data, activeCategories, activeRelations, minWeight]);

  const selectedStory = useMemo(
    () => allStories.find((s) => s.id === selectedStoryId) ?? null,
    [allStories, selectedStoryId]
  );

  const handleToggleCategory = useCallback((category: string) => {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }, []);

  const handleToggleRelation = useCallback((relation: string) => {
    setActiveRelations((prev) => {
      const next = new Set(prev);
      if (next.has(relation)) next.delete(relation);
      else next.add(relation);
      return next;
    });
  }, []);

  const handleResetFilters = useCallback(() => {
    setActiveCategories(new Set());
    setActiveRelations(new Set());
    setMinWeight(1);
    setSearchQuery('');
  }, []);

  const handleSelectStory = useCallback((story: NewsStoryItem) => {
    setSelectedStoryId(story.id);
  }, []);

  const handleOpenFullGraphForEdge = useCallback((edgeKey: string) => {
    setViewMode('graph');
    setSelectedNodeId(null);
    setSelectedEdgeKey(edgeKey);
    setInspectorOpen(true);
    setFocusTrigger((prev) => ({ edgeKey, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleSelectNodeWithFocus = useCallback((nodeId: string) => {
    setSelectedEdgeKey(null);
    setSelectedNodeId(nodeId);
    setInspectorOpen(true);
    setFocusTrigger((prev) => ({ nodeId, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleSelectEdgeWithFocus = useCallback((edgeKey: string) => {
    setSelectedNodeId(null);
    setSelectedEdgeKey(edgeKey);
    setInspectorOpen(true);
    setFocusTrigger((prev) => ({ edgeKey, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const hasActiveFilters =
    activeCategories.size > 0 ||
    activeRelations.size > 0 ||
    minWeight > 1 ||
    searchQuery.trim().length > 0;

  const validSelectedNodeId =
    selectedNodeId && filteredGraph.nodes.some((n) => n.id === selectedNodeId)
      ? selectedNodeId
      : null;

  const validSelectedEdgeKey =
    selectedEdgeKey && filteredGraph.edges.some((e) => getEdgeKey(e) === selectedEdgeKey)
      ? selectedEdgeKey
      : null;

  if (loading && !data) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-tactical-grid px-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-400/20 border-t-cyan-400" />
        <p className="font-display mt-4 text-base font-semibold text-slate-100">
          Loading WorldPulse Daily News...
        </p>
        <p className="mt-1 font-mono-tech text-xs text-slate-400">
          Fetching public/data/graph.json
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-tactical-grid px-6 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-[#0B1120]/95 p-6 shadow-2xl">
          <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="font-display mt-3 text-lg font-bold text-slate-100">
            Unable to Load News &amp; Causal Graph
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            {error ?? 'No causal graph snapshot was found.'}
          </p>
          <button
            type="button"
            onClick={reload}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-500/40 transition hover:bg-cyan-500/30"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#070B14] text-slate-100">
      <HeaderBar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        lastUpdated={data.last_updated}
        storyCount={allStories.length}
        visibleStoryCount={filteredStories.length}
        edgeCount={data.edges.length}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {viewMode === 'news' ? (
        <main className="relative flex flex-1 min-h-0 overflow-hidden">
          {/* Primary News Feed */}
          <section className="flex-1 min-w-0 min-h-0">
            <NewsFeedView
              stories={filteredStories}
              totalStories={allStories.length}
              categories={categories}
              activeCategories={activeCategories}
              onToggleCategory={handleToggleCategory}
              relations={relations}
              activeRelations={activeRelations}
              onToggleRelation={handleToggleRelation}
              hasActiveFilters={hasActiveFilters}
              onResetFilters={handleResetFilters}
              selectedStoryId={selectedStory?.id ?? null}
              onSelectStory={handleSelectStory}
              compactLayout={Boolean(selectedStory)}
            />
          </section>

          {/* Secondary Interactive Causal Graph (opens when a news story is clicked) */}
          {selectedStory && (
            <div className="fixed inset-x-0 bottom-0 top-15 z-30 lg:static lg:inset-auto lg:z-auto lg:w-[54%] lg:max-w-[720px] lg:shrink-0">
              <NewsGraphDrawer
                key={selectedStory.id}
                story={selectedStory}
                allNodes={data.nodes}
                allEdges={data.edges}
                allStories={allStories}
                onSelectStory={handleSelectStory}
                onOpenFullGraph={handleOpenFullGraphForEdge}
                onClose={() => setSelectedStoryId(null)}
              />
            </div>
          )}
        </main>
      ) : (
        <main className="relative flex flex-1 min-h-0 overflow-hidden">
          {/* Full Interactive Graph Explorer */}
          <section className="relative flex-1 min-w-0 min-h-0">
            <div className="pointer-events-none absolute left-4 top-4 z-20">
              <FilterBar
                categories={categories}
                activeCategories={activeCategories}
                onToggleCategory={handleToggleCategory}
                relations={relations}
                activeRelations={activeRelations}
                onToggleRelation={handleToggleRelation}
                minWeight={minWeight}
                maxWeight={maxWeight}
                onMinWeightChange={setMinWeight}
                hasActiveFilters={hasActiveFilters}
                onResetFilters={handleResetFilters}
              />
            </div>

            <CausalGraphCanvas
              nodes={filteredGraph.nodes}
              edges={filteredGraph.edges}
              selectedNodeId={validSelectedNodeId}
              selectedEdgeKey={validSelectedEdgeKey}
              searchQuery={searchQuery}
              focusTrigger={focusTrigger}
              onSelectNode={(id) => {
                setSelectedNodeId(id);
                if (id) setInspectorOpen(true);
              }}
              onSelectEdge={(key) => {
                setSelectedEdgeKey(key);
                if (key) setInspectorOpen(true);
              }}
            />
          </section>

          {inspectorOpen && (
            <div className="fixed inset-y-15 right-0 z-30 w-full max-w-[390px] shadow-2xl lg:static lg:inset-auto lg:z-auto lg:w-[390px] lg:shrink-0 lg:shadow-none">
              <InspectorPanel
                nodes={filteredGraph.nodes}
                edges={filteredGraph.edges}
                selectedNodeId={validSelectedNodeId}
                selectedEdgeKey={validSelectedEdgeKey}
                onSelectNode={handleSelectNodeWithFocus}
                onSelectEdge={handleSelectEdgeWithFocus}
                onClearSelection={() => {
                  setSelectedNodeId(null);
                  setSelectedEdgeKey(null);
                }}
                onCloseMobile={() => setInspectorOpen(false)}
              />
            </div>
          )}
        </main>
      )}
    </div>
  );
}
