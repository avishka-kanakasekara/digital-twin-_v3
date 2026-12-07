import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Award,
  ClipboardCheck,
  Crown,
  Gift,
  History,
  ShieldAlert,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { useEmployee } from '../../contexts/EmployeeContext';
import { useGamificationHub } from '../../hooks/gamification/useGamificationHub';
import { EmployeeHubShell } from './components/EmployeeHubShell';
import { ErrorState } from '../../components/ui/ErrorState';
import { OverviewSection } from './gamification/OverviewSection';
import { HistorySection } from './gamification/HistorySection';
import { MissionsSection } from './gamification/MissionsSection';
import { AchievementsSection } from './gamification/AchievementsSection';
import { ChallengesSection } from './gamification/ChallengesSection';
import { LeaderboardSection } from './gamification/LeaderboardSection';
import { RewardsPrivacySection } from './gamification/RewardsPrivacySection';
import { ReviewSection } from './gamification/ReviewSection';
import { AdminSection } from './gamification/AdminSection';

type HubTab =
  | 'overview'
  | 'missions'
  | 'challenges'
  | 'achievements'
  | 'leaderboard'
  | 'rewards'
  | 'history'
  | 'review'
  | 'admin';

export const GamificationHub: React.FC = () => {
  const { currentEmployee } = useEmployee();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as HubTab) || 'overview';
  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [scope, setScope] = useState('company');
  const [period, setPeriod] = useState('all_time');
  const [celebration, setCelebration] = useState<string | null>(null);
  const prevLevelRef = useRef<number | null>(null);

  const role = String(currentEmployee?.access_role || currentEmployee?.role || '').toLowerCase();
  const isReviewer = ['manager', 'admin', 'hr', 'organization'].includes(role);
  const isAdmin = ['admin', 'hr'].includes(role);

  const hub = useGamificationHub(currentEmployee?.id, {
    scope,
    period,
    department: currentEmployee?.department,
    isReviewer,
    isAdmin,
  });

  const profile = hub.profileQuery.data;
  const privacy = hub.privacyQuery.data;

  // Lightweight dismissible level-up celebration (respects mute_celebrations & reduced motion)
  useEffect(() => {
    if (!profile) return;
    if (prevLevelRef.current !== null && profile.level > prevLevelRef.current) {
      if (!privacy?.mute_celebrations) {
        setCelebration(`Level Up! You reached Level ${profile.level} (${profile.title}).`);
      }
    }
    prevLevelRef.current = profile.level;
  }, [profile?.level, profile?.title, privacy?.mute_celebrations]);

  const selectTab = (tab: HubTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  if (!currentEmployee) {
    return (
      <EmployeeHubShell kicker="Gamification Hub" title="Gamification Hub" subtitle="XP ledger, missions, challenges, and rewards">
        <ErrorState title="No employee selected" message="Sign in to view your Gamification Hub." />
      </EmployeeHubShell>
    );
  }

  if (hub.profileQuery.isLoading) {
    return (
      <EmployeeHubShell kicker="Gamification Hub" title="Gamification Hub" subtitle="Loading your XP ledger and missions…">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-100" />
          ))}
        </div>
      </EmployeeHubShell>
    );
  }

  if (hub.profileQuery.isError || !profile) {
    return (
      <EmployeeHubShell kicker="Gamification Hub" title="Gamification Hub" subtitle="XP ledger, missions, challenges, and rewards">
        <ErrorState
          title="Unable to load Gamification Hub"
          message={hub.profileQuery.error instanceof Error ? hub.profileQuery.error.message : 'Backend unavailable'}
          onRetry={() => void hub.profileQuery.refetch()}
        />
      </EmployeeHubShell>
    );
  }

  const tabs: Array<{ id: HubTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Trophy size={14} /> },
    { id: 'missions', label: 'Missions', icon: <Target size={14} /> },
    { id: 'challenges', label: 'Challenges', icon: <Sparkles size={14} /> },
    { id: 'achievements', label: 'Achievements', icon: <Award size={14} /> },
    { id: 'leaderboard', label: 'Leaderboard', icon: <Crown size={14} /> },
    { id: 'rewards', label: 'Rewards & Privacy', icon: <Gift size={14} /> },
    { id: 'history', label: 'XP History', icon: <History size={14} /> },
    ...(isReviewer ? [{ id: 'review' as HubTab, label: 'Reviews', icon: <ClipboardCheck size={14} /> }] : []),
    ...(isAdmin ? [{ id: 'admin' as HubTab, label: 'Admin', icon: <ShieldAlert size={14} /> }] : []),
  ];

  const streakPayload = hub.streakQuery.data;

  return (
    <EmployeeHubShell
      kicker="Gamification Hub"
      title="Gamification Hub"
      subtitle={`Level ${profile.level} · ${profile.title} · ${(profile.total_xp_earned || 0).toLocaleString()} Lifetime XP`}
    >
      {celebration && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <span className="font-bold">🎉 {celebration}</span>
          <button
            type="button"
            aria-label="Dismiss celebration"
            onClick={() => setCelebration(null)}
            className="p-1 rounded-lg hover:bg-amber-100"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Gamification Hub sections"
        className="flex flex-wrap gap-2 mb-5"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <OverviewSection
          profile={profile}
          streak={streakPayload}
          missions={hub.missionsQuery.data?.missions || []}
          ledger={hub.ledgerQuery.data?.entries || []}
          achievements={hub.achievementsQuery.data || []}
          privacy={privacy}
          checkingIn={hub.checkinMutation.isPending}
          onDailyCheckin={async () => {
            await hub.checkinMutation.mutateAsync();
          }}
          onNavigateTab={(t) => selectTab(t as HubTab)}
        />
      )}

      {activeTab === 'missions' && (
        <MissionsSection missions={hub.missionsQuery.data?.missions || []} />
      )}

      {activeTab === 'challenges' && (
        <ChallengesSection
          employeeId={currentEmployee.id}
          challenges={hub.challengesQuery.data || []}
          onRefresh={hub.invalidateCrossModule}
        />
      )}

      {activeTab === 'achievements' && (
        <AchievementsSection achievements={hub.achievementsQuery.data || []} />
      )}

      {activeTab === 'leaderboard' && (
        <LeaderboardSection
          entries={hub.leaderboardQuery.data || []}
          scope={scope}
          period={period}
          privacy={privacy}
          sendingRecognition={hub.sendRecognitionMutation.isPending}
          onScopeChange={setScope}
          onPeriodChange={setPeriod}
          onSendRecognition={async (payload) => {
            await hub.sendRecognitionMutation.mutateAsync(payload);
          }}
        />
      )}

      {activeTab === 'rewards' && (
        <RewardsPrivacySection
          pointsBalance={profile.points_balance ?? profile.xp ?? 0}
          rewards={hub.rewardsQuery.data?.items || []}
          claimedIds={hub.rewardsQuery.data?.claimedIds || []}
          claiming={hub.claimRewardMutation.isPending}
          privacy={privacy}
          savingPrivacy={hub.updatePrivacyMutation.isPending}
          onClaimReward={async (rewardId) => {
            await hub.claimRewardMutation.mutateAsync(rewardId);
          }}
          onUpdatePrivacy={async (patch) => {
            await hub.updatePrivacyMutation.mutateAsync(patch);
          }}
        />
      )}

      {activeTab === 'history' && (
        <HistorySection entries={hub.ledgerQuery.data?.entries || []} />
      )}

      {activeTab === 'review' && isReviewer && (
        <ReviewSection
          reviews={hub.reviewsQuery.data?.reviews || []}
          verifications={hub.reviewsQuery.data?.verifications || []}
          busy={hub.reviewMutation.isPending || hub.verifyChallengeMutation.isPending}
          onReviewSubmission={async (payload) => {
            await hub.reviewMutation.mutateAsync(payload);
          }}
          onVerifyChallenge={async (payload) => {
            await hub.verifyChallengeMutation.mutateAsync(payload);
          }}
        />
      )}

      {activeTab === 'admin' && isAdmin && (
        <AdminSection
          analytics={hub.adminQuery.data?.analytics}
          flags={hub.adminQuery.data?.flags || []}
          logs={hub.adminQuery.data?.logs || []}
          busy={hub.adminAdjustXPMutation.isPending}
          onAdjustXP={async (payload) => {
            await hub.adminAdjustXPMutation.mutateAsync(payload);
          }}
        />
      )}
    </EmployeeHubShell>
  );
};
