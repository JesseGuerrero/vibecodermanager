import type { ClaudeMd, UsageStats } from '../types';

interface InfoPanelProps {
  deviceClaudeMd: ClaudeMd | null;
  projectClaudeMd: ClaudeMd | null;
  usage: UsageStats | null;
}

function UsageBar({ title, used, limit, percentage }: {
  title: string;
  used: number;
  limit: number;
  percentage: number;
}) {
  return (
    <div className="usage-bar-container">
      <div className="usage-bar-label">
        <span className="usage-bar-title">{title}</span>
        <span className="usage-bar-value">{used} / {limit}</span>
      </div>
      <div className="usage-bar">
        <div className="usage-bar-fill" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

export function InfoPanel({ deviceClaudeMd, projectClaudeMd, usage }: InfoPanelProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Info Panel</span>
      </div>
      <div className="panel-content">
        <div className="info-section">
          <div className="info-section-header">
            <span className="icon">~</span>
            Device CLAUDE.md
          </div>
          <div className="info-section-content">
            {deviceClaudeMd?.content ? (
              <div className="claude-md-content">{deviceClaudeMd.content}</div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                No device CLAUDE.md found
              </div>
            )}
          </div>
        </div>

        <div className="info-section">
          <div className="info-section-header">
            <span className="icon">#</span>
            Project CLAUDE.md
          </div>
          <div className="info-section-content">
            {projectClaudeMd?.content ? (
              <div className="claude-md-content">{projectClaudeMd.content}</div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                Select a project to view its CLAUDE.md
              </div>
            )}
          </div>
        </div>

        <div className="info-section">
          <div className="info-section-header">
            <span className="icon">%</span>
            Usage
          </div>
          {usage ? (
            <>
              <UsageBar
                title="Session"
                used={usage.session.used}
                limit={usage.session.limit}
                percentage={usage.session.percentage}
              />
              <UsageBar
                title="Weekly"
                used={usage.weekly.used}
                limit={usage.weekly.limit}
                percentage={usage.weekly.percentage}
              />
            </>
          ) : (
            <div className="usage-bar-container">
              <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: 12 }}>
                Usage data unavailable
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
