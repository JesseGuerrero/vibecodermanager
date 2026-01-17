import type { Commit } from '../types';

interface CommitFeedProps {
  commits: Commit[];
  loading: boolean;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getInitials(name: string): string {
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
}

export function CommitFeed({ commits, loading }: CommitFeedProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Commit Feed</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {commits.length} commits
        </span>
      </div>
      <div className="panel-content">
        {loading ? (
          <div className="empty-state">
            <div className="empty-state-text">Loading commits...</div>
          </div>
        ) : commits.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">{'</>'}</div>
            <div className="empty-state-text">No commits yet</div>
            <div className="empty-state-hint">Scan for repositories to see commits</div>
          </div>
        ) : (
          <div className="commit-feed">
            {commits.map((commit, index) => (
              <div
                key={commit._id}
                className="commit-card"
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                <div className="commit-header">
                  <span className="commit-hash">{commit.hash.slice(0, 7)}</span>
                  <span className="commit-repo-badge">{commit.repoName}</span>
                </div>
                <div className="commit-message">{commit.message}</div>
                <div className="commit-meta">
                  <div className="commit-author">
                    <div className="commit-avatar">{getInitials(commit.author)}</div>
                    <span>{commit.author}</span>
                  </div>
                  <span className="commit-date">{formatDate(commit.date)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
