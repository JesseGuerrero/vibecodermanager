export interface Repo {
  _id: string;
  path: string;
  name: string;
  claudeMdPath?: string;
  lastScanned: string;
}

export interface Commit {
  _id: string;
  repoId: string;
  hash: string;
  author: string;
  email: string;
  date: string;
  message: string;
  repoName: string;
  repoPath: string;
}

export interface ClaudeMd {
  content: string | null;
  path: string;
}

export interface UsageStats {
  session: { used: number; limit: number; percentage: number };
  weekly: { used: number; limit: number; percentage: number };
}

export interface ClaudeProcess {
  pid: string;
  name: string;
  command: string;
  cwd: string;
  projectDir: string;
}

export interface KanbanTask {
  id: string;
  title: string;
  status: 'todo' | 'in-progress' | 'done';
  position: number;
  created_at: string;
  repo_path?: string;
  roadmap_x?: number;
  roadmap_y?: number;
}
