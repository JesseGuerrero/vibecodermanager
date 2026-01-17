import { Router } from 'express';
import { Commit } from '../models/Commit';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { repoId, limit = 50 } = req.query;
    const query = repoId ? { repoId } : {};

    const commits = await Commit.find(query)
      .sort({ date: -1 })
      .limit(Number(limit));

    res.json(commits);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch commits' });
  }
});

export default router;
