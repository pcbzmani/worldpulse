import { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { getCategoryStyle, getRelationStyle } from '../types/graph';

interface FilterBarProps {
  categories: string[];
  activeCategories: Set<string>;
  onToggleCategory: (category: string) => void;
  relations: string[];
  activeRelations: Set<string>;
  onToggleRelation: (relation: string) => void;
  minWeight: number;
  maxWeight: number;
  onMinWeightChange: (weight: number) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function FilterBar({
  categories,
  activeCategories,
  onToggleCategory,
  relations,
  activeRelations,
  onToggleRelation,
  minWeight,
  maxWeight,
  onMinWeightChange,
  hasActiveFilters,
  onResetFilters,
}: FilterBarProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="pointer-events-auto max-w-xs sm:max-w-sm">
      <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0B1120]/85 shadow-2xl backdrop-blur-md">
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200 hover:text-cyan-300 transition"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            <span>Signal Filters</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-cyan-300 transition hover:border-cyan-500/40 hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        {expanded && (
          <div className="space-y-3 border-t border-slate-800/80 px-3 py-2.5">
            {/* Entity Categories */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Entity Domains
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const isPressed = activeCategories.has(cat);
                  const active = activeCategories.size === 0 || isPressed;
                  const style = getCategoryStyle(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={isPressed}
                      onClick={() => onToggleCategory(cat)}
                      className="flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition"
                      style={{
                        opacity: active ? 1 : 0.35,
                        backgroundColor: active ? style.badgeBg : 'rgba(15, 23, 42, 0.5)',
                        borderColor: active ? style.badgeBorder : 'rgba(51, 65, 85, 0.6)',
                        color: active ? style.text : '#94A3B8',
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
            </div>

            {/* Causal Relation Types */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Causal Direction
              </div>
              <div className="flex flex-wrap gap-1.5">
                {relations.map((rel) => {
                  const isPressed = activeRelations.has(rel);
                  const active = activeRelations.size === 0 || isPressed;
                  const style = getRelationStyle(rel);
                  return (
                    <button
                      key={rel}
                      type="button"
                      aria-pressed={isPressed}
                      onClick={() => onToggleRelation(rel)}
                      className="flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono-tech text-[10px] font-medium transition"
                      style={{
                        opacity: active ? 1 : 0.35,
                        backgroundColor: active
                          ? `${style.color}20`
                          : 'rgba(15, 23, 42, 0.5)',
                        borderColor: active
                          ? `${style.color}66`
                          : 'rgba(51, 65, 85, 0.6)',
                        color: active ? style.color : '#94A3B8',
                      }}
                    >
                      <span
                        className="h-1.5 w-3 rounded-full"
                        style={{ backgroundColor: style.color }}
                      />
                      {style.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weight Slider */}
            {maxWeight > 1 && (
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Min Signal Weight</span>
                  <span className="font-mono-tech text-cyan-300">
                    {minWeight}+ {minWeight === 1 ? 'signal' : 'signals'}
                  </span>
                </div>
                <input
                  id="worldpulse-min-weight"
                  name="minWeight"
                  type="range"
                  min={1}
                  max={maxWeight}
                  step={1}
                  value={minWeight}
                  onChange={(e) => onMinWeightChange(Number(e.target.value))}
                  aria-label="Minimum causal link weight"
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-cyan-400"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
