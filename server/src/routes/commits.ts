import { Router } from 'express';
import { supabase } from '../supabase';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { repoId, limit = 50 } = req.query;

    let query = supabase
      .from('commits')
      .select('*')
      .order('date', { ascending: false })
      .limit(Number(limit));

    if (repoId) {
      query = query.eq('repo_id', repoId);
    }

    const { data: commits, error } = await query;

    if (error) throw error;
    res.json(commits);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch commits' });
  }
});

export default router;
