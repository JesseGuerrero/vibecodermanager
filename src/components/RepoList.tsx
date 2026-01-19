import type { Repo } from '../types';

interface RepoListProps {
  repos: Repo[];
  selectedRepoId: string | null;
  onSelectRepo: (repoId: string | null) => void;
  onScan: () => void;
  scanning: boolean;
}

export function RepoList({ repos, selectedRepoId, onSelectRepo, onScan, scanning }: RepoListProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Projects</span>
        <button className="scan-btn" onClick={onScan} disabled={scanning}>
          {scanning ? 'Scanning...' : 'Scan'}
        </button>
      </div>
      <div className="panel-content">
        <div className="repo-list">
          <div
            className={`repo-item all-repos ${selectedRepoId === null ? 'active' : ''}`}
            onClick={() => onSelectRepo(null)}
          >
            <div className="repo-icon">*</div>
            All Repositories
          </div>
          {repos.map((repo) => (
            <div
              key={repo._id}
              className={`repo-item ${selectedRepoId === repo._id ? 'active' : ''}`}
              onClick={() => onSelectRepo(repo._id)}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('repo-path', repo.path);
                e.dataTransfer.setData('repo-name', repo.name);
              }}
            >
              <div className="repo-icon">{repo.name[0].toUpperCase()}</div>
              {repo.name}
            </div>
          ))}
        </div>
        {repos.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-text">No repositories found</div>
            <div className="empty-state-hint">Click Scan to discover repos</div>
          </div>
        )}
      </div>
    </div>
  );
}
