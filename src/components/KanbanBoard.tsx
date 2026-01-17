import { useState } from 'react';

interface Task {
  id: string;
  title: string;
  status: 'todo' | 'in-progress' | 'done';
}

const columns = [
  { id: 'todo', label: 'To Do' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'done', label: 'Done' },
] as const;

export function KanbanBoard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [draggedTask, setDraggedTask] = useState<string | null>(null);

  const addTask = () => {
    if (!newTaskTitle.trim()) return;
    setTasks([...tasks, { id: Date.now().toString(), title: newTaskTitle, status: 'todo' }]);
    setNewTaskTitle('');
  };

  const handleDragStart = (taskId: string) => setDraggedTask(taskId);

  const handleDrop = (status: Task['status']) => {
    if (!draggedTask) return;
    setTasks(tasks.map(t => t.id === draggedTask ? { ...t, status } : t));
    setDraggedTask(null);
  };

  const deleteTask = (id: string) => setTasks(tasks.filter(t => t.id !== id));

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
                  className="kanban-card"
                  draggable
                  onDragStart={() => handleDragStart(task.id)}
                >
                  <span>{task.title}</span>
                  <button className="kanban-delete" onClick={() => deleteTask(task.id)}>x</button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
