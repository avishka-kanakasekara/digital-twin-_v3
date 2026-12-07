import React, { useEffect, useState } from 'react';
import {
  Bot,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  Crosshair,
  Eye,
  EyeOff,
  Map,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useEmployee } from '../../contexts/EmployeeContext';
import { useCareerPlan } from '../../hooks/career/useCareerPlan';
import { useToast } from '../../components/ui/Toast';
import { EmptyState } from '../../components/ui/EmptyState';
import { EmployeeHubShell } from './components/EmployeeHubShell';
import { OverviewSection } from './career/OverviewSection';
import { GoalSection } from './career/GoalSection';
import { GapsSection } from './career/GapsSection';
import { RoadmapSection } from './career/RoadmapSection';
import { MentorsSection } from './career/MentorsSection';
import { OpportunitiesSection } from './career/OpportunitiesSection';
import { CheckinsSection } from './career/CheckinsSection';
import { CoachChatSection } from './career/CoachChatSection';
import { ManagerSection } from './career/ManagerSection';
import type { CoachProposedAction } from '../../lib/api/career';

type TabId =
  | 'overview'
  | 'goal'
  | 'gaps'
  | 'roadmap'
  | 'mentors'
  | 'opportunities'
  | 'checkins'
  | 'coach'
  | 'manager';

const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <Crosshair size={13} /> },
  { id: 'goal', label: 'Goal', icon: <Target size={13} /> },
  { id: 'gaps', label: 'Gaps', icon: <CalendarClock size={13} /> },
  { id: 'roadmap', label: 'Roadmap', icon: <Map size={13} /> },
  { id: 'mentors', label: 'Mentors', icon: <Users size={13} /> },
  { id: 'opportunities', label: 'Opportunities', icon: <Briefcase size={13} /> },
  { id: 'checkins', label: 'Check-ins', icon: <CalendarCheck size={13} /> },
  { id: 'coach', label: 'Coach', icon: <Bot size={13} /> },
  { id: 'manager', label: 'Manager', icon: <ShieldCheck size={13} /> },
];

export const CareerCoach: React.FC = () => {
  const { currentEmployee, loading: employeeLoading } = useEmployee();
  const employeeId = currentEmployee?.id;
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<TabId>(
    TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : 'overview'
  );
  const [planningGapId, setPlanningGapId] = useState<string | null>(null);

  useEffect(() => {
    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setActiveTab(tabParam as TabId);
    }
  }, [tabParam]);

  const setTab = (id: TabId) => {
    setActiveTab(id);
    setSearchParams(id === 'overview' ? {} : { tab: id }, { replace: true });
  };

  const {
    planQuery,
    roleLibraryQuery,
    setGoal,
    abandonGoal,
    updateSettings,
    setVisibility,
    refreshMarket,
    planGap,
    addEvidence,
    reopenStep,
    rescheduleStep,
    addCheckin,
    requestIntro,
    rateMentor,
    expressInterest,
  } = useCareerPlan(employeeId);

  const plan = planQuery.data;
  const roleLibrary = roleLibraryQuery.data?.roles ?? [];
  const busy =
    setGoal.isPending ||
    abandonGoal.isPending ||
    updateSettings.isPending ||
    setVisibility.isPending ||
    addEvidence.isPending ||
    reopenStep.isPending ||
    rescheduleStep.isPending ||
    addCheckin.isPending ||
    requestIntro.isPending ||
    rateMentor.isPending ||
    expressInterest.isPending;

  const errorMessage = planQuery.isError
    ? planQuery.error instanceof Error
      ? planQuery.error.message
      : 'Could not load your career plan.'
    : null;

  const handleConfirmCoachAction = async (action: CoachProposedAction) => {
    if (action.action_type === 'create_checkin') {
      await addCheckin.mutateAsync({
        hours: Number(action.payload.hours ?? 2),
        skill: typeof action.payload.skill === 'string' ? action.payload.skill : undefined,
        note: typeof action.payload.note === 'string' ? action.payload.note : undefined,
      });
    } else if (action.action_type === 'raise_hours' && plan?.settings) {
      const next = Math.min(20, plan.settings.hours_per_week + Number(action.payload.delta_hours ?? 2));
      await updateSettings.mutateAsync({ hours_per_week: next });
    }
  };

  return (
    <EmployeeHubShell
      kicker="Career Coach"
      title={plan?.goal ? `Your path to ${plan.goal.target_role}` : 'Where do you want to go next?'}
      subtitle={
        plan?.goal
          ? `From ${plan.employee.role || 'your current role'} · target ${plan.timeline?.target_date || ''}`
          : 'Set a role goal. Career Coach builds a weighted readiness score, shared skill gaps, and a dated roadmap.'
      }
      accent="#6366f1"
      accent2="#8b5cf6"
      loading={employeeLoading || (planQuery.isLoading && !plan)}
      error={errorMessage}
      onRetry={() => planQuery.refetch()}
      actions={
        plan?.goal && (
          <button
            type="button"
            disabled={setVisibility.isPending}
            onClick={() =>
              setVisibility
                .mutateAsync(!plan.goal!.visible_to_manager)
                .then(() =>
                  toast.info(
                    plan.goal!.visible_to_manager ? 'Goal is now private' : 'Shared with manager'
                  )
                )
                .catch((e) => toast.error('Visibility update failed', e instanceof Error ? e.message : ''))
            }
            className="hub-btn"
          >
            {plan.goal.visible_to_manager ? <Eye size={13} /> : <EyeOff size={13} />}
            {plan.goal.visible_to_manager ? 'Shared with manager' : 'Private'}
          </button>
        )
      }
    >
      {!employeeId ? (
        <EmptyState
          title="Sign in to view Career Coach"
          description="Your career goals and roadmap are tied to your employee twin."
        />
      ) : !plan ? null : (
        <div className="space-y-5">
          <div
            role="tablist"
            aria-label="Career Coach sections"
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
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    selected
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {!plan.goal && activeTab !== 'goal' && activeTab !== 'manager' ? (
            <GoalSection
              employeeId={employeeId}
              plan={plan}
              roleLibrary={roleLibrary}
              busy={busy}
              onSetGoal={async (d) => {
                await setGoal.mutateAsync(d);
                toast.success('Career plan created', `Roadmap ready for ${d.target_role}.`);
                setTab('overview');
              }}
              onAbandonGoal={async (r) => {
                await abandonGoal.mutateAsync(r);
                toast.info('Goal abandoned');
              }}
              onToggleVisibility={async (v) => {
                await setVisibility.mutateAsync(v);
              }}
            />
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewSection
                  plan={plan}
                  refreshingMarket={refreshMarket.isPending}
                  onRefreshMarket={() =>
                    refreshMarket
                      .mutateAsync()
                      .then(() => toast.success('Requirements refreshed'))
                      .catch((e) => toast.error('Refresh failed', e instanceof Error ? e.message : ''))
                  }
                  onRaiseHours={(nextHours) =>
                    updateSettings
                      .mutateAsync({ hours_per_week: nextHours })
                      .then(() => toast.success(`Target pace raised to ${nextHours}h/week`))
                      .catch((e) => toast.error('Update failed', e instanceof Error ? e.message : ''))
                  }
                  onNavigateTab={(t) => setTab(t)}
                />
              )}

              {activeTab === 'goal' && (
                <GoalSection
                  employeeId={employeeId}
                  plan={plan}
                  roleLibrary={roleLibrary}
                  busy={busy}
                  onSetGoal={async (d) => {
                    await setGoal.mutateAsync(d);
                    toast.success('Career goal updated');
                  }}
                  onAbandonGoal={async (r) => {
                    await abandonGoal.mutateAsync(r);
                    toast.info('Goal abandoned');
                  }}
                  onToggleVisibility={async (v) => {
                    await setVisibility.mutateAsync(v);
                    toast.info(v ? 'Shared with manager' : 'Goal is now private');
                  }}
                />
              )}

              {activeTab === 'gaps' && (
                <GapsSection
                  plan={plan}
                  planningGapId={planningGapId}
                  onPlanGap={async (gapId, skill) => {
                    setPlanningGapId(gapId);
                    try {
                      await planGap.mutateAsync({ gapId, skill });
                      toast.success('Learning plan created', `Added courses for ${skill} in Learning Hub.`);
                    } catch (e) {
                      toast.error('Could not plan gap', e instanceof Error ? e.message : '');
                    } finally {
                      setPlanningGapId(null);
                    }
                  }}
                />
              )}

              {activeTab === 'roadmap' && (
                <RoadmapSection
                  employeeId={employeeId}
                  plan={plan}
                  busy={busy}
                  onSubmitEvidence={async (stepId, description, file) => {
                    await addEvidence.mutateAsync({ stepId, description, file });
                    toast.success('Evidence recorded (+XP)', 'Skill evidence and readiness updated.');
                  }}
                  onReopenStep={async (stepId) => {
                    await reopenStep.mutateAsync(stepId);
                    toast.info('Milestone reopened');
                  }}
                  onRescheduleStep={async (stepId, dueWindow) => {
                    await rescheduleStep.mutateAsync({ stepId, dueWindow });
                    toast.success('Milestone rescheduled');
                  }}
                />
              )}

              {activeTab === 'mentors' && (
                <MentorsSection
                  plan={plan}
                  busy={busy}
                  onRequestIntro={async (mentorId, skill) => {
                    await requestIntro.mutateAsync({ mentorId, skill });
                    toast.success('Introduction requested');
                  }}
                  onRateMentor={async (mentorId, rating, feedback) => {
                    await rateMentor.mutateAsync({ mentorId, rating, feedback });
                    toast.success('Mentoring rating saved');
                  }}
                />
              )}

              {activeTab === 'opportunities' && (
                <OpportunitiesSection
                  plan={plan}
                  busy={busy}
                  onExpressInterest={async (type, refId, title) => {
                    await expressInterest.mutateAsync({ type, refId, title });
                    toast.success('Interest recorded', `Expressed interest in ${title}.`);
                  }}
                />
              )}

              {activeTab === 'checkins' && (
                <CheckinsSection
                  plan={plan}
                  busy={busy}
                  onAddCheckin={async (data) => {
                    await addCheckin.mutateAsync(data);
                    toast.success('Check-in logged', 'Weekly pace and streak updated.');
                  }}
                />
              )}

              {activeTab === 'coach' && (
                <CoachChatSection
                  employeeId={employeeId}
                  onConfirmAction={handleConfirmCoachAction}
                />
              )}

              {activeTab === 'manager' && (
                <ManagerSection
                  employeeId={employeeId}
                  plan={plan}
                  onToggleVisibility={async (v) => {
                    await setVisibility.mutateAsync(v);
                    toast.info(v ? 'Shared with manager' : 'Goal is now private');
                  }}
                />
              )}
            </>
          )}
        </div>
      )}
    </EmployeeHubShell>
  );
};

export default CareerCoach;
