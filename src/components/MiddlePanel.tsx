import { useState } from 'react';
import type { Commit } from '../types';
import { CommitFeed } from './CommitFeed';
import { KanbanBoard } from './KanbanBoard';
import { RoadmapGraph } from './RoadmapGraph';
import { ProcessTerminal } from './ProcessTerminal';

interface MiddlePanelProps {
  commits: Commit[];
  commitsLoading: boolean;
}

type TabId = 'commits' | 'kanban' | 'roadmap' | 'processes';

const tabs: { id: TabId; label: string }[] = [
  { id: 'commits', label: 'Commits' },
  { id: 'kanban', label: 'Kanban' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'processes', label: 'Processes' },
];

export function MiddlePanel({ commits, commitsLoading }: MiddlePanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>('commits');

  return (
    <div className="panel middle-panel">
      <div className="tab-bar">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="tab-content">
        {activeTab === 'commits' && <CommitFeed commits={commits} loading={commitsLoading} />}
        {activeTab === 'kanban' && <KanbanBoard />}
        {activeTab === 'roadmap' && <RoadmapGraph />}
        {activeTab === 'processes' && <ProcessTerminal />}
      </div>
    </div>
  );
}
