import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Loader2, Play, SkipForward, XCircle } from 'lucide-react';
import type { LearningPlan } from '../../../lib/api/learning';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface PlansSectionProps {
  plans: LearningPlan[];
  busyItemId: string | null;
  onEnroll: (itemId: string) => Promise<void>;
  onTransitionItem: (itemId: string, status: string) => Promise<void>;
  onAbandonPlan: (planId: string, reason: string) => Promise<void>;
  onGoToAssessment: () => void;
}

export const PlansSection: React.FC<PlansSectionProps> = ({
  plans,
  busyItemId,
  onEnroll,
  onTransitionItem,
  onAbandonPlan,
  onGoToAssessment,
}) => {
  const [abandonId, setAbandonId] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  return (
    <SectionCard
      title={`Learning Plans (${plans.length})`}
      subtitle="Course completion alone never changes proficiency — pass and sync the assessment to verify gains"
      icon={<BookOpen size={18} />}
    >
      {plans.length === 0 ? (
        <EmptyState
          title="No learning plans yet"
          description="Generate a plan from any Skill Gap to sequence courses and unlock assessments."
        />
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => (
            <div key={plan.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900">{plan.title}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                      {plan.plan_status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {plan.total_estimated_hours}h · {plan.progress_pct}% complete · Target{' '}
                    {plan.target_completion_date?.slice(0, 10)}
                  </p>
                </div>

                {plan.plan_status === 'Active' && (
                  <button
                    type="button"
                    onClick={() => setAbandonId(abandonId === plan.id ? null : plan.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold"
                  >
                    <XCircle size={12} /> Abandon
                  </button>
                )}
              </div>

              {abandonId === plan.id && (
                <div className="rounded-xl border border-red-200 bg-red-50/60 p-3 flex flex-wrap gap-2 text-xs">
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Required reason for abandoning this plan…"
                    className="flex-1 rounded-lg border border-red-200 bg-white px-3 py-1.5"
                  />
                  <button
                    type="button"
                    disabled={!reason.trim()}
                    onClick={async () => {
                      await onAbandonPlan(plan.id, reason.trim());
                      setAbandonId(null);
                      setReason('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-55"
                  >
                    Confirm Abandon
                  </button>
                </div>
              )}

              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${Math.min(100, plan.progress_pct)}%` }}
                />
              </div>

              <div className="space-y-2">
                {plan.items.map((item) => {
                  const busy = busyItemId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900">{item.course_title}</p>
                        <p className="text-slate-500">
                          {item.status} · {item.duration_hours ?? 0}h · {item.difficulty_level || 'Core'} · Expected +
                          {item.expected_proficiency_gain}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.status === 'Recommended' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onEnroll(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold"
                          >
                            {busy ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
                            Enroll (+10 XP)
                          </button>
                        )}
                        {item.status === 'Enrolled' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onTransitionItem(item.id, 'In Progress')}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold"
                          >
                            Start
                          </button>
                        )}
                        {(item.status === 'Enrolled' || item.status === 'In Progress') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onTransitionItem(item.id, 'Completed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            <CheckCircle2 size={11} /> Complete (+30 XP)
                          </button>
                        )}
                        {item.status !== 'Completed' && item.status !== 'Skipped' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onTransitionItem(item.id, 'Skipped')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600"
                          >
                            <SkipForward size={11} /> Skip
                          </button>
                        )}
                        {item.status === 'Completed' && item.has_assessment && (
                          <button
                            type="button"
                            onClick={onGoToAssessment}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold"
                          >
                            Take / Sync Assessment
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
};
