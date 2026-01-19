import { useState, useEffect, useCallback, useRef } from 'react';
import type { ClaudeProcess, KanbanTask } from '../types';
import { getProcesses, getTasks } from '../api';

interface LogEntry {
  text: string;
  timestamp?: string;
  type?: 'user' | 'assistant' | 'tool' | 'result';
}

function TerminalView({ session, kanbanName }: { session: ClaudeProcess; kanbanName?: string }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const terminalRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const lastActivityRef = useRef<number>(0);
  const runningStartRef = useRef<number>(0);
  const waitingStartRef = useRef<number>(0);
  const wasRunningRef = useRef<boolean>(false);

  useEffect(() => {
    // Use direct backend URL for SSE (CRA proxy doesn't handle EventSource well)
    const isDev = window.location.hostname === 'localhost';
    const baseUrl = isDev ? 'http://localhost:3001' : '';
    const url = `${baseUrl}/api/claude/processes/${session.pid}/stream?projectDir=${encodeURIComponent(session.projectDir || '')}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => setConnected(true);
    eventSource.onerror = (e) => {
      console.error('SSE error:', e);
      setConnected(false);
    };

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'connected') {
          setConnected(true);
        } else if (data.type === 'newSession') {
          setLogs([{ text: '--- New Session ---', type: 'assistant' }]);
        } else if (data.type === 'log' && data.text) {
          lastActivityRef.current = Date.now();
          // Determine message type for coloring
          let msgType: LogEntry['type'] = 'assistant';
          if (data.text.startsWith('>')) msgType = 'user';
          else if (data.text.startsWith('[Tool:')) msgType = 'tool';
          else if (data.text.startsWith('[Result:')) msgType = 'result';
          setLogs(prev => [...prev.slice(-200), { text: data.text, timestamp: data.timestamp, type: msgType }]);
        }
      } catch {}
    };

    return () => {
      eventSource.close();
    };
  }, [session.pid, session.projectDir]);

  // Check activity status every second
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const timeSinceActivity = now - lastActivityRef.current;
      const running = timeSinceActivity < 4000;

      // Detect state transitions
      if (running && !wasRunningRef.current) {
        // Just switched to Running - reset running start time
        runningStartRef.current = now;
      } else if (!running && wasRunningRef.current) {
        // Just switched to Waiting - mark when waiting started
        waitingStartRef.current = now;
      }

      wasRunningRef.current = running;
      setIsRunning(running);

      if (running) {
        // When running: show seconds since we started running
        setDisplaySeconds(Math.floor((now - runningStartRef.current) / 1000));
      } else {
        // When waiting: only update counter after 10 seconds of waiting
        const waitingTime = now - waitingStartRef.current;
        if (waitingTime >= 10000) {
          setDisplaySeconds(Math.floor(waitingTime / 1000));
        }
        // Otherwise keep the previous displaySeconds value
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  const projectName = kanbanName || (session.cwd
    ? session.cwd.split(/[/\\]/).filter(Boolean).pop() || session.pid.slice(0, 8)
    : session.projectDir
      ? session.projectDir.split('-').pop() || session.pid.slice(0, 8)
      : session.pid.slice(0, 8));

  return (
    <div className="terminal-view">
      <div className="terminal-header">
        <span className="terminal-title">{projectName}</span>
        <span className={`terminal-activity ${isRunning ? 'running' : 'waiting'}`}>
          <span className="activity-dot" />
          {isRunning ? 'Running' : 'Waiting'}
        </span>
        <span className="terminal-seconds">{displaySeconds}s</span>
        <span className="terminal-pid">{session.pid.slice(0, 8)}</span>
      </div>
      <div className="terminal-output" ref={terminalRef}>
        {logs.length === 0 ? (
          <div className="terminal-empty">Waiting for output...</div>
        ) : (
          logs.map((log, i) => (
            <div key={i} className={`terminal-line terminal-${log.type || 'assistant'}`}>
              {log.text}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ProcessTerminal() {
  const [processes, setProcesses] = useState<ClaudeProcess[]>([]);
  const [tasks, setTasks] = useState<KanbanTask[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [processData, taskData] = await Promise.all([getProcesses(), getTasks()]);
      setProcesses(processData);
      setTasks(taskData);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const getKanbanName = (proc: ClaudeProcess): string | undefined => {
    const procPath = proc.cwd || proc.projectDir;
    if (!procPath) return undefined;
    // Normalize: lowercase, forward slashes, remove trailing slash
    const normalize = (p: string) => p.replace(/\\/g, '/').toLowerCase().replace(/\/$/, '');
    const normalizedProcPath = normalize(procPath);
    // Extract the last 2-3 segments for matching (handles nested projects)
    const procSegments = normalizedProcPath.split('/').slice(-3).join('/');

    const task = tasks.find(t => {
      if (!t.repo_path) return false;
      const normalizedTaskPath = normalize(t.repo_path);
      const taskSegments = normalizedTaskPath.split('/').slice(-3).join('/');
      // Match if paths are equal or end segments match
      return normalizedProcPath === normalizedTaskPath ||
             normalizedProcPath.endsWith(taskSegments) ||
             normalizedTaskPath.endsWith(procSegments);
    });
    return task?.title;
  };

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
    <div className="terminal-container">
      {processes.map((proc) => (
        <TerminalView key={proc.pid} session={proc} kanbanName={getKanbanName(proc)} />
      ))}
    </div>
  );
}
