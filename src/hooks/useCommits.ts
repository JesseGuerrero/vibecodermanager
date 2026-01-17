import { useState, useEffect, useCallback } from 'react';
import type { Commit } from '../types';
import { getCommits } from '../api';

export function useCommits(repoId: string | null) {
  const [commits, setCommits] = useState<Commit[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCommits = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getCommits(repoId ?? undefined);
      setCommits(data);
    } catch (err) {
      console.error('Failed to fetch commits:', err);
    } finally {
      setLoading(false);
    }
  }, [repoId]);

  useEffect(() => {
    fetchCommits();
  }, [fetchCommits]);

  return { commits, loading, refetch: fetchCommits };
}
