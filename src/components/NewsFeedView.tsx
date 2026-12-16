import { useMemo } from 'react';
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  Flame,
  Network,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  formatShortDate,
  getCategoryStyle,
  getRelationStyle,
  isSafeHttpUrl,
  type NewsStoryItem,
} from '../types/graph';

interface NewsFeedViewProps {
  stories: NewsStoryItem[];
  totalStories: number;
  categories: string[];
  activeCategories: Set<string>;
  onToggleCategory: (category: string) => void;
  relations: string[];
  activeRelations: Set<string>;
  onToggleRelation: (relation: string) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  selectedStoryId: string | null;
  onSelectStory: (story: NewsStoryItem) => void;
  compactLayout: boolean;
}

export function NewsFeedView({
  stories,
  totalStories,
  categories,
  activeCategories,
  onToggleCategory,
  relations,
  activeRelations,
  onToggleRelation,
  hasActiveFilters,
  onResetFilters,
  selectedStoryId,
  onSelectStory,
  compactLayout,
}: NewsFeedViewProps) {
  // Group stories cleanly by date descending
  const groupedByDate = useMemo(() => {
    const groups = new Map<string, NewsStoryItem[]>();
    for (const story of stories) {
      const list = groups.get(story.date) ?? [];
      list.push(story);
      groups.set(story.date, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [stories]);

  const latestDate = groupedByDate[0]?.[0] ?? null;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#070B14]">
      {/* Sticky Filter & Topic Bar */}
      <div className="shrink-0 border-b border-slate-800/80 bg-[#0A0F1E]/85 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto max-w-6xl space-y-2.5">
          {/* Domain Topic Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={!hasActiveFilters}
                onClick={onResetFilters}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  !hasActiveFilters
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                All Domains ({totalStories})
              </button>

              {categories.map((cat) => {
                const isSelected = activeCategories.has(cat);
                const style = getCategoryStyle(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onToggleCategory(cat)}
                    className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition"
                    style={{
                      backgroundColor: isSelected
                        ? style.badgeBg
                        : 'rgba(15, 23, 42, 0.55)',
                      borderColor: isSelected
                        ? style.badgeBorder
                        : 'rgba(51, 65, 85, 0.55)',
                      color: isSelected ? style.text : '#94A3B8',
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: style.color }}
                    />
                    {cat}
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-xs font-medium text-cyan-300 transition hover:border-cyan-500/40 hover:bg-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          {/* Causal Relation Filter Row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Impact Type:
            </span>
            {relations.map((rel) => {
              const isSelected = activeRelations.has(rel);
              const style = getRelationStyle(rel);
              return (
                <button
                  key={rel}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggleRelation(rel)}
                  className="flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono-tech text-[10px] font-medium transition"
                  style={{
                    backgroundColor: isSelected
                      ? `${style.color}22`
                      : 'rgba(15, 23, 42, 0.45)',
                    borderColor: isSelected
                      ? `${style.color}70`
                      : 'rgba(51, 65, 85, 0.45)',
                    color: isSelected ? style.color : '#94A3B8',
                  }}
                >
                  <span
                    className="h-1.5 w-2.5 rounded-full"
                    style={{ backgroundColor: style.color }}
                  />
                  {style.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable News Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-7">
          {/* Intro Banner */}
          {!compactLayout && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/20 bg-gradient-to-r from-cyan-500/10 via-slate-900/80 to-violet-500/10 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30">
                  <Sparkles className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">
                    Global Causal Intelligence Wire
                  </h2>
                  <p className="text-xs text-slate-400">
                    Updated automatically every day at 06:00 UTC. Click any headline below to open its interactive cause-and-effect ripple graph.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 font-mono-tech text-[11px] text-cyan-300">
                <Flame className="h-3.5 w-3.5" />
                <span>{stories.length} stories in view</span>
              </div>
            </div>
          )}

          {stories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 px-6 py-12 text-center">
              <p className="font-display text-base font-semibold text-slate-200">
                No news stories match your filters
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Try clearing your search query or resetting domain and impact filters.
              </p>
              <button
                type="button"
                onClick={onResetFilters}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset all filters
              </button>
            </div>
          ) : (
            groupedByDate.map(([dateStr, dayStories]) => (
              <section key={dateStr} className="space-y-3">
                {/* Date Divider */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 font-mono-tech text-[11px] font-medium text-slate-300">
                    <Calendar className="h-3 w-3 text-cyan-400" />
                    <span>{formatShortDate(dateStr)}</span>
                    {dateStr === latestDate && (
                      <span className="ml-1 rounded bg-cyan-500/20 px-1.5 py-0.2 text-[9px] uppercase tracking-wider text-cyan-300">
                        Latest
                      </span>
                    )}
                  </div>
                  <div className="h-px flex-1 bg-slate-800/80" />
                  <span className="font-mono-tech text-[11px] text-slate-500">
                    {dayStories.length} {dayStories.length === 1 ? 'dispatch' : 'dispatches'}
                  </span>
                </div>

                {/* Story Cards Grid */}
                <div
                  className={
                    compactLayout
                      ? 'grid grid-cols-1 gap-3'
                      : 'grid grid-cols-1 gap-3.5 md:grid-cols-2'
                  }
                >
                  {dayStories.map((story) => {
                    const isSelected = story.id === selectedStoryId;
                    const hasSafeUrl = isSafeHttpUrl(story.url);

                    return (
                      <article
                        key={story.id}
                        className={`group relative flex flex-col justify-between rounded-2xl border p-4 transition duration-150 ${
                          isSelected
                            ? 'border-cyan-400/70 bg-[#0D162B] shadow-[0_0_28px_rgba(34,211,238,0.14)] ring-1 ring-cyan-400/30'
                            : 'border-slate-800/90 bg-[#0B1120]/80 hover:border-slate-700 hover:bg-[#0E1629]'
                        }`}
                      >
                        {/* Publisher + Signal Meta + External Source Link (sibling to card button) */}
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                              {story.publisher}
                            </span>
                            <span className="font-mono-tech text-[10px] text-slate-500">
                              {story.weight}× corroborated
                            </span>
                            {story.causalLinks.length > 1 && (
                              <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.2 font-mono-tech text-[10px] text-cyan-300">
                                {story.causalLinks.length} causal links
                              </span>
                            )}
                          </div>

                          {hasSafeUrl && (
                            <a
                              href={story.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open original article"
                              aria-label={`Open original article: ${story.headline}`}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 transition hover:bg-slate-800 hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>

                        {/* Main Interactive Story Button */}
                        <button
                          type="button"
                          onClick={() => onSelectStory(story)}
                          aria-pressed={isSelected}
                          className="flex flex-1 cursor-pointer flex-col justify-between rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                        >
                          <div>
                            <h3
                              className={`font-display text-[15px] font-semibold leading-snug transition ${
                                isSelected
                                  ? 'text-cyan-100'
                                  : 'text-slate-100 group-hover:text-cyan-200'
                              }`}
                            >
                              {story.headline}
                            </h3>
                            <p className="mt-2 text-xs leading-relaxed text-slate-400">
                              {story.summary}
                            </p>
                          </div>

                          {/* Causal Chain Pill Footer (shows all causal links backed by this article) */}
                          <div className="mt-4 flex w-full flex-wrap items-end justify-between gap-2 border-t border-slate-800/80 pt-3">
                            <div className="flex flex-col gap-1.5">
                              {story.causalLinks.map((link) => {
                                const srcStyle = getCategoryStyle(link.sourceCategory);
                                const tgtStyle = getCategoryStyle(link.targetCategory);
                                const relStyle = getRelationStyle(link.relation);

                                return (
                                  <div
                                    key={link.edgeKey}
                                    className="flex flex-wrap items-center gap-1.5 text-[11px]"
                                  >
                                    <span
                                      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium"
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
                                      className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-semibold"
                                      style={{ color: relStyle.color }}
                                    >
                                      {relStyle.shortLabel}
                                      <ArrowRight className="h-3 w-3" />
                                    </span>

                                    <span
                                      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium"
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
                                  </div>
                                );
                              })}
                            </div>

                            <span
                              className={`inline-flex shrink-0 items-center gap-1 font-mono-tech text-[10px] font-semibold transition ${
                                isSelected
                                  ? 'text-cyan-300'
                                  : 'text-slate-400 group-hover:text-cyan-300'
                              }`}
                            >
                              <Network className="h-3 w-3" />
                              {isSelected ? 'Graph Open' : 'Causal Graph'}
                            </span>
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          )}

          {/* Subtle Portfolio Attribution Footer */}
          <footer className="border-t border-slate-800/70 pt-5 pb-2 text-center text-xs text-slate-500">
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
        </div>
      </div>
    </div>
  );
}
