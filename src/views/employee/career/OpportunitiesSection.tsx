import React from 'react';
import { Briefcase, CheckCircle2, Sparkles } from 'lucide-react';
import type { CoachPlan } from '../../../lib/api/career';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface OpportunitiesSectionProps {
  plan: CoachPlan;
  busy: boolean;
  onExpressInterest: (type: string, refId: string, title: string) => Promise<void>;
}

export const OpportunitiesSection: React.FC<OpportunitiesSectionProps> = ({
  plan,
  busy,
  onExpressInterest,
}) => {
  const opportunities = plan.opportunities ?? [];
  const expressed = plan.expressed_interests ?? {};

  return (
    <SectionCard
      title={`Internal Opportunities (${opportunities.length})`}
      subtitle="Open internal roles matched against your target role and Skill DNA"
      icon={<Briefcase size={18} />}
    >
      {opportunities.length === 0 ? (
        <EmptyState
          title="No matching internal roles yet"
          description="Check back as new internal roles and stretch projects are posted."
        />
      ) : (
        <div className="space-y-3">
          {opportunities.map((opp) => {
            const isInterested = Boolean(expressed[opp.role_id]);
            return (
              <div
                key={opp.role_id}
                className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900">{opp.title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                      {opp.overall_fit_pct}% fit
                    </span>
                    {opp.same_track && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                        Same track
                      </span>
                    )}
                  </div>
                  <p className="text-slate-500">
                    {opp.department || 'Organization'} · {opp.eligibility_summary}
                  </p>
                  {opp.missing_requirements.length > 0 && (
                    <p className="text-amber-700">
                      Missing: {opp.missing_requirements.slice(0, 3).join(', ')}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  {isInterested ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                      <CheckCircle2 size={13} /> Interest Expressed
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onExpressInterest('internal_role', opp.role_id, opp.title)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-55"
                    >
                      <Sparkles size={12} /> Express Interest
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
