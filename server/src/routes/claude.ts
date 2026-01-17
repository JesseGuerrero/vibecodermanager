import { Router } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { createHash } from 'crypto';
import { supabase } from '../supabase';

const execAsync = promisify(exec);

// Track active SSE connections for cleanup
const activeStreams = new Map<string, fs.FSWatcher>();

const router = Router();

router.get('/device', async (req, res) => {
  try {
    const claudePath = path.join(os.homedir(), '.claude', 'CLAUDE.md');
    if (fs.existsSync(claudePath)) {
      const content = fs.readFileSync(claudePath, 'utf-8');
      res.json({ content, path: claudePath });
    } else {
      res.json({ content: null, path: claudePath });
    }
  } catch (err) {
    res.status(500).json({ error: 'Failed to read device CLAUDE.md' });
  }
});

router.get('/project/:repoId', async (req, res) => {
  try {
    const { data: repo, error } = await supabase
      .from('repos')
      .select('*')
      .eq('id', req.params.repoId)
      .single();

    if (error || !repo) {
      return res.status(404).json({ error: 'Repo not found' });
    }

    const claudePath = path.join(repo.path, 'CLAUDE.md');
    if (fs.existsSync(claudePath)) {
      const content = fs.readFileSync(claudePath, 'utf-8');
      res.json({ content, path: claudePath });
    } else {
      res.json({ content: null, path: claudePath });
    }
  } catch (err) {
    res.status(500).json({ error: 'Failed to read project CLAUDE.md' });
  }
});

router.get('/usage', async (req, res) => {
  try {
    const statsPath = path.join(os.homedir(), '.claude', 'stats-cache.json');
    if (!fs.existsSync(statsPath)) {
      return res.json(null);
    }

    const stats = JSON.parse(fs.readFileSync(statsPath, 'utf-8'));
    const today = new Date().toISOString().split('T')[0];
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Get today's stats
    const todayStats = stats.dailyActivity?.find((d: any) => d.date === today);
    const todayMessages = todayStats?.messageCount || 0;

    // Get weekly stats (last 7 days)
    const weeklyMessages = stats.dailyActivity
      ?.filter((d: any) => d.date >= weekAgo)
      ?.reduce((sum: number, d: any) => sum + d.messageCount, 0) || 0;

    // Claude Pro Max 20x plan limits
    const dailyLimit = 4500;
    const weeklyLimit = 31500;

    res.json({
      session: {
        used: todayMessages,
        limit: dailyLimit,
        percentage: Math.min(100, Math.round((todayMessages / dailyLimit) * 100))
      },
      weekly: {
        used: weeklyMessages,
        limit: weeklyLimit,
        percentage: Math.min(100, Math.round((weeklyMessages / weeklyLimit) * 100))
      }
    });
  } catch (err) {
    res.json(null);
  }
});

interface ClaudeProcess {
  pid: string;
  name: string;
  command: string;
  cwd: string;
  projectDir: string;
}

// Convert a file path to Claude's project folder name format
function pathToProjectFolder(filePath: string): string {
  return filePath.replace(/[:/\\]/g, '-').replace(/^-+/, '');
}

// Find the most recently modified JSONL file in a project folder
function findActiveSessionLog(projectFolder: string): string | null {
  const projectPath = path.join(os.homedir(), '.claude', 'projects', projectFolder);
  if (!fs.existsSync(projectPath)) return null;

  // Get all JSONL files directly in the project folder (not in subfolders)
  const files = fs.readdirSync(projectPath)
    .filter(f => f.endsWith('.jsonl') && !f.startsWith('agent-'))
    .map(f => {
      const filePath = path.join(projectPath, f);
      return { path: filePath, mtime: fs.statSync(filePath).mtime };
    })
    .sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

  return files.length > 0 ? files[0].path : null;
}

router.get('/processes', async (req, res) => {
  try {
    let processes: ClaudeProcess[] = [];

    // Use wmic to get node processes with claude-code in command line
    const { stdout } = await execAsync(
      'wmic process where "name=\'node.exe\'" get ProcessId,CommandLine /format:csv',
      { maxBuffer: 10 * 1024 * 1024 }
    );

    const lines = stdout.trim().split('\n').filter(l => l.includes('claude-code'));

    for (const line of lines) {
      // CSV format: Node,CommandLine,ProcessId
      const parts = line.split(',');
      if (parts.length >= 3) {
        const pid = parts[parts.length - 1].trim();
        const cmd = parts.slice(1, -1).join(',');

        // Only include actual claude-code CLI processes
        if (!cmd.includes('claude-code/cli.js') && !cmd.includes('claude-code\\cli.js')) continue;
        if (cmd.includes('vibecodermanager')) continue;

        // Try to extract cwd from various sources
        let cwd = '';

        // Method 1: Check if there's a --cwd flag
        const cwdMatch = cmd.match(/--cwd[=\s]["']?([^"'\s]+)["']?/);
        if (cwdMatch) {
          cwd = cwdMatch[1];
        } else {
          // Method 2: Use PowerShell to get the current directory of the process
          try {
            const { stdout: pwdOut } = await execAsync(
              `powershell -Command "(Get-CimInstance Win32_Process -Filter \\"ProcessId=${pid}\\").CommandLine"`,
              { timeout: 3000 }
            );
            // If running from a specific directory, it might be in the command
            const dirMatch = pwdOut.match(/cd\s+["']?([^"'\n&]+)["']?/i);
            if (dirMatch) cwd = dirMatch[1].trim();
          } catch {}
        }

        // If we still don't have cwd, try to find the most recent active project
        let projectDir = cwd ? pathToProjectFolder(cwd) : '';

        if (!projectDir) {
          // Find the most recently modified project folder
          const projectsPath = path.join(os.homedir(), '.claude', 'projects');
          if (fs.existsSync(projectsPath)) {
            const folders = fs.readdirSync(projectsPath)
              .map(f => ({ name: f, path: path.join(projectsPath, f) }))
              .filter(f => fs.statSync(f.path).isDirectory())
              .map(f => ({ ...f, mtime: fs.statSync(f.path).mtime }))
              .sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

            if (folders.length > 0) {
              projectDir = folders[0].name;
              // Extract cwd from folder name
              cwd = folders[0].name.replace(/^C-/, 'C:').replace(/-/g, '\\');
            }
          }
        }

        processes.push({
          pid,
          name: 'claude-code',
          command: cmd.slice(0, 200),
          cwd,
          projectDir
        });
      }
    }

    res.json(processes);
  } catch (err) {
    res.json([]);
  }
});

// SSE endpoint to stream conversation logs for a process
router.get('/processes/:pid/stream', async (req, res) => {
  const { pid } = req.params;
  const projectDir = req.query.projectDir as string;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  let logFile: string | null = null;
  let lastSize = 0;
  let lastLogFile: string | null = null;

  // Function to find the most recent log file
  const findLogFile = (): string | null => {
    const claudeProjectsDir = path.join(os.homedir(), '.claude', 'projects');
    if (!fs.existsSync(claudeProjectsDir)) return null;

    // If we have a projectDir, use it; otherwise find most recent
    const searchDirs = projectDir
      ? [path.join(claudeProjectsDir, projectDir)]
      : fs.readdirSync(claudeProjectsDir)
          .map(d => path.join(claudeProjectsDir, d))
          .filter(d => fs.statSync(d).isDirectory());

    let latestFile: { path: string; mtime: Date } | null = null;

    for (const dir of searchDirs) {
      if (!fs.existsSync(dir)) continue;

      // Check JSONL files directly in the project folder
      try {
        const files = fs.readdirSync(dir)
          .filter(f => f.endsWith('.jsonl') && !f.startsWith('agent-'));

        for (const file of files) {
          const filePath = path.join(dir, file);
          try {
            const stat = fs.statSync(filePath);
            if (!latestFile || stat.mtime > latestFile.mtime) {
              latestFile = { path: filePath, mtime: stat.mtime };
            }
          } catch {}
        }
      } catch {}
    }

    return latestFile?.path || null;
  };

  // Initial log file
  logFile = findLogFile();

  if (logFile) {
    lastLogFile = logFile;
    lastSize = fs.statSync(logFile).size;

    // Send initial content (last 30 lines)
    const content = fs.readFileSync(logFile, 'utf-8');
    const lines = content.trim().split('\n').slice(-30);
    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        const text = formatLogEntry(entry);
        if (text) {
          res.write(`data: ${JSON.stringify({ type: 'log', text, timestamp: entry.timestamp })}\n\n`);
        }
      } catch {}
    }
  }

  // Send a heartbeat to confirm connection
  res.write(`data: ${JSON.stringify({ type: 'connected', pid })}\n\n`);

  // Watch for new content
  const interval = setInterval(() => {
    // Check if there's a newer log file
    const currentLogFile = findLogFile();
    if (currentLogFile && currentLogFile !== lastLogFile) {
      logFile = currentLogFile;
      lastLogFile = currentLogFile;
      lastSize = 0; // Read from beginning of new file
      res.write(`data: ${JSON.stringify({ type: 'newSession' })}\n\n`);
    }

    if (logFile && fs.existsSync(logFile)) {
      try {
        const stat = fs.statSync(logFile);
        if (stat.size > lastSize) {
          const fd = fs.openSync(logFile, 'r');
          const buffer = Buffer.alloc(stat.size - lastSize);
          fs.readSync(fd, buffer, 0, buffer.length, lastSize);
          fs.closeSync(fd);
          lastSize = stat.size;

          const newLines = buffer.toString('utf-8').trim().split('\n');
          for (const line of newLines) {
            if (!line.trim()) continue;
            try {
              const entry = JSON.parse(line);
              const text = formatLogEntry(entry);
              if (text) {
                res.write(`data: ${JSON.stringify({ type: 'log', text, timestamp: entry.timestamp })}\n\n`);
              }
            } catch {}
          }
        }
      } catch {}
    }
  }, 300);

  req.on('close', () => {
    clearInterval(interval);
  });
});

// Format a conversation log entry for display
function formatLogEntry(entry: any): string {
  const content = entry.message?.content;

  if (entry.type === 'user') {
    // User messages - could be text or tool results
    if (Array.isArray(content)) {
      const parts: string[] = [];
      for (const c of content) {
        if (c.type === 'tool_result') {
          const result = typeof c.content === 'string' ? c.content : JSON.stringify(c.content);
          parts.push(`[Result: ${result.slice(0, 150)}${result.length > 150 ? '...' : ''}]`);
        } else if (typeof c === 'string') {
          parts.push(`> ${c}`);
        }
      }
      return parts.join('\n');
    }
    return content ? `> ${content}` : '';
  }

  if (entry.type === 'assistant') {
    if (Array.isArray(content)) {
      const parts: string[] = [];
      for (const c of content) {
        if (c.type === 'text' && c.text) {
          parts.push(c.text);
        } else if (c.type === 'tool_use') {
          const input = c.input ? JSON.stringify(c.input).slice(0, 100) : '';
          parts.push(`[Tool: ${c.name}] ${input}${input.length >= 100 ? '...' : ''}`);
        }
        // Skip thinking blocks for cleaner output
      }
      return parts.join('\n');
    }
    return typeof content === 'string' ? content : '';
  }

  return '';
}

export default router;
