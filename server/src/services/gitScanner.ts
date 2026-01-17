import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

export interface ScannedRepo {
  path: string;
  name: string;
  claudeMdPath?: string;
}

const SCAN_DIRS = [
  path.join(os.homedir(), 'Documents'),
  path.join(os.homedir(), 'Projects'),
  path.join(os.homedir(), 'dev'),
  path.join(os.homedir(), 'code'),
  path.join(os.homedir(), 'repos'),
  path.join(os.homedir(), 'WebstormProjects'),
  path.join(os.homedir(), 'IdeaProjects'),
  path.join(os.homedir(), 'source'),
];

const SKIP_DIRS = ['node_modules', '.git', 'dist', 'build', 'vendor', '__pycache__'];

function findGitRepos(dir: string, depth = 0, maxDepth = 4): ScannedRepo[] {
  if (depth > maxDepth) return [];

  const repos: ScannedRepo[] = [];

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (SKIP_DIRS.includes(entry.name)) continue;

      const fullPath = path.join(dir, entry.name);
      const gitPath = path.join(fullPath, '.git');

      if (fs.existsSync(gitPath)) {
        const claudeMdPath = path.join(fullPath, 'CLAUDE.md');
        repos.push({
          path: fullPath,
          name: entry.name,
          claudeMdPath: fs.existsSync(claudeMdPath) ? claudeMdPath : undefined
        });
      } else {
        repos.push(...findGitRepos(fullPath, depth + 1, maxDepth));
      }
    }
  } catch (err) {
    // Permission denied or other error, skip
  }

  return repos;
}

export function scanForRepos(): ScannedRepo[] {
  const allRepos: ScannedRepo[] = [];
  const seen = new Set<string>();

  for (const dir of SCAN_DIRS) {
    if (!fs.existsSync(dir)) continue;

    const repos = findGitRepos(dir);
    for (const repo of repos) {
      if (!seen.has(repo.path)) {
        seen.add(repo.path);
        allRepos.push(repo);
      }
    }
  }

  return allRepos;
}
