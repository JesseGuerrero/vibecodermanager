import { useState, useEffect, useCallback } from 'react';
import type { ClaudeProcess } from '../types';
import { getProcesses } from '../api';

export function ProcessTerminal() {
  const [processes, setProcesses] = useState<ClaudeProcess[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchProcesses = useCallback(async () => {
    try {
      const data = await getProcesses();
      setProcesses(data);
    } catch (err) {
      console.error('Failed to fetch processes:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProcesses();
    const interval = setInterval(fetchProcesses, 5000);
    return () => clearInterval(interval);
  }, [fetchProcesses]);

  if (loading) {
    return (
      <div className="empty-state">
        <div className="empty-state-text">Searching for Claude processes...</div>
      </div>
    );
  }

  if (processes.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">$_</div>
        <div className="empty-state-text">No Claude processes found</div>
        <div className="empty-state-hint">Start a Claude session to see it here</div>
      </div>
    );
  }

  return (
    <div className="process-list">
      {processes.map((proc, index) => (
        <div key={proc.pid} className="process-card" style={{ animationDelay: `${index * 0.05}s` }}>
          <div className="process-header">
            <span className="process-pid">PID {proc.pid}</span>
            <span className="process-name">{proc.name}</span>
          </div>
          <div className="process-command">{proc.command}</div>
        </div>
      ))}
      <button className="refresh-btn" onClick={fetchProcesses}>Refresh</button>
    </div>
  );
}
