import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Flame, RefreshCw } from 'lucide-react';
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
  type StoryCausalLink,
} from './types/graph';

function normalizeArticleUrlKey(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    return `${host}${path}`;
  } catch {
    return null;
  }
}

function normalizeHeadlineKey(headline: string): string {
  return headline.trim().toLowerCase().replace(/\s+/g, ' ');
}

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

  // Flatten and deduplicate causal news dispatches (combining multi-edge articles onto one card)
  const allStories = useMemo<NewsStoryItem[]>(() => {
    if (!data) return [];
    const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
    const byArticleKey = new Map<string, NewsStoryItem>();
    const headlineToArticleKey = new Map<string, string>();

    for (const edge of data.edges) {
      const src = nodeMap.get(edge.source);
      const tgt = nodeMap.get(edge.target);
      const edgeKey = getEdgeKey(edge);

      for (const h of edge.history) {
        const link: StoryCausalLink = {
          edgeKey,
          sourceId: edge.source,
          sourceLabel: src?.label ?? edge.source,
          sourceCategory: src?.category ?? 'Macro',
          targetId: edge.target,
          targetLabel: tgt?.label ?? edge.target,
          targetCategory: tgt?.category ?? 'Macro',
          relation: edge.relation,
          weight: edge.weight,
          summary: h.summary,
          historyCount: edge.history.length,
        };

        const urlKey = normalizeArticleUrlKey(h.url);
        const headlineKey = normalizeHeadlineKey(h.headline);
        const existingKey =
          (urlKey && byArticleKey.has(urlKey) ? urlKey : undefined) ??
          headlineToArticleKey.get(headlineKey);
        const articleKey = existingKey ?? urlKey ?? `${h.date}::${headlineKey}`;

        const existing = byArticleKey.get(articleKey);
        if (existing) {
          if (!existing.causalLinks.some((l) => l.edgeKey === edgeKey)) {
            existing.causalLinks.push(link);
            existing.causalLinks.sort((a, b) => {
              if (b.weight !== a.weight) return b.weight - a.weight;
              return a.edgeKey.localeCompare(b.edgeKey);
            });
            const primary = existing.causalLinks[0];
            existing.edgeKey = primary.edgeKey;
            existing.sourceId = primary.sourceId;
            existing.sourceLabel = primary.sourceLabel;
            existing.sourceCategory = primary.sourceCategory;
            existing.targetId = primary.targetId;
            existing.targetLabel = primary.targetLabel;
            existing.targetCategory = primary.targetCategory;
            existing.relation = primary.relation;
            existing.weight = primary.weight;
            existing.summary = primary.summary;
            existing.historyCount = primary.historyCount;
          }
          if (h.date.localeCompare(existing.date) > 0) {
            existing.date = h.date;
          }
        } else {
          const item: NewsStoryItem = {
            id: `story::${articleKey}`,
            edgeKey: link.edgeKey,
            sourceId: link.sourceId,
            sourceLabel: link.sourceLabel,
            sourceCategory: link.sourceCategory,
            targetId: link.targetId,
            targetLabel: link.targetLabel,
            targetCategory: link.targetCategory,
            relation: link.relation,
            weight: link.weight,
            date: h.date,
            headline: h.headline,
            url: h.url,
            summary: link.summary,
            publisher: extractPublisher(h.url),
            historyCount: link.historyCount,
            causalLinks: [link],
          };
          byArticleKey.set(articleKey, item);
          if (headlineKey) {
            headlineToArticleKey.set(headlineKey, articleKey);
          }
        }
      }
    }

    return Array.from(byArticleKey.values()).sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      if (b.weight !== a.weight) return b.weight - a.weight;
      return b.causalLinks.length - a.causalLinks.length;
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

  // Filter stories for the primary News Feed (matching any associated causal link)
  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStories.filter((story) => {
      if (
        activeCategories.size > 0 &&
        !story.causalLinks.some(
          (l) => activeCategories.has(l.sourceCategory) || activeCategories.has(l.targetCategory)
        )
      ) {
        return false;
      }
      if (
        activeRelations.size > 0 &&
        !story.causalLinks.some((l) => activeRelations.has(l.relation))
      ) {
        return false;
      }
      if (!story.causalLinks.some((l) => l.weight >= minWeight)) return false;
      if (q) {
        const linkText = story.causalLinks
          .map(
            (l) =>
              `${l.summary} ${l.sourceLabel} ${l.targetLabel} ${l.sourceCategory} ${l.targetCategory} ${l.relation}`
          )
          .join(' ');
        const haystack = `${story.headline} ${story.publisher} ${linkText}`.toLowerCase();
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

  // Global Escape key handler to close NewsGraphDrawer or clear Full Graph selection
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      if (viewMode === 'news') {
        if (selectedStoryId !== null) {
          setSelectedStoryId(null);
        }
      } else if (selectedNodeId !== null || selectedEdgeKey !== null) {
        setSelectedNodeId(null);
        setSelectedEdgeKey(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, selectedStoryId, selectedNodeId, selectedEdgeKey]);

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
            {!inspectorOpen && (
              <button
                type="button"
                onClick={() => setInspectorOpen(true)}
                aria-label="Open Daily Causal Pulse inspector"
                className="pointer-events-auto absolute bottom-4 right-4 z-20 flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-[#0B1120]/90 px-3 py-2 text-xs font-semibold text-cyan-200 shadow-xl backdrop-blur-md transition hover:border-cyan-400/70 hover:bg-slate-900"
              >
                <Flame className="h-3.5 w-3.5 text-cyan-400" />
                <span>Daily Pulse</span>
              </button>
            )}
          </section>

          {inspectorOpen && (
            <div className="fixed top-15 bottom-0 right-0 z-30 w-full max-w-[390px] shadow-2xl lg:static lg:inset-auto lg:z-auto lg:w-[390px] lg:shrink-0 lg:shadow-none">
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
