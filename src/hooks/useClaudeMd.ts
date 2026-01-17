import { useState, useEffect } from 'react';
import type { ClaudeMd, UsageStats } from '../types';
import { getDeviceClaudeMd, getProjectClaudeMd, getUsage } from '../api';

export function useClaudeMd(repoId: string | null) {
  const [deviceClaudeMd, setDeviceClaudeMd] = useState<ClaudeMd | null>(null);
  const [projectClaudeMd, setProjectClaudeMd] = useState<ClaudeMd | null>(null);
  const [usage, setUsage] = useState<UsageStats | null>(null);

  useEffect(() => {
    getDeviceClaudeMd().then(setDeviceClaudeMd).catch(console.error);
    getUsage().then(setUsage).catch(console.error);
  }, []);

  useEffect(() => {
    if (repoId) {
      getProjectClaudeMd(repoId).then(setProjectClaudeMd).catch(console.error);
    } else {
      setProjectClaudeMd(null);
    }
  }, [repoId]);

  return { deviceClaudeMd, projectClaudeMd, usage };
}
