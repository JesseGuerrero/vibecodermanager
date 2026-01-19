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

interface ClaudeSession {
  id: string;
  projectName: string;
  projectDir: string;
  logFile: string;
  lastActive: string;
}

// Find active Claude Code sessions by looking at recently modified JSONL files
function findActiveSessions(): ClaudeSession[] {
  const projectsPath = path.join(os.homedir(), '.claude', 'projects');
  if (!fs.existsSync(projectsPath)) return [];

  const sessions: ClaudeSession[] = [];
  const now = Date.now();
  const oneHourAgo = now - 60 * 60 * 1000;

  const projectDirs = fs.readdirSync(projectsPath)
    .map(name => ({ name, fullPath: path.join(projectsPath, name) }))
    .filter(p => fs.statSync(p.fullPath).isDirectory());

  for (const project of projectDirs) {
    try {
      const files = fs.readdirSync(project.fullPath)
        .filter(f => f.endsWith('.jsonl') && !f.startsWith('agent-'))
        .map(f => {
          const filePath = path.join(project.fullPath, f);
          const stat = fs.statSync(filePath);
          return { name: f, path: filePath, mtime: stat.mtime };
        })
        .filter(f => f.mtime.getTime() > oneHourAgo)
        .sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

      if (files.length > 0) {
        const latestFile = files[0];
        const projectName = project.name.split('-').slice(-1)[0] || project.name;
        sessions.push({
          id: latestFile.name.replace('.jsonl', ''),
          projectName,
          projectDir: project.name,
          logFile: latestFile.path,
          lastActive: latestFile.mtime.toISOString()
        });
      }
    } catch {}
  }

  return sessions.sort((a, b) => new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime());
}

// Convert project dir name back to actual path by finding existing path
function projectDirToPath(projectDir: string): string {
  // Replace C-- with C:/ (drive letter pattern)
  const withDrive = projectDir.replace(/^([A-Z])--/, '$1:/');
  const segments = withDrive.split('-');

  // Try to reconstruct the path by checking what exists
  let currentPath = segments[0]; // Start with drive like "C:/"
  for (let i = 1; i < segments.length; i++) {
    const withSlash = currentPath + '/' + segments[i];
    const withHyphen = currentPath + '-' + segments[i];
    // Prefer hyphenated folder names if they exist, otherwise use slash
    if (fs.existsSync(withHyphen)) {
      currentPath = withHyphen;
    } else {
      currentPath = withSlash;
    }
  }
  return currentPath;
}

router.get('/processes', async (req, res) => {
  try {
    const sessions = findActiveSessions();
    // Return in the format expected by frontend
    const processes = sessions.map(s => ({
      pid: s.id,
      name: 'claude-code',
      command: s.logFile,
      cwd: projectDirToPath(s.projectDir),
      projectDir: s.projectDir
    }));
    res.json(processes);
  } catch (err) {
    res.json([]);
  }
});

// SSE endpoint to stream conversation logs for a session
router.get('/processes/:sessionId/stream', async (req, res) => {
  const { sessionId } = req.params;
  const projectDir = req.query.projectDir as string;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
  res.flushHeaders();

  // Helper to send SSE with explicit flush
  const sendSSE = (data: object) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
    if (typeof (res as any).flush === 'function') {
      (res as any).flush();
    }
  };

  // Build the log file path directly
  const logFile = projectDir
    ? path.join(os.homedir(), '.claude', 'projects', projectDir, `${sessionId}.jsonl`)
    : null;

  let lastSize = 0;

  if (logFile && fs.existsSync(logFile)) {
    lastSize = fs.statSync(logFile).size;

    // Send initial content (last 50 lines)
    const content = fs.readFileSync(logFile, 'utf-8');
    const lines = content.trim().split('\n').slice(-50);
    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        const text = formatLogEntry(entry);
        if (text) {
          sendSSE({ type: 'log', text, timestamp: entry.timestamp });
        }
      } catch {}
    }
  }

  // Send connection confirmation
  sendSSE({ type: 'connected', sessionId });

  // Send heartbeat every 15s to keep connection alive
  const heartbeat = setInterval(() => {
    res.write(`:heartbeat\n\n`);
  }, 15000);

  // Watch for new content
  const interval = setInterval(() => {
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
                sendSSE({ type: 'log', text, timestamp: entry.timestamp });
              }
            } catch {}
          }
        }
      } catch {}
    }
  }, 300);

  req.on('close', () => {
    clearInterval(interval);
    clearInterval(heartbeat);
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
