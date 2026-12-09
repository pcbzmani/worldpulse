import { useCallback, useEffect, useState } from 'react';
import type { WorldPulseGraph } from '../types/graph';

interface UseGraphDataResult {
  data: WorldPulseGraph | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useGraphData(): UseGraphDataResult {
  const [data, setData] = useState<WorldPulseGraph | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  const reload = useCallback(() => {
    setReloadToken((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function fetchGraph() {
      setLoading(true);
      setError(null);
      try {
        const base = import.meta.env.BASE_URL || './';
        const url = `${base.endsWith('/') ? base : `${base}/`}data/graph.json`;
        const response = await fetch(url, {
          signal: controller.signal,
          cache: 'no-cache',
        });

        if (!response.ok) {
          throw new Error(`Failed to load graph.json (HTTP ${response.status})`);
        }

        const parsed = (await response.json()) as WorldPulseGraph;
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
          throw new Error('Malformed graph.json: expected "nodes" and "edges" arrays.');
        }

        if (!cancelled) {
          setData(parsed);
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Unable to load causal graph data.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchGraph();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadToken]);

  return { data, loading, error, reload };
}
