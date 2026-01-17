import type { Repo, Commit, ClaudeMd, UsageStats } from '../types';

const API_BASE = '/api';

export async function getRepos(): Promise<Repo[]> {
  const res = await fetch(`${API_BASE}/repos`);
  return res.json();
}

export async function scanRepos(): Promise<{ scanned: number }> {
  const res = await fetch(`${API_BASE}/repos/scan`, { method: 'POST' });
  return res.json();
}

export async function getCommits(repoId?: string): Promise<Commit[]> {
  const url = repoId ? `${API_BASE}/commits?repoId=${repoId}` : `${API_BASE}/commits`;
  const res = await fetch(url);
  return res.json();
}

export async function getDeviceClaudeMd(): Promise<ClaudeMd> {
  const res = await fetch(`${API_BASE}/claude/device`);
  return res.json();
}

export async function getProjectClaudeMd(repoId: string): Promise<ClaudeMd> {
  const res = await fetch(`${API_BASE}/claude/project/${repoId}`);
  return res.json();
}

export async function getUsage(): Promise<UsageStats> {
  const res = await fetch(`${API_BASE}/claude/usage`);
  return res.json();
}
