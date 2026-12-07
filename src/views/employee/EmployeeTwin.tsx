import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  Briefcase,
  Database,
  HandHeart,
  Home,
  Network,
  ShieldCheck,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useEmployee } from '../../contexts/EmployeeContext';
import { useTwinBundle } from '../../hooks/twin';
import { EmployeeHubShell } from './components/EmployeeHubShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { IdentityProfile } from './components/twin/IdentityProfile';
import { TwinCommandCenter } from './components/twin/TwinCommandCenter';
import { SkillsIntelligence } from './components/twin/SkillsIntelligence';
import { ProjectsIntelligence } from './components/twin/ProjectsIntelligence';
import { KnowledgeSources } from './components/twin/KnowledgeSources';
import { PeerRecommendations } from './components/twin/PeerRecommendations';
import { PersonalAnalytics } from './components/twin/PersonalAnalytics';
import { AskMyTwinPanel } from './components/twin/AskMyTwinPanel';
import { PrivacyCentre } from './components/twin/PrivacyCentre';

type TabId = 'home' | 'skills' | 'projects' | 'knowledge' | 'peers' | 'insights' | 'privacy';

const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'Home', icon: <Home size={14} /> },
  { id: 'skills', label: 'Skills', icon: <Network size={14} /> },
  { id: 'projects', label: 'Projects', icon: <Briefcase size={14} /> },
  { id: 'knowledge', label: 'Knowledge', icon: <Database size={14} /> },
  { id: 'peers', label: 'Peers', icon: <HandHeart size={14} /> },
  { id: 'insights', label: 'Insights', icon: <BarChart3 size={14} /> },
  { id: 'privacy', label: 'Privacy', icon: <ShieldCheck size={14} /> },
];

export const EmployeeTwin: React.FC = () => {
  const { currentEmployee, loading: employeeLoading } = useEmployee();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const initialTab: TabId = TABS.some((t) => t.id === rawTab) ? (rawTab as TabId) : 'home';
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [showAskTwin, setShowAskTwin] = useState(false);

  useEffect(() => {
    if (rawTab && TABS.some((t) => t.id === rawTab)) {
      setActiveTab(rawTab as TabId);
    }
  }, [rawTab]);

  const setTab = (id: TabId) => {
    setActiveTab(id);
    setSearchParams(id === 'home' ? {} : { tab: id }, { replace: true });
  };

  const employeeId = currentEmployee?.id;
  const bundleQuery = useTwinBundle(employeeId);

  const errorMessage = bundleQuery.isError
    ? bundleQuery.error instanceof Error
      ? bundleQuery.error.message
      : 'Could not reach the twin API.'
    : null;

  const bundle = bundleQuery.data;
  const profile = bundle?.profile.data ?? currentEmployee;
  const healthScore = bundle?.health.data?.score ?? 0;
  const game = bundle?.gamification.data;

  return (
    <EmployeeHubShell
      kicker="Personal Dashboard"
      title="Employee Digital Twin"
      subtitle="One live twin unifying Skills, Projects, Knowledge, Peers, Career, Learning, and XP."
      accent="#2563eb"
      accent2="#7c3aed"
      loading={employeeLoading || (bundleQuery.isLoading && !bundle)}
      error={errorMessage}
      onRetry={() => bundleQuery.refetch()}
      actions={
        <button
          type="button"
          onClick={() => setShowAskTwin((v) => !v)}
          className="hub-btn hub-btn--primary"
        >
          <Bot size={14} />
          {showAskTwin ? 'Hide Ask My Twin' : 'Ask My Twin'}
        </button>
      }
    >
      {!employeeId ? (
        <EmptyState
          title="No employee profile loaded"
          description="Sign in to view and manage your Digital Twin."
        />
      ) : (
        <div className="space-y-5">
          {/* 7-Tab Navigation */}
          <div
            role="tablist"
            aria-label="Personal Dashboard sections"
            className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    selected
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {showAskTwin && <AskMyTwinPanel employeeId={employeeId} />}

          {profile && activeTab === 'home' && (
            <IdentityProfile
              profile={profile}
              twinHealth={healthScore}
              level={game?.level}
              xp={game?.xp}
              streakDays={game?.streak_days}
            />
          )}

          {activeTab === 'home' && bundle && (
            <TwinCommandCenter
              employeeId={employeeId}
              bundle={bundle}
              onRetry={() => bundleQuery.refetch()}
              onNavigateTab={(t) => setTab(t)}
            />
          )}

          {activeTab === 'skills' && <SkillsIntelligence employeeId={employeeId} />}

          {activeTab === 'projects' && <ProjectsIntelligence employeeId={employeeId} />}

          {activeTab === 'knowledge' && <KnowledgeSources employeeId={employeeId} />}

          {activeTab === 'peers' && <PeerRecommendations employeeId={employeeId} />}

          {activeTab === 'insights' && (
            <div className="space-y-5">
              <PersonalAnalytics employeeId={employeeId} />
              <AskMyTwinPanel employeeId={employeeId} />
            </div>
          )}

          {activeTab === 'privacy' && <PrivacyCentre employeeId={employeeId} />}
        </div>
      )}
    </EmployeeHubShell>
  );
};
