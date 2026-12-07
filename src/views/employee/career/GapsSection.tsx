import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Loader2, Target } from 'lucide-react';
import type { CoachPlan } from '../../../lib/api/career';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface GapsSectionProps {
  plan: CoachPlan;
  planningGapId: string | null;
  onPlanGap: (gapId: string, skill: string) => void;
}

export const GapsSection: React.FC<GapsSectionProps> = ({
  plan,
  planningGapId,
  onPlanGap,
}) => {
  const navigate = useNavigate();
  const requirements = plan.requirements ?? [];
  const openGaps = requirements.filter((r) => r.gap > 0);
  const metSkills = requirements.filter((r) => r.gap === 0);

  return (
    <div className="space-y-5">
      <SectionCard
        title={`Skill Gaps (${openGaps.length} open)`}
        subtitle="Measured against the shared Skill Gap Engine (1–10 scale) synced with Learning Hub"
        icon={<Target size={18} />}
      >
        {openGaps.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={28} className="text-emerald-600" />}
            title="All role skill bars are met"
            description="Every required skill for your target role is currently at or above the target level."
          />
        ) : (
          <div className="space-y-3">
            {openGaps.map((req) => {
              const priority = req.gap >= 3 ? 'High' : req.gap === 2 ? 'Medium' : 'Low';
              const badgeCls =
                priority === 'High'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : priority === 'Medium'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200';
              const isBusy = planningGapId === req.gap_id;

              return (
                <div
                  key={req.skill}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">{req.skill}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}`}>
                          {priority} priority
                        </span>
                        <span className="text-xs font-semibold text-slate-600">
                          {req.current}/10 → {req.required}/10 (gap {req.gap})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{req.why}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {req.gap_id && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onPlanGap(req.gap_id!, req.skill)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-55"
                        >
                          {isBusy ? <Loader2 size={12} className="animate-spin" /> : <BookOpen size={12} />}
                          Plan this gap
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/learning-hub?skill=${encodeURIComponent(req.skill)}${
                              req.gap_id ? `&gap=${encodeURIComponent(req.gap_id)}` : ''
                            }`
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Learning Hub <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${Math.min(100, Math.round((req.current / Math.max(1, req.required)) * 100))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {metSkills.length > 0 && (
        <SectionCard
          title={`Skills at Target Bar (${metSkills.length})`}
          subtitle="Requirements already satisfied on your Skill DNA"
          icon={<CheckCircle2 size={18} />}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {metSkills.map((req) => (
              <div
                key={req.skill}
                className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 flex items-center justify-between"
              >
                <span className="font-bold text-emerald-950">{req.skill}</span>
                <span className="font-semibold text-emerald-700">
                  {req.current}/{req.required}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
};
