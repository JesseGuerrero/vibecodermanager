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
}

// Helper to get working directory for a PID on Windows
async function getProcessCwd(pid: string): Promise<string> {
  try {
    const { stdout } = await execAsync(
      `powershell -Command "(Get-Process -Id ${pid}).Path | Split-Path -Parent"`,
      { timeout: 5000 }
    );
    return stdout.trim();
  } catch {
    return '';
  }
}

// Helper to extract project path from command line
function extractProjectPath(cmd: string): string {
  // Look for path after "claude" command or in the command args
  const match = cmd.match(/--cwd[=\s]+["']?([^"'\s]+)["']?/) ||
                cmd.match(/cd\s+["']?([^"'\s&]+)["']?/) ||
                cmd.match(/\\([A-Za-z]:\\[^"]+?)\\?(?:\s|"|$)/);
  if (match) return match[1];

  // Try to find a path that looks like a project directory
  const pathMatch = cmd.match(/([A-Za-z]:\\[^\s"]+(?:Projects|repos|src|code)[^\s"]*)/i);
  return pathMatch ? pathMatch[1] : '';
}

// Get Claude project hash for a directory path
function getProjectHash(projectPath: string): string {
  return createHash('sha256').update(projectPath).digest('hex').slice(0, 16);
}

// Find the latest conversation log for a project
function findLatestConversationLog(projectPath: string): string | null {
  const claudeDir = path.join(os.homedir(), '.claude', 'projects');
  if (!fs.existsSync(claudeDir)) return null;

  // Try to find project by hash or by scanning directories
  const dirs = fs.readdirSync(claudeDir);
  for (const dir of dirs) {
    const convDir = path.join(claudeDir, dir, 'conversations');
    if (fs.existsSync(convDir)) {
      const files = fs.readdirSync(convDir)
        .filter(f => f.endsWith('.jsonl'))
        .map(f => ({ name: f, path: path.join(convDir, f), mtime: fs.statSync(path.join(convDir, f)).mtime }))
        .sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
      if (files.length > 0) return files[0].path;
    }
  }
  return null;
}

router.get('/processes', async (req, res) => {
  try {
    const platform = os.platform();
    let processes: ClaudeProcess[] = [];

    if (platform === 'win32') {
      // Windows: use PowerShell for better process info
      const { stdout } = await execAsync(
        `powershell -Command "Get-WmiObject Win32_Process | Where-Object { $_.CommandLine -like '*claude*' -and $_.CommandLine -notlike '*vibecodermanager*' } | Select-Object ProcessId,Name,CommandLine | ConvertTo-Csv -NoTypeInformation"`,
        { maxBuffer: 10 * 1024 * 1024 }
      );
      const lines = stdout.trim().split('\n').filter(l => l.trim());
      for (const line of lines.slice(1)) {
        const match = line.match(/"(\d+)","([^"]+)","([^"]*)"/) ||
                      line.match(/(\d+),([^,]+),(.+)/);
        if (match) {
          const [, pid, name, cmd] = match;
          const cwd = extractProjectPath(cmd);
          processes.push({ pid, name, command: cmd, cwd });
        }
      }
    } else {
      // Unix: use ps with working directory
      const { stdout } = await execAsync('ps aux | grep -i claude | grep -v grep');
      const lines = stdout.trim().split('\n').filter(l => l.trim());
      for (const line of lines) {
        const parts = line.split(/\s+/);
        if (parts.length >= 11) {
          const pid = parts[1];
          let cwd = '';
          try {
            const { stdout: cwdOut } = await execAsync(`readlink -f /proc/${pid}/cwd`);
            cwd = cwdOut.trim();
          } catch {}
          processes.push({
            pid,
            name: parts[10],
            command: parts.slice(10).join(' '),
            cwd
          });
        }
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

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  // Find Claude project directories and get the most recent conversation
  const claudeProjectsDir = path.join(os.homedir(), '.claude', 'projects');
  let logFile: string | null = null;
  let lastSize = 0;

  // Find active conversation logs
  if (fs.existsSync(claudeProjectsDir)) {
    const projects = fs.readdirSync(claudeProjectsDir);
    let latestFile: { path: string; mtime: Date } | null = null;

    for (const proj of projects) {
      const convDir = path.join(claudeProjectsDir, proj, 'conversations');
      if (fs.existsSync(convDir)) {
        const files = fs.readdirSync(convDir).filter(f => f.endsWith('.jsonl'));
        for (const file of files) {
          const filePath = path.join(convDir, file);
          const stat = fs.statSync(filePath);
          if (!latestFile || stat.mtime > latestFile.mtime) {
            latestFile = { path: filePath, mtime: stat.mtime };
          }
        }
      }
    }

    if (latestFile) {
      logFile = latestFile.path;
      lastSize = fs.statSync(logFile).size;

      // Send initial content (last 50 lines)
      const content = fs.readFileSync(logFile, 'utf-8');
      const lines = content.trim().split('\n').slice(-50);
      for (const line of lines) {
        try {
          const entry = JSON.parse(line);
          const text = formatLogEntry(entry);
          if (text) res.write(`data: ${JSON.stringify({ type: 'log', text, timestamp: entry.timestamp })}\n\n`);
        } catch {}
      }
    }
  }

  // Watch for new content
  const interval = setInterval(() => {
    if (logFile && fs.existsSync(logFile)) {
      const stat = fs.statSync(logFile);
      if (stat.size > lastSize) {
        const fd = fs.openSync(logFile, 'r');
        const buffer = Buffer.alloc(stat.size - lastSize);
        fs.readSync(fd, buffer, 0, buffer.length, lastSize);
        fs.closeSync(fd);
        lastSize = stat.size;

        const newLines = buffer.toString('utf-8').trim().split('\n');
        for (const line of newLines) {
          try {
            const entry = JSON.parse(line);
            const text = formatLogEntry(entry);
            if (text) res.write(`data: ${JSON.stringify({ type: 'log', text, timestamp: entry.timestamp })}\n\n`);
          } catch {}
        }
      }
    }
  }, 500);

  req.on('close', () => {
    clearInterval(interval);
  });
});

// Format a conversation log entry for display
function formatLogEntry(entry: any): string {
  if (entry.type === 'user') {
    return `> ${entry.message?.content || ''}`;
  } else if (entry.type === 'assistant') {
    // Extract text content from assistant messages
    const content = entry.message?.content;
    if (Array.isArray(content)) {
      const textParts = content.filter((c: any) => c.type === 'text').map((c: any) => c.text);
      return textParts.join('\n');
    }
    return typeof content === 'string' ? content : '';
  } else if (entry.type === 'tool_use') {
    return `[Tool: ${entry.name || 'unknown'}]`;
  } else if (entry.type === 'tool_result') {
    return `[Result: ${(entry.content || '').slice(0, 100)}...]`;
  }
  return '';
}

export default router;
