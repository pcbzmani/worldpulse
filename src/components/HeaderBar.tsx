import { useEffect, useRef } from 'react';
import {
  Activity,
  Clock,
  Network,
  Newspaper,
  Search,
  X,
} from 'lucide-react';
import { formatUtcTimestamp } from '../types/graph';

export type AppViewMode = 'news' | 'graph';

interface HeaderBarProps {
  viewMode: AppViewMode;
  onViewModeChange: (mode: AppViewMode) => void;
  lastUpdated: string;
  storyCount: number;
  visibleStoryCount: number;
  edgeCount: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function HeaderBar({
  viewMode,
  onViewModeChange,
  lastUpdated,
  storyCount,
  visibleStoryCount,
  edgeCount,
  searchQuery,
  onSearchChange,
}: HeaderBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === 'Escape') {
        inputRef.current?.blur();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isFiltered = visibleStoryCount !== storyCount;

  return (
    <header className="relative z-30 flex h-15 shrink-0 items-center justify-between gap-3 border-b border-slate-800/90 bg-[#090E1A]/95 px-4 backdrop-blur-md">
      {/* Brand */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => onViewModeChange('news')}
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/20 via-sky-500/10 to-violet-500/20 shadow-[0_0_20px_rgba(34,211,238,0.18)] transition hover:border-cyan-300/60"
          aria-label="WorldPulse Home"
        >
          <Activity className="h-4.5 w-4.5 text-cyan-300" />
          <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400" />
          </span>
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display truncate text-base font-bold tracking-tight text-slate-50">
              WorldPulse
            </h1>
            <span className="hidden rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono-tech text-[10px] font-medium uppercase tracking-wider text-cyan-300 sm:inline-block">
              Daily Causal News
            </span>
          </div>
          <p className="hidden truncate text-[11px] text-slate-400 md:block">
            Global macro news — click any story to inspect its causal ripple graph
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative flex-1 max-w-md">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            id="worldpulse-entity-search"
            name="entitySearch"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search news, gold, Fed, oil, tariffs, yen..."
            aria-label="Search news and causal entities"
            className="w-full rounded-lg border border-slate-700/80 bg-slate-900/80 py-1.5 pl-9 pr-12 text-sm text-slate-100 placeholder-slate-500 transition focus:border-cyan-400/60 focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                inputRef.current?.focus();
              }}
              className="absolute right-2.5 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 hidden rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono-tech text-[10px] text-slate-400 sm:inline-block">
              /
            </kbd>
          )}
        </div>
      </div>

      {/* Right Mode Switcher & Stats */}
      <div className="flex items-center gap-2.5">
        <div className="hidden items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs xl:flex">
          <span className="font-mono-tech text-slate-300">
            <strong className="text-slate-100">{visibleStoryCount}</strong>
            {isFiltered ? `/${storyCount}` : ''} stories
          </span>
          <span className="h-3 w-px bg-slate-700" />
          <span className="font-mono-tech text-slate-300">
            <strong className="text-cyan-300">{edgeCount}</strong> causal links
          </span>
          <span className="h-3 w-px bg-slate-700" />
          <span className="flex items-center gap-1.5 font-mono-tech text-[11px] text-slate-400">
            <Clock className="h-3.5 w-3.5 text-cyan-400/80" />
            {formatUtcTimestamp(lastUpdated)}
          </span>
        </div>

        {/* View Mode Toggle: News-first primary, Full Graph secondary */}
        <div
          role="tablist"
          aria-label="Application view mode"
          className="flex items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'news'}
            onClick={() => onViewModeChange('news')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === 'news'
                ? 'bg-cyan-500/20 text-cyan-200 shadow-sm ring-1 ring-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Newspaper className="h-3.5 w-3.5" />
            <span>News Feed</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'graph'}
            onClick={() => onViewModeChange('graph')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === 'graph'
                ? 'bg-cyan-500/20 text-cyan-200 shadow-sm ring-1 ring-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Full Graph</span>
            <span className="sm:hidden">Graph</span>
          </button>
        </div>
      </div>
    </header>
  );
}
