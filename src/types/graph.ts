export type NodeCategory =
  | 'Policy'
  | 'Macro'
  | 'Commodity'
  | 'Currency'
  | 'Equities'
  | 'Geopolitics'
  | string;

export type EdgeRelation =
  | 'DRIVES'
  | 'INVERSELY_IMPACTS'
  | 'DISRUPTS'
  | 'SUPPORTS'
  | 'PRESSURES'
  | string;

export interface CausalHistoryEntry {
  date: string;
  headline: string;
  url: string;
  summary: string;
}

export interface GraphNodeData {
  id: string;
  label: string;
  category: NodeCategory;
  mentions: number;
}

export interface GraphEdgeData {
  source: string;
  target: string;
  relation: EdgeRelation;
  weight: number;
  last_seen: string;
  history: CausalHistoryEntry[];
}

export interface WorldPulseGraph {
  last_updated: string;
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
}

/** Force-graph runtime node object augmented with simulation coordinates */
export interface SimNode extends GraphNodeData {
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number;
  fy?: number;
  degree?: number;
}

/** Force-graph runtime link object (source/target become SimNode references after mount) */
export interface SimLink {
  id: string;
  source: string | SimNode;
  target: string | SimNode;
  sourceId: string;
  targetId: string;
  relation: EdgeRelation;
  weight: number;
  last_seen: string;
  history: CausalHistoryEntry[];
  curvature: number;
}

export interface CategoryStyle {
  color: string;
  glow: string;
  badgeBg: string;
  badgeBorder: string;
  text: string;
}

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  Policy: {
    color: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.35)',
    badgeBg: 'rgba(56, 189, 248, 0.14)',
    badgeBorder: 'rgba(56, 189, 248, 0.35)',
    text: '#7DD3FC',
  },
  Macro: {
    color: '#A78BFA',
    glow: 'rgba(167, 139, 250, 0.35)',
    badgeBg: 'rgba(167, 139, 250, 0.14)',
    badgeBorder: 'rgba(167, 139, 250, 0.35)',
    text: '#C4B5FD',
  },
  Commodity: {
    color: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.35)',
    badgeBg: 'rgba(251, 191, 36, 0.14)',
    badgeBorder: 'rgba(251, 191, 36, 0.35)',
    text: '#FDE68A',
  },
  Currency: {
    color: '#34D399',
    glow: 'rgba(52, 211, 153, 0.35)',
    badgeBg: 'rgba(52, 211, 153, 0.14)',
    badgeBorder: 'rgba(52, 211, 153, 0.35)',
    text: '#6EE7B7',
  },
  Equities: {
    color: '#FB7185',
    glow: 'rgba(251, 113, 133, 0.35)',
    badgeBg: 'rgba(251, 113, 133, 0.14)',
    badgeBorder: 'rgba(251, 113, 133, 0.35)',
    text: '#FDA4AF',
  },
  Geopolitics: {
    color: '#FB923C',
    glow: 'rgba(251, 146, 60, 0.35)',
    badgeBg: 'rgba(251, 146, 60, 0.14)',
    badgeBorder: 'rgba(251, 146, 60, 0.35)',
    text: '#FDBA74',
  },
};

const DEFAULT_CATEGORY_STYLE: CategoryStyle = {
  color: '#94A3B8',
  glow: 'rgba(148, 163, 184, 0.3)',
  badgeBg: 'rgba(148, 163, 184, 0.14)',
  badgeBorder: 'rgba(148, 163, 184, 0.35)',
  text: '#CBD5E1',
};

export function getCategoryStyle(category: string): CategoryStyle {
  return CATEGORY_STYLES[category] ?? DEFAULT_CATEGORY_STYLE;
}

export interface RelationStyle {
  label: string;
  shortLabel: string;
  color: string;
  description: string;
}

export const RELATION_STYLES: Record<string, RelationStyle> = {
  DRIVES: {
    label: 'Drives',
    shortLabel: 'DRIVES',
    color: '#22D3EE',
    description: 'Direct positive causal transmission',
  },
  INVERSELY_IMPACTS: {
    label: 'Inversely Impacts',
    shortLabel: 'INVERSE',
    color: '#F43F5E',
    description: 'Moves in opposite direction of cause',
  },
  DISRUPTS: {
    label: 'Disrupts',
    shortLabel: 'DISRUPTS',
    color: '#F97316',
    description: 'Supply or geopolitical shock friction',
  },
  SUPPORTS: {
    label: 'Supports',
    shortLabel: 'SUPPORTS',
    color: '#10B981',
    description: 'Stabilizing structural tailwind',
  },
  PRESSURES: {
    label: 'Pressures',
    shortLabel: 'PRESSURES',
    color: '#EAB308',
    description: 'Downward or valuation headwind',
  },
};

export function getRelationStyle(relation: string): RelationStyle {
  return (
    RELATION_STYLES[relation] ?? {
      label: relation.replace(/_/g, ' ').toLowerCase(),
      shortLabel: relation,
      color: '#94A3B8',
      description: 'Causal relationship',
    }
  );
}

export function getEdgeKey(edge: Pick<GraphEdgeData, 'source' | 'target' | 'relation'>): string {
  return `${edge.source}__${edge.relation}__${edge.target}`;
}

export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface StoryCausalLink {
  edgeKey: string;
  sourceId: string;
  sourceLabel: string;
  sourceCategory: NodeCategory;
  targetId: string;
  targetLabel: string;
  targetCategory: NodeCategory;
  relation: EdgeRelation;
  weight: number;
  summary: string;
  historyCount: number;
}

export interface NewsStoryItem {
  id: string;
  edgeKey: string;
  sourceId: string;
  sourceLabel: string;
  sourceCategory: NodeCategory;
  targetId: string;
  targetLabel: string;
  targetCategory: NodeCategory;
  relation: EdgeRelation;
  weight: number;
  date: string;
  headline: string;
  url: string;
  summary: string;
  publisher: string;
  historyCount: number;
  causalLinks: StoryCausalLink[];
}

export function extractPublisher(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('reuters.com')) return 'Reuters';
    if (host.includes('ft.com')) return 'Financial Times';
    if (host.includes('bloomberg.com')) return 'Bloomberg';
    if (host.includes('cnbc.com')) return 'CNBC';
    if (host.includes('bbc.co') || host.includes('bbc.com')) return 'BBC News';
    if (host.includes('marketwatch.com')) return 'MarketWatch';
    if (host.includes('yahoo.com')) return 'Yahoo Finance';
    if (host.includes('theguardian.com')) return 'The Guardian';
    if (host.includes('aljazeera.com')) return 'Al Jazeera';
    if (host.includes('wsj.com')) return 'WSJ';
    const root = host.split('.')[0] ?? 'News';
    return root.charAt(0).toUpperCase() + root.slice(1);
  } catch {
    return 'Global Wire';
  }
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }) +
    ' · ' +
    date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    }) +
    ' UTC'
  );
}
