import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Eye, EyeOff, MessageSquare, Scale, ShieldCheck } from 'lucide-react';
import { careerCoachAPI, type CoachPlan } from '../../../lib/api/career';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../components/ui/Toast';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';

interface ManagerSectionProps {
  employeeId: string;
  plan: CoachPlan;
  onToggleVisibility: (visible: boolean) => Promise<void>;
}

export const ManagerSection: React.FC<ManagerSectionProps> = ({
  employeeId,
  plan,
  onToggleVisibility,
}) => {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const accessRole = (user?.access_role || 'employee').toLowerCase();
  const isManagerOrAdmin = ['manager', 'admin', 'organization'].includes(accessRole);
  const isHRorManager = ['hr', 'manager', 'admin', 'organization'].includes(accessRole);

  const visibleGoalsQuery = useQuery({
    queryKey: ['career', 'manager-visible'],
    queryFn: () => careerCoachAPI.getManagerVisible(),
    enabled: isManagerOrAdmin,
  });

  const biasQuery = useQuery({
    queryKey: ['career', 'hr-bias-check'],
    queryFn: () => careerCoachAPI.getBiasCheck(),
    enabled: isHRorManager,
  });

  const [commentMap, setCommentMap] = useState<Record<string, string>>({});
  const postComment = useMutation({
    mutationFn: ({ targetId, comment, endorsed }: { targetId: string; comment: string; endorsed: boolean }) =>
      careerCoachAPI.postManagerComment(targetId, comment, endorsed),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['career', 'manager-visible'] });
      toast.success('Feedback saved');
    },
    onError: (err) => {
      toast.error('Failed to post feedback', err instanceof Error ? err.message : 'Forbidden');
    },
  });

  const comments = plan.manager_comments ?? [];
  const audit = plan.audit_log ?? [];

  return (
    <div className="space-y-5">
      {/* Employee's Consent & Received Comments */}
      <SectionCard
        title="Manager Visibility & Feedback"
        subtitle="Your goal is private unless you explicitly share it with your manager"
        icon={<MessageSquare size={18} />}
        action={
          plan.goal && (
            <button
              type="button"
              onClick={() => onToggleVisibility(!plan.goal!.visible_to_manager)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {plan.goal.visible_to_manager ? <Eye size={13} /> : <EyeOff size={13} />}
              {plan.goal.visible_to_manager ? 'Shared with manager' : 'Private'}
            </button>
          )
        }
      >
        {comments.length === 0 ? (
          <EmptyState
            title="No manager comments yet"
            description="When your goal is shared, manager feedback and endorsements appear here."
          />
        ) : (
          <ul className="space-y-2.5 text-xs">
            {comments.map((c) => (
              <li key={c.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{c.manager_name || 'Manager'}</span>
                  <div className="flex items-center gap-2">
                    {c.endorsed && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                        Endorsed
                      </span>
                    )}
                    <span className="text-slate-400">
                      {new Date(c.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <p className="text-slate-700 mt-1">{c.comment}</p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {/* Manager Console (only for manager/admin) */}
      {isManagerOrAdmin && (
        <SectionCard
          title="Manager View (Consent-Based)"
          subtitle="Only employees who toggled visible_to_manager=true appear here"
          icon={<ShieldCheck size={18} />}
        >
          {visibleGoalsQuery.isLoading ? (
            <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
          ) : visibleGoalsQuery.isError ? (
            <ErrorState
              compact
              message={
                visibleGoalsQuery.error instanceof Error
                  ? visibleGoalsQuery.error.message
                  : 'Failed to load visible goals.'
              }
              onRetry={() => visibleGoalsQuery.refetch()}
            />
          ) : (visibleGoalsQuery.data?.goals ?? []).length === 0 ? (
            <EmptyState
              title="No shared employee goals"
              description="Employees' private goals are hidden by backend privacy rules."
            />
          ) : (
            <div className="space-y-3 text-xs">
              {visibleGoalsQuery.data!.goals.map((g) => (
                <div key={g.goal_id} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {g.employee_name} → {g.target_role}
                      </p>
                      <p className="text-slate-500">
                        {g.current_role || 'Employee'} · {g.steps_done}/{g.steps_total} steps ·{' '}
                        {g.gaps_count} open gap(s)
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                      {g.readiness_score}% ready
                    </span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={commentMap[g.employee_id] || ''}
                      onChange={(e) =>
                        setCommentMap((prev) => ({ ...prev, [g.employee_id]: e.target.value }))
                      }
                      placeholder="Add coaching comment…"
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={postComment.isPending || !(commentMap[g.employee_id] || '').trim()}
                      onClick={() =>
                        postComment.mutate({
                          targetId: g.employee_id,
                          comment: commentMap[g.employee_id],
                          endorsed: false,
                        })
                      }
                      className="px-3 py-1 rounded-lg border border-slate-300 bg-white font-semibold"
                    >
                      Comment
                    </button>
                    <button
                      type="button"
                      disabled={postComment.isPending || !(commentMap[g.employee_id] || '').trim()}
                      onClick={() =>
                        postComment.mutate({
                          targetId: g.employee_id,
                          comment: commentMap[g.employee_id],
                          endorsed: true,
                        })
                      }
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      Endorse
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {/* Promotion Readiness & Bias Check (HR/Manager aggregated) */}
      {isHRorManager && (
        <SectionCard
          title="Promotion Readiness & Bias Check"
          subtitle={biasQuery.data?.advisory || 'Aggregated cohort comparison — never an automatic decision'}
          icon={<Scale size={18} />}
        >
          {biasQuery.isLoading ? (
            <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
          ) : biasQuery.isError ? (
            <ErrorState
              compact
              message="Could not load promotion cohort summary."
              onRetry={() => biasQuery.refetch()}
            />
          ) : (
            <div className="space-y-3 text-xs">
              {(biasQuery.data?.flags ?? []).map((flag, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-amber-900"
                >
                  <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">{flag.cohort}</p>
                    <p>{flag.reason}</p>
                  </div>
                </div>
              ))}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(biasQuery.data?.cohorts ?? []).map((c) => (
                  <div key={c.target_role} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="font-bold text-slate-900">{c.target_role}</p>
                    <p className="text-slate-600 mt-0.5">
                      {c.count} candidate(s) · Avg {c.avg_readiness}% (range {c.min_readiness}–{c.max_readiness}%)
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* Career Audit Log */}
      <SectionCard
        title={`Privacy & Manager Access Audit Log (${audit.length})`}
        subtitle={`Recorded events for ${employeeId.slice(0, 8)}…`}
        icon={<ShieldCheck size={18} />}
      >
        {audit.length === 0 ? (
          <EmptyState
            title="No audit events yet"
            description="Visibility changes and manager views are logged here automatically."
          />
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {audit.slice(0, 15).map((item) => (
              <li key={item.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-700 mr-2">
                    {item.action}
                  </span>
                  <span className="text-slate-700">{item.detail}</span>
                </div>
                <span className="text-slate-400 shrink-0">
                  {new Date(item.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};
