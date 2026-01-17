import { useState, useEffect, useCallback, useRef } from 'react';
import type { Repo } from '../types';
import { getRepos, scanRepos } from '../api';

export function useRepos() {
  const [repos, setRepos] = useState<Repo[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const hasScanned = useRef(false);

  const fetchRepos = useCallback(async () => {
    try {
      const data = await getRepos();
      setRepos(data);
    } catch (err) {
      console.error('Failed to fetch repos:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const scan = useCallback(async () => {
    setScanning(true);
    try {
      await scanRepos();
      await fetchRepos();
    } catch (err) {
      console.error('Failed to scan repos:', err);
    } finally {
      setScanning(false);
    }
  }, [fetchRepos]);

  useEffect(() => {
    if (!hasScanned.current) {
      hasScanned.current = true;
      scan();
    }
  }, [scan]);

  return { repos, loading, scanning, scan, refetch: fetchRepos };
}
