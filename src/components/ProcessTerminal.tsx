import { useState, useEffect, useCallback, useRef } from 'react';
import type { ClaudeProcess } from '../types';
import { getProcesses } from '../api';

interface LogEntry {
  text: string;
  timestamp?: string;
}

function TerminalView({ process }: { process: ClaudeProcess }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const terminalRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const url = `/api/claude/processes/${process.pid}/stream?projectDir=${encodeURIComponent(process.projectDir || '')}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => setConnected(true);
    eventSource.onerror = () => setConnected(false);

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'connected') {
          setConnected(true);
        } else if (data.type === 'newSession') {
          setLogs([{ text: '--- New Session ---', timestamp: new Date().toISOString() }]);
        } else if (data.type === 'log' && data.text) {
          setLogs(prev => [...prev.slice(-200), { text: data.text, timestamp: data.timestamp }]);
        }
      } catch {}
    };

    return () => {
      eventSource.close();
    };
  }, [process.pid, process.projectDir]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  const projectName = process.cwd
    ? process.cwd.split(/[/\\]/).filter(Boolean).pop() || `PID ${process.pid}`
    : process.projectDir
      ? process.projectDir.split('-').pop() || `PID ${process.pid}`
      : `PID ${process.pid}`;

  return (
    <div className="terminal-view">
      <div className="terminal-header">
        <span className="terminal-title">{projectName}</span>
        <span className={`terminal-status ${connected ? 'connected' : ''}`}>
          {connected ? 'LIVE' : 'CONNECTING'}
        </span>
        <span className="terminal-pid">PID {process.pid}</span>
      </div>
      <div className="terminal-output" ref={terminalRef}>
        {logs.length === 0 ? (
          <div className="terminal-empty">Waiting for output...</div>
        ) : (
          logs.map((log, i) => (
            <div key={i} className={`terminal-line ${log.text.startsWith('>') ? 'user-input' : ''}`}>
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
    const interval = setInterval(fetchProcesses, 10000);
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
    <div className="terminal-container">
      {processes.map((proc) => (
        <TerminalView key={proc.pid} process={proc} />
      ))}
    </div>
  );
}
