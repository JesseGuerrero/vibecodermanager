import { Router } from 'express';
import { supabase } from '../supabase';

const router = Router();

// Get all tasks
router.get('/', async (req, res) => {
  const { data, error } = await supabase
    .from('kanban_tasks')
    .select('*')
    .order('position');

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Create task
router.post('/', async (req, res) => {
  const { title, status = 'todo' } = req.body;

  const { data, error } = await supabase
    .from('kanban_tasks')
    .insert({ title, status })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Update task
router.patch('/:id', async (req, res) => {
  const { id } = req.params;
  const { title, status, position, repo_path } = req.body;

  const updates: any = {};
  if (title !== undefined) updates.title = title;
  if (status !== undefined) updates.status = status;
  if (position !== undefined) updates.position = position;
  if (repo_path !== undefined) updates.repo_path = repo_path;
  if (req.body.roadmap_x !== undefined) updates.roadmap_x = req.body.roadmap_x;
  if (req.body.roadmap_y !== undefined) updates.roadmap_y = req.body.roadmap_y;

  const { data, error } = await supabase
    .from('kanban_tasks')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Delete task
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  const { error } = await supabase
    .from('kanban_tasks')
    .delete()
    .eq('id', id);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ success: true });
});

export default router;
