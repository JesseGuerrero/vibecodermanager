import { useState } from 'react';
import { Header } from './components/Header';
import { RepoList } from './components/RepoList';
import { MiddlePanel } from './components/MiddlePanel';
import { InfoPanel } from './components/InfoPanel';
import { useRepos } from './hooks/useRepos';
import { useCommits } from './hooks/useCommits';
import { useClaudeMd } from './hooks/useClaudeMd';

function App() {
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  const { repos, scanning, scan } = useRepos();
  const { commits, loading: commitsLoading, refetch: refetchCommits } = useCommits(selectedRepoId);
  const { deviceClaudeMd, projectClaudeMd, usage } = useClaudeMd(selectedRepoId);

  const handleScan = async () => {
    await scan();
    refetchCommits();
  };

  return (
    <div className="app">
      <Header />
      <main className="app-main">
        <RepoList
          repos={repos}
          selectedRepoId={selectedRepoId}
          onSelectRepo={setSelectedRepoId}
          onScan={handleScan}
          scanning={scanning}
        />
        <MiddlePanel commits={commits} commitsLoading={commitsLoading} />
        <InfoPanel
          deviceClaudeMd={deviceClaudeMd}
          projectClaudeMd={projectClaudeMd}
          usage={usage}
        />
      </main>
    </div>
  );
}

export default App;
