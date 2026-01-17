import { Router } from 'express';
import { supabase } from '../supabase';
import { scanForRepos } from '../services/gitScanner';
import { parseGitLog } from '../services/gitParser';

const router = Router();

router.get('/', async (req, res) => {
  try {
    // Get repos with their latest commit date
    const { data: repos, error } = await supabase
      .from('repos')
      .select(`
        *,
        commits(date)
      `)
      .order('date', { referencedTable: 'commits', ascending: false });

    if (error) throw error;

    // Sort by latest commit date (first commit in each repo's commits array)
    const sortedRepos = repos
      .map(repo => ({
        ...repo,
        latestCommitDate: repo.commits?.[0]?.date || null,
        commits: undefined
      }))
      .sort((a, b) => {
        if (!a.latestCommitDate && !b.latestCommitDate) return 0;
        if (!a.latestCommitDate) return 1;
        if (!b.latestCommitDate) return -1;
        return new Date(b.latestCommitDate).getTime() - new Date(a.latestCommitDate).getTime();
      });

    res.json(sortedRepos);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch repos' });
  }
});

router.post('/scan', async (req, res) => {
  try {
    const scannedRepos = scanForRepos();
    const results = [];

    for (const scanned of scannedRepos) {
      // Upsert repo
      const { data: repo, error: repoError } = await supabase
        .from('repos')
        .upsert({
          path: scanned.path,
          name: scanned.name,
          claude_md_path: scanned.claudeMdPath,
          last_scanned: new Date().toISOString()
        }, { onConflict: 'path' })
        .select()
        .single();

      if (repoError) throw repoError;

      const commits = parseGitLog(scanned.path);
      for (const commit of commits) {
        await supabase
          .from('commits')
          .upsert({
            repo_id: repo.id,
            hash: commit.hash,
            author: commit.author,
            email: commit.email,
            date: commit.date,
            message: commit.message,
            repo_name: repo.name,
            repo_path: repo.path
          }, { onConflict: 'repo_id,hash' });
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
