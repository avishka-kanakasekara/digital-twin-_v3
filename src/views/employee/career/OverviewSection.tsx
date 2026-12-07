import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Crosshair,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { CoachPlan } from '../../../lib/api/career';
import { SectionCard } from '../../../components/ui/SectionCard';
import { StatCard } from '../../../components/ui/StatCard';
import { ProgressRing } from '../../../components/ui/ProgressRing';

interface OverviewSectionProps {
  plan: CoachPlan;
  onRefreshMarket: () => void;
  refreshingMarket: boolean;
  onRaiseHours: (nextHours: number) => void;
  onNavigateTab: (tab: 'goal' | 'gaps' | 'roadmap' | 'checkins' | 'mentors') => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  plan,
  onRefreshMarket,
  refreshingMarket,
  onRaiseHours,
  onNavigateTab,
}) => {
  const breakdown = plan.readiness_breakdown;
  const overall = breakdown?.overall_score ?? plan.readiness?.pct ?? 0;
  const timeline = plan.timeline;
  const market = plan.market;

  return (
    <div className="space-y-5">
      {timeline?.pace === 'at_risk' && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Behind schedule ({timeline.behind_hours}h behind target pace)
              </p>
              <p className="text-amber-800 mt-0.5">
                Projected finish is {timeline.projected_finish} (target {timeline.target_date}).
                {timeline.hours_per_week_needed
                  ? ` Raising pace to ${timeline.hours_per_week_needed}h/week keeps your target date.`
                  : ' Consider extending your timeline in Goal Settings.'}
              </p>
            </div>
          </div>
          {timeline.hours_per_week_needed && timeline.hours_per_week_needed <= 20 && (
            <button
              type="button"
              onClick={() => onRaiseHours(timeline.hours_per_week_needed!)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
            >
              Raise to {timeline.hours_per_week_needed}h/wk
            </button>
          )}
        </div>
      )}

      {/* Top KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          tone="violet"
          label="Readiness Score"
          value={`${overall}%`}
          hint={breakdown?.what_moved_it || `${plan.readiness?.met ?? 0}/${plan.readiness?.total ?? 0} skill bars met`}
          icon={<Crosshair size={15} />}
        />
        <StatCard
          tone="blue"
          label="Open Skill Gaps"
          value={(plan.requirements ?? []).filter((r) => r.gap > 0).length}
          hint={`${timeline?.remaining_hours ?? 0}h estimated effort`}
          icon={<TrendingUp size={15} />}
          onClick={() => onNavigateTab('gaps')}
        />
        <StatCard
          tone="emerald"
          label="Weekly Pace"
          value={`${plan.momentum?.hours_this_week ?? 0}h / ${plan.settings?.hours_per_week ?? 5}h`}
          hint={`${plan.checkin_streak?.streak_weeks ?? plan.momentum?.streak_weeks ?? 0}w check-in streak`}
          icon={<Clock size={15} />}
          onClick={() => onNavigateTab('checkins')}
        />
        <StatCard
          tone="amber"
          label="Target Date"
          value={timeline?.target_date || '—'}
          hint={`Projected: ${timeline?.projected_finish || '—'}`}
          icon={<Sparkles size={15} />}
          onClick={() => onNavigateTab('roadmap')}
        />
      </div>

      {/* Explainable Readiness Breakdown + Snapshots */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard
          title="Explainable Readiness Breakdown"
          subtitle="Weighted across Skills Fit, Learning, Projects, Experience, and Certifications"
          icon={<Crosshair size={18} />}
          className="lg:col-span-7"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 mb-4">
            <ProgressRing
              value={overall}
              size={96}
              sublabel="Readiness"
              color={overall >= 80 ? '#10b981' : overall >= 55 ? '#6366f1' : '#f59e0b'}
            />
            <div className="space-y-1 text-xs text-slate-600">
              <p className="text-sm font-bold text-slate-900">
                {plan.goal?.target_role || 'Career Target'}
              </p>
              {breakdown?.what_moved_it && (
                <p className="text-indigo-700 font-medium">{breakdown.what_moved_it}</p>
              )}
              <p>
                Skills bar: {plan.readiness?.met ?? 0} of {plan.readiness?.total ?? 0} requirements met
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {(breakdown?.components ?? []).map((comp) => (
              <div key={comp.key} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                <div className="flex items-center justify-between gap-2 font-semibold text-slate-800">
                  <span>
                    {comp.name} <span className="text-slate-400">({comp.weight}% weight)</span>
                  </span>
                  <span>
                    {comp.score}% · +{comp.weighted_points} pts
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 mt-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${Math.min(100, comp.score)}%` }}
                  />
                </div>
                <p className="text-slate-500 mt-1">{comp.explanation}</p>
              </div>
            ))}
          </div>
        </SectionCard>

        <div className="lg:col-span-5 space-y-5">
          <SectionCard
            title="Requirements Source & Freshness"
            subtitle="Transparent provenance for role skill expectations"
            icon={<Sparkles size={18} />}
            action={
              <button
                type="button"
                disabled={refreshingMarket}
                onClick={onRefreshMarket}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-55"
              >
                <RefreshCw size={12} className={refreshingMarket ? 'animate-spin' : ''} />
                Refresh
              </button>
            }
          >
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold uppercase text-[10px]">
                  {market?.source === 'library' ? 'fallback' : market?.source || 'fallback'}
                </span>
                {market?.generated_at && (
                  <span className="text-slate-400">
                    Updated {new Date(market.generated_at).toLocaleDateString()}
                  </span>
                )}
              </div>
              <p className="text-slate-600 leading-relaxed">
                {market?.summary || 'Using internal role library and deterministic fallback standards.'}
              </p>
            </div>
          </SectionCard>

          <SectionCard
            title="This Week's Actions"
            subtitle="Highest-leverage moves on your roadmap"
            icon={<ArrowRight size={18} />}
          >
            <div className="space-y-2">
              {(plan.this_week ?? []).map((act, idx) => (
                <button
                  key={`${act.kind}-${idx}`}
                  type="button"
                  onClick={() =>
                    onNavigateTab(
                      act.kind === 'checkin'
                        ? 'checkins'
                        : act.kind === 'mentor'
                          ? 'mentors'
                          : 'roadmap'
                    )
                  }
                  className="w-full text-left rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{act.title}</p>
                    <p className="text-slate-500 truncate">{act.detail}</p>
                  </div>
                  <ArrowRight size={13} className="text-indigo-600 shrink-0" />
                </button>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
};
