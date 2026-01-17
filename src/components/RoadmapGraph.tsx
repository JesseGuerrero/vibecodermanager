import { useState, useEffect, useRef, useCallback } from 'react';
import { getTasks } from '../api';
import type { KanbanTask } from '../types';

interface NodePosition {
  id: string;
  x: number;
  y: number;
}

const STATUS_COLORS = {
  'todo': '#06b6d4',      // cyan
  'in-progress': '#8b5cf6', // purple
  'done': '#10b981',      // green
};

export function RoadmapGraph() {
  const [tasks, setTasks] = useState<KanbanTask[]>([]);
  const [positions, setPositions] = useState<NodePosition[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    getTasks().then(data => {
      setTasks(data);
      // Sort by created_at for chronological layout
      const sorted = [...data].sort((a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      // Initialize positions in a grid pattern
      const cols = Math.ceil(Math.sqrt(sorted.length));
      const newPositions = sorted.map((task, i) => ({
        id: task.id,
        x: 100 + (i % cols) * 200,
        y: 80 + Math.floor(i / cols) * 120,
      }));
      setPositions(newPositions);
    });
  }, []);

  const getPosition = useCallback((id: string) => {
    return positions.find(p => p.id === id) || { x: 0, y: 0 };
  }, [positions]);

  const handleMouseDown = (e: React.MouseEvent, taskId: string) => {
    e.preventDefault();
    const pos = getPosition(taskId);
    const svg = svgRef.current;
    if (!svg) return;

    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse());

    setDragOffset({ x: svgP.x - pos.x, y: svgP.y - pos.y });
    setDragging(taskId);
    setSelectedId(taskId);
  };

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging || !svgRef.current) return;

    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse());

    setPositions(prev => prev.map(p =>
      p.id === dragging
        ? { ...p, x: svgP.x - dragOffset.x, y: svgP.y - dragOffset.y }
        : p
    ));
  }, [dragging, dragOffset]);

  const handleMouseUp = () => {
    setDragging(null);
  };

  const handleSvgClick = (e: React.MouseEvent) => {
    if (e.target === svgRef.current) {
      setSelectedId(null);
    }
  };

  const getRepoName = (path?: string) => {
    if (!path) return null;
    const parts = path.replace(/\\/g, '/').split('/');
    return parts[parts.length - 1];
  };

  // Sort tasks chronologically for drawing connections
  const sortedTasks = [...tasks].sort((a, b) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return (
    <div className="roadmap-container">
      <div className="roadmap-legend">
        <span className="legend-item"><span className="legend-dot todo"></span>To Do</span>
        <span className="legend-item"><span className="legend-dot in-progress"></span>In Progress</span>
        <span className="legend-item"><span className="legend-dot done"></span>Done</span>
      </div>
      <svg
        ref={svgRef}
        className="roadmap-svg"
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onClick={handleSvgClick}
      >
        {/* Connection lines between chronological nodes */}
        {sortedTasks.map((task, i) => {
          if (i === 0) return null;
          const prevTask = sortedTasks[i - 1];
          const from = getPosition(prevTask.id);
          const to = getPosition(task.id);
          return (
            <line
              key={`line-${task.id}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="rgba(139, 92, 246, 0.2)"
              strokeWidth="2"
              strokeDasharray="4"
            />
          );
        })}

        {/* Task nodes */}
        {tasks.map(task => {
          const pos = getPosition(task.id);
          const isSelected = selectedId === task.id;
          const color = STATUS_COLORS[task.status];
          const repoName = getRepoName(task.repo_path);

          return (
            <g
              key={task.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              onMouseDown={(e) => handleMouseDown(e, task.id)}
              style={{ cursor: dragging === task.id ? 'grabbing' : 'grab' }}
            >
              {/* Selection glow */}
              {isSelected && (
                <rect
                  x="-85"
                  y="-35"
                  width="170"
                  height="70"
                  rx="12"
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  opacity="0.5"
                />
              )}

              {/* Node background */}
              <rect
                x="-80"
                y="-30"
                width="160"
                height="60"
                rx="10"
                fill="#1e1e2e"
                stroke={color}
                strokeWidth={isSelected ? 2 : 1}
              />

              {/* Status indicator */}
              <circle
                cx="-65"
                cy="0"
                r="6"
                fill={color}
              />

              {/* Task title */}
              <text
                x="-50"
                y="-5"
                fill="#e8e8ed"
                fontSize="12"
                fontWeight="500"
              >
                {task.title.length > 14 ? task.title.slice(0, 14) + '...' : task.title}
              </text>

              {/* Repo badge */}
              {repoName && (
                <text
                  x="-50"
                  y="15"
                  fill={color}
                  fontSize="10"
                >
                  {repoName.length > 16 ? repoName.slice(0, 16) + '...' : repoName}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {tasks.length === 0 && (
        <div className="roadmap-empty">
          No tasks yet. Add tasks in the Kanban tab.
        </div>
      )}
    </div>
  );
}
