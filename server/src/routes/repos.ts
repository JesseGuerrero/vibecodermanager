import { Router } from 'express';
import { Repo } from '../models/Repo';
import { Commit } from '../models/Commit';
import { scanForRepos } from '../services/gitScanner';
import { parseGitLog } from '../services/gitParser';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const repos = await Repo.find().sort({ name: 1 });
    res.json(repos);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch repos' });
  }
});

router.post('/scan', async (req, res) => {
  try {
    const scannedRepos = scanForRepos();
    const results = [];

    for (const scanned of scannedRepos) {
      const repo = await Repo.findOneAndUpdate(
        { path: scanned.path },
        { ...scanned, lastScanned: new Date() },
        { upsert: true, new: true }
      );

      const commits = parseGitLog(scanned.path);
      for (const commit of commits) {
        await Commit.findOneAndUpdate(
          { repoId: repo._id, hash: commit.hash },
          {
            ...commit,
            repoId: repo._id,
            repoName: repo.name,
            repoPath: repo.path
          },
          { upsert: true }
        );
      }

      results.push({ repo: repo.name, commits: commits.length });
    }

    res.json({ scanned: results.length, results });
  } catch (err) {
    console.error('Scan error:', err);
    res.status(500).json({ error: 'Failed to scan repos' });
  }
});

export default router;
