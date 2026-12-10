import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api, ApiError } from './api';

export function useApi<T>(
  path: string | null,
  options: { pollMs?: number; enabled?: boolean } = {},
) {
  const { role, refreshTick } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number>(0);
  const pathRef = useRef(path);
  pathRef.current = path;

  const load = useCallback(
    async (quiet = false) => {
      if (!pathRef.current || options.enabled === false) return;
      if (!quiet) setLoading(true);
      try {
        const result = await api<T>(pathRef.current);
        setData(result);
        setError(null);
        setUpdatedAt(Date.now());
      } catch (caught) {
        if (caught instanceof ApiError) {
          setError(caught.message);
        } else if (caught instanceof Error && caught.name !== 'AbortError') {
          setError(caught.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [options.enabled, role],
  );

  useEffect(() => {
    void load();
  }, [load, refreshTick, path]);

  useEffect(() => {
    if (!options.pollMs || options.enabled === false) return;
    const timer = setInterval(() => void load(true), options.pollMs);
    return () => clearInterval(timer);
  }, [load, options.pollMs, options.enabled]);

  return { data, loading, error, reload: load, updatedAt };
}
