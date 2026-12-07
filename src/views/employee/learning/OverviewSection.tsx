import React from 'react';
import { ArrowRight, Award, BookOpen, CheckCircle2, Clock, Sparkles, Target } from 'lucide-react';
import type {
  ComplianceMetric,
  LearningClosure,
  LearningNextStep,
  LearningPlan,
  LearningSkillGap,
} from '../../../lib/api/learning';
import { SectionCard } from '../../../components/ui/SectionCard';
import { StatCard } from '../../../components/ui/StatCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface OverviewSectionProps {
  gaps: LearningSkillGap[];
  plans: LearningPlan[];
  closures: LearningClosure[];
  nextStep?: LearningNextStep;
  mandatory?: ComplianceMetric;
  weeklyBudgetHours: number;
  plannedHours: number;
  onNavigateTab: (tab: 'gaps' | 'plans' | 'assessments' | 'compliance' | 'schedule') => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  gaps,
  plans,
  closures,
  nextStep,
  mandatory,
  weeklyBudgetHours,
  plannedHours,
  onNavigateTab,
}) => {
  const activePlans = plans.filter((p) => p.plan_status === 'Active');

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          tone="emerald"
          label="Open Skill Gaps"
          value={gaps.length}
          hint={gaps[0] ? `Top: ${gaps[0].skill}` : 'All required levels met'}
          icon={<Target size={15} />}
          onClick={() => onNavigateTab('gaps')}
        />
        <StatCard
          tone="blue"
          label="Active Plans"
          value={activePlans.length}
          hint={activePlans[0] ? `${activePlans[0].progress_pct}% progress` : 'Generate from a gap'}
          icon={<BookOpen size={15} />}
          onClick={() => onNavigateTab('plans')}
        />
        <StatCard
          tone="amber"
          label="Weekly Hours"
          value={`${plannedHours}h / ${weeklyBudgetHours}h`}
          hint="Shared with Career Coach"
          icon={<Clock size={15} />}
          onClick={() => onNavigateTab('schedule')}
        />
        <StatCard
          tone="violet"
          label="Mandatory Compliance"
          value={`${mandatory?.verified_completed ?? 0}/${mandatory?.assigned ?? 0}`}
          hint={`${closures.length} verified gap closure(s)`}
          icon={<Award size={15} />}
          onClick={() => onNavigateTab('compliance')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard
          title="Next Best Learning Step"
          subtitle="Official proficiency updates only after a passed assessment is synchronized"
          icon={<Sparkles size={18} />}
          className="lg:col-span-6"
        >
          {!nextStep ? (
            <EmptyState
              title="No active next step"
              description="Open Skill Gaps and generate a plan to queue your next learning step."
              action={
                <button
                  type="button"
                  onClick={() => onNavigateTab('gaps')}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  Browse Skill Gaps
                </button>
              }
            />
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 font-bold text-emerald-800 uppercase text-[10px]">
                  Recommended Next
                </span>
                {nextStep.gap?.skill && (
                  <span className="font-semibold text-emerald-900">{nextStep.gap.skill}</span>
                )}
              </div>
              <p className="text-sm font-bold text-slate-900">
                {nextStep.gap?.skill ? `Focus on ${nextStep.gap.skill}` : 'Next learning action'}
              </p>
              <p className="text-slate-600">{nextStep.answer}</p>
              <button
                type="button"
                onClick={() => onNavigateTab(nextStep.source_gap_reference ? 'gaps' : 'plans')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold mt-1"
              >
                Open Skill Gaps <ArrowRight size={12} />
              </button>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title={`Verified Gap Closures (${closures.length})`}
          subtitle="Before & after skill levels confirmed by synchronized assessments"
          icon={<CheckCircle2 size={18} />}
          className="lg:col-span-6"
        >
          {closures.length === 0 ? (
            <EmptyState
              title="No verified closures yet"
              description="Complete a course, pass its assessment, and sync proficiency to record a closure."
            />
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {closures.slice(0, 5).map((c, idx) => (
                <li key={`${c.source_gap_reference}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900">{c.skill_name}</p>
                    <p className="text-slate-500">
                      Level {c.before_level} → {c.after_level} (required {c.required_level})
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                    {c.closure_status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
};
