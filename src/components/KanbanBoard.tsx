import { useState, useEffect, useCallback } from 'react';
import type { KanbanTask } from '../types';
import { getTasks, createTask, updateTask, deleteTask } from '../api';

const columns = [
  { id: 'todo', label: 'To Do' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'done', label: 'Done' },
] as const;

export function KanbanBoard() {
  const [tasks, setTasks] = useState<KanbanTask[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [draggedTask, setDraggedTask] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchTasks = useCallback(async () => {
    try {
      const data = await getTasks();
      setTasks(data);
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const addTask = async () => {
    if (!newTaskTitle.trim()) return;
    try {
      const task = await createTask(newTaskTitle.trim());
      setTasks([...tasks, task]);
      setNewTaskTitle('');
    } catch (err) {
      console.error('Failed to create task:', err);
    }
  };

  const handleDragStart = (taskId: string) => setDraggedTask(taskId);

  const handleDrop = async (status: KanbanTask['status']) => {
    if (!draggedTask) return;
    const task = tasks.find(t => t.id === draggedTask);
    if (!task || task.status === status) {
      setDraggedTask(null);
      return;
    }

    // Optimistic update
    setTasks(tasks.map(t => t.id === draggedTask ? { ...t, status } : t));
    setDraggedTask(null);

    try {
      await updateTask(draggedTask, { status });
    } catch (err) {
      console.error('Failed to update task:', err);
      fetchTasks(); // Revert on error
    }
  };

  const handleDelete = async (id: string) => {
    // Optimistic update
    setTasks(tasks.filter(t => t.id !== id));

    try {
      await deleteTask(id);
    } catch (err) {
      console.error('Failed to delete task:', err);
      fetchTasks(); // Revert on error
    }
  };

  const handleRepoDrop = async (taskId: string, e: React.DragEvent) => {
    const repoPath = e.dataTransfer.getData('repo-path');
    if (!repoPath) return;

    // Optimistic update
    setTasks(tasks.map(t => t.id === taskId ? { ...t, repo_path: repoPath } : t));

    try {
      await updateTask(taskId, { repo_path: repoPath });
    } catch (err) {
      console.error('Failed to link repo to task:', err);
      fetchTasks();
    }
  };

  if (loading) {
    return (
      <div className="empty-state">
        <div className="empty-state-text">Loading tasks...</div>
      </div>
    );
  }

  return (
    <div className="kanban-board">
      <div className="kanban-add">
        <input
          type="text"
          className="kanban-input"
          placeholder="New task..."
          value={newTaskTitle}
          onChange={e => setNewTaskTitle(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addTask()}
        />
        <button className="kanban-add-btn" onClick={addTask}>+</button>
      </div>
      <div className="kanban-columns">
        {columns.map(col => (
          <div
            key={col.id}
            className="kanban-column"
            onDragOver={e => e.preventDefault()}
            onDrop={() => handleDrop(col.id)}
          >
            <div className="kanban-column-header">
              {col.label}
              <span className="kanban-count">{tasks.filter(t => t.status === col.id).length}</span>
            </div>
            <div className="kanban-cards">
              {tasks.filter(t => t.status === col.id).map(task => (
                <div
                  key={task.id}
                  className={`kanban-card ${task.repo_path ? 'has-repo' : ''}`}
                  draggable
                  onDragStart={() => handleDragStart(task.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.stopPropagation(); handleRepoDrop(task.id, e); }}
                >
                  <div className="kanban-card-content">
                    <span>{task.title}</span>
                    {task.repo_path && (
                      <span className="kanban-repo-badge" title={task.repo_path}>
                        {task.repo_path.split(/[\\/]/).pop()}
                      </span>
                    )}
                  </div>
                  <button className="kanban-delete" onClick={() => handleDelete(task.id)}>x</button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
