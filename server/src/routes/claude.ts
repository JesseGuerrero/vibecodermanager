import { Router } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { supabase } from '../supabase';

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

    // Approximate limits (Claude doesn't expose exact limits)
    const dailyLimit = 500;
    const weeklyLimit = 3000;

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

export default router;
