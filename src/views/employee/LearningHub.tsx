import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useEmployee } from '../../contexts/EmployeeContext';
import { useLearningHub } from '../../hooks/learning/useLearningHub';
import { useToast } from '../../components/ui/Toast';
import { EmptyState } from '../../components/ui/EmptyState';
import { EmployeeHubShell } from './components/EmployeeHubShell';
import { OverviewSection } from './learning/OverviewSection';
import { GapsSection } from './learning/GapsSection';
import { PlansSection } from './learning/PlansSection';
import { AssessmentsSection } from './learning/AssessmentsSection';
import { ComplianceScheduleSection } from './learning/ComplianceScheduleSection';
import { CatalogueFeedSection } from './learning/CatalogueFeedSection';
import { TeamOrgSection } from './learning/TeamOrgSection';

type TabId =
  | 'overview'
  | 'gaps'
  | 'plans'
  | 'catalogue'
  | 'assessments'
  | 'compliance'
  | 'schedule'
  | 'team'
  | 'organisation';

export const LearningHub: React.FC = () => {
  const { user } = useAuth();
  const { currentEmployee, loading: employeeLoading } = useEmployee();
  const employeeId = currentEmployee?.id;
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const skillParam = searchParams.get('skill');
  const tabParam = searchParams.get('tab');

  const accessRole = (user?.access_role || 'employee').toLowerCase();
  const isManagerOrHR = ['manager', 'hr', 'admin', 'organization'].includes(accessRole);

  const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Sparkles size={13} /> },
    { id: 'gaps', label: 'Gaps', icon: <Target size={13} /> },
    { id: 'plans', label: 'Plans', icon: <BookOpen size={13} /> },
    { id: 'catalogue', label: 'Catalogue & Feed', icon: <ClipboardCheck size={13} /> },
    { id: 'assessments', label: 'Assessments', icon: <Award size={13} /> },
    { id: 'compliance', label: 'Compliance', icon: <ShieldCheck size={13} /> },
    { id: 'schedule', label: 'Schedule', icon: <Calendar size={13} /> },
    ...(isManagerOrHR
      ? [
          { id: 'team' as TabId, label: 'Team', icon: <Users size={13} /> },
          { id: 'organisation' as TabId, label: 'Organisation', icon: <Building2 size={13} /> },
        ]
      : []),
  ];

  const defaultTab: TabId = skillParam ? 'gaps' : 'overview';
  const [activeTab, setActiveTab] = useState<TabId>(
    TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : defaultTab
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setActiveTab(tabParam as TabId);
    } else if (skillParam) {
      setActiveTab('gaps');
    }
  }, [tabParam, skillParam]);

  const setTab = (id: TabId) => {
    setActiveTab(id);
    setSearchParams(id === 'overview' ? {} : { tab: id }, { replace: true });
  };

  const {
    gapsQuery,
    plansQuery,
    coursesQuery,
    assessmentsQuery,
    closuresQuery,
    nextQuery,
    mandatoryQuery,
    strategicQuery,
    scheduleQuery,
    feedQuery,
    auditQuery,
    generatePlan,
    abandonPlan,
    addCourseToPlan,
    enrollItem,
    transitionItem,
    submitAssessment,
    syncAssessment,
    retrySync,
    createCourse,
    recordFeedFeedback,
    addScheduleBlock,
    deleteScheduleBlock,
    updateBudget,
    refetchAll,
  } = useLearningHub(employeeId);

  const loading =
    employeeLoading ||
    (gapsQuery.isLoading && plansQuery.isLoading && Boolean(employeeId));
  const error =
    gapsQuery.isError
      ? gapsQuery.error instanceof Error
        ? gapsQuery.error.message
        : 'Could not load learning data.'
      : plansQuery.isError
        ? plansQuery.error instanceof Error
          ? plansQuery.error.message
          : 'Could not load plans.'
        : null;

  const gaps = gapsQuery.data?.gaps ?? [];
  const plans = plansQuery.data?.plans ?? [];
  const courses = coursesQuery.data?.courses ?? [];
  const assessments = assessmentsQuery.data?.assessments ?? [];
  const closures = closuresQuery.data?.closures ?? [];

  return (
    <EmployeeHubShell
      kicker="Learning Recommendation"
      title="Learning Hub"
      subtitle={
        currentEmployee
          ? `${currentEmployee.full_name} · ${currentEmployee.role}. Generate plans from shared gaps; proficiency updates only after a passed assessment is synced.`
          : 'Generate plans from shared gaps; proficiency updates only after a passed assessment is synced.'
      }
      accent="#10b981"
      accent2="#0ea5e9"
      loading={loading}
      error={error}
      onRetry={() => refetchAll()}
    >
      {!employeeId ? (
        <EmptyState
          title="Sign in to view Learning Hub"
          description="Your skill gaps, learning plans, and assessments are tied to your employee twin."
        />
      ) : (
        <div className="space-y-5">
          <div
            role="tablist"
            aria-label="Learning Hub sections"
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
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
              gaps={gaps}
              plans={plans}
              closures={closures}
              nextStep={nextQuery.data}
              mandatory={mandatoryQuery.data}
              weeklyBudgetHours={scheduleQuery.data?.weekly_budget_hours ?? 5}
              plannedHours={scheduleQuery.data?.planned_hours ?? 0}
              onNavigateTab={(t) => setTab(t)}
            />
          )}

          {activeTab === 'gaps' && (
            <GapsSection
              gaps={gaps}
              courses={courses}
              initialSkillFilter={skillParam}
              busyGapRef={busyId}
              onGeneratePlan={async (sourceGapReference, courseIds) => {
                setBusyId(sourceGapReference);
                try {
                  await generatePlan.mutateAsync({ sourceGapReference, courseIds });
                  toast.success('Learning plan generated');
                  setTab('plans');
                } catch (e) {
                  toast.error('Could not generate plan', e instanceof Error ? e.message : '');
                } finally {
                  setBusyId(null);
                }
              }}
            />
          )}

          {activeTab === 'plans' && (
            <PlansSection
              plans={plans}
              busyItemId={busyId}
              onEnroll={async (itemId) => {
                setBusyId(itemId);
                try {
                  await enrollItem.mutateAsync(itemId);
                  toast.success('Enrolled (+10 XP)');
                } catch (e) {
                  toast.error('Enroll failed', e instanceof Error ? e.message : '');
                } finally {
                  setBusyId(null);
                }
              }}
              onTransitionItem={async (itemId, status) => {
                setBusyId(itemId);
                try {
                  await transitionItem.mutateAsync({ itemId, status });
                  toast.success(
                    status === 'Completed' ? 'Course completed (+30 XP)' : `Marked ${status}`,
                    status === 'Completed'
                      ? 'Pass and sync the assessment to verify proficiency.'
                      : undefined
                  );
                } catch (e) {
                  toast.error('Update failed', e instanceof Error ? e.message : '');
                } finally {
                  setBusyId(null);
                }
              }}
              onAbandonPlan={async (planId, reason) => {
                await abandonPlan.mutateAsync({ planId, reason });
                toast.info('Plan abandoned');
              }}
              onGoToAssessment={() => setTab('assessments')}
            />
          )}

          {activeTab === 'catalogue' && (
            <CatalogueFeedSection
              employeeId={employeeId}
              courses={courses}
              plans={plans}
              feed={feedQuery.data}
              onAddToPlan={async (planId, courseId) => {
                await addCourseToPlan.mutateAsync({ planId, courseId });
                toast.success('Added course to plan');
              }}
              onFeedFeedback={async (resourceId, relevant) => {
                await recordFeedFeedback.mutateAsync({ resourceId, relevant });
                toast.info('Feedback recorded');
              }}
              onGenerateFromAssistant={async (gapRef, courseIds) => {
                await generatePlan.mutateAsync({ sourceGapReference: gapRef, courseIds });
                toast.success('Learning plan created from assistant');
                setTab('plans');
              }}
              onCreateCourse={async (body) => {
                await createCourse.mutateAsync(body);
                toast.success('Course created');
              }}
            />
          )}

          {activeTab === 'assessments' && (
            <AssessmentsSection
              plans={plans}
              assessments={assessments}
              closures={closures}
              busyId={busyId}
              onSubmitAssessment={async (itemId, answers) => {
                setBusyId(itemId);
                try {
                  const res = await submitAssessment.mutateAsync({ itemId, answers });
                  toast.success(
                    res.passed ? `Passed (${res.assessment_score_pct}%)` : `Not passed (${res.assessment_score_pct}%)`,
                    res.passed ? 'Click Sync Proficiency to update Skill DNA.' : 'Review and retry.'
                  );
                } catch (e) {
                  toast.error('Assessment failed', e instanceof Error ? e.message : '');
                } finally {
                  setBusyId(null);
                }
              }}
              onSync={async (assessmentId) => {
                setBusyId(assessmentId);
                try {
                  await syncAssessment.mutateAsync(assessmentId);
                  toast.success('Proficiency synced (+60 XP)', 'Skill DNA, Career readiness, and timeline updated.');
                } catch (e) {
                  toast.error('Sync failed', e instanceof Error ? e.message : '');
                } finally {
                  setBusyId(null);
                }
              }}
              onRetrySync={async (assessmentId) => {
                setBusyId(assessmentId);
                try {
                  await retrySync.mutateAsync(assessmentId);
                  toast.success('Retry succeeded');
                } catch (e) {
                  toast.error('Retry failed', e instanceof Error ? e.message : '');
                } finally {
                  setBusyId(null);
                }
              }}
            />
          )}

          {(activeTab === 'compliance' || activeTab === 'schedule') && (
            <ComplianceScheduleSection
              mode={activeTab}
              mandatory={mandatoryQuery.data}
              strategic={strategicQuery.data}
              schedule={scheduleQuery.data}
              onUpdateBudget={async (hours) => {
                await updateBudget.mutateAsync(hours);
                toast.success(`Weekly budget set to ${hours}h/week (synced with Career Coach)`);
              }}
              onAddBlock={async (body) => {
                await addScheduleBlock.mutateAsync(body);
                toast.success('Study block added');
              }}
              onDeleteBlock={async (id) => {
                await deleteScheduleBlock.mutateAsync(id);
                toast.info('Block removed');
              }}
            />
          )}

          {(activeTab === 'team' || activeTab === 'organisation') && isManagerOrHR && (
            <TeamOrgSection
              mode={activeTab}
              employeeId={employeeId}
              auditEntries={auditQuery.data?.audit ?? []}
            />
          )}
        </div>
      )}
    </EmployeeHubShell>
  );
};
