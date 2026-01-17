import type { Repo, Commit, ClaudeMd, UsageStats, ClaudeProcess } from '../types';

const API_BASE = '/api';

export async function getRepos(): Promise<Repo[]> {
  const res = await fetch(`${API_BASE}/repos`);
  const data = await res.json();
  return data.map((r: any) => ({
    _id: r.id,
    path: r.path,
    name: r.name,
    claudeMdPath: r.claude_md_path,
    lastScanned: r.last_scanned
  }));
}

export async function scanRepos(): Promise<{ scanned: number }> {
  const res = await fetch(`${API_BASE}/repos/scan`, { method: 'POST' });
  return res.json();
}

export async function getCommits(repoId?: string): Promise<Commit[]> {
  const url = repoId ? `${API_BASE}/commits?repoId=${repoId}` : `${API_BASE}/commits`;
  const res = await fetch(url);
  const data = await res.json();
  return data.map((c: any) => ({
    _id: c.id,
    repoId: c.repo_id,
    hash: c.hash,
    author: c.author,
    email: c.email,
    date: c.date,
    message: c.message,
    repoName: c.repo_name,
    repoPath: c.repo_path
  }));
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

export async function getProcesses(): Promise<ClaudeProcess[]> {
  const res = await fetch(`${API_BASE}/claude/processes`);
  return res.json();
}
