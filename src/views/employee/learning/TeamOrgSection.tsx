import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, ShieldCheck, Users, X } from 'lucide-react';
import { learningRecommendationAPI } from '../../../lib/api/learning';
import { useToast } from '../../../components/ui/Toast';
import { SectionCard } from '../../../components/ui/SectionCard';
import { StatCard } from '../../../components/ui/StatCard';
import { ErrorState } from '../../../components/ui/ErrorState';
import { EmptyState } from '../../../components/ui/EmptyState';

interface TeamOrgSectionProps {
  mode: 'team' | 'organisation';
  employeeId: string;
  auditEntries: Array<{ id: string; action: string; detail?: string; created_at: string }>;
}

export const TeamOrgSection: React.FC<TeamOrgSectionProps> = ({
  mode,
  employeeId,
  auditEntries,
}) => {
  const toast = useToast();
  const qc = useQueryClient();
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});

  const teamQuery = useQuery({
    queryKey: ['learning', 'manager', employeeId],
    queryFn: () => learningRecommendationAPI.manager(employeeId),
    enabled: mode === 'team' && Boolean(employeeId),
  });

  const approvalsQuery = useQuery({
    queryKey: ['learning', 'manager-approvals', employeeId],
    queryFn: () => learningRecommendationAPI.getManagerApprovals(employeeId),
    enabled: mode === 'team' && Boolean(employeeId),
  });

  const orgQuery = useQuery({
    queryKey: ['learning', 'employer'],
    queryFn: () => learningRecommendationAPI.employer(),
    enabled: mode === 'organisation',
  });

  const approveMut = useMutation({
    mutationFn: ({ planId, approved, comment }: { planId: string; approved: boolean; comment?: string }) =>
      learningRecommendationAPI.approvePlan(planId, approved, comment),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning', 'manager-approvals', employeeId] });
      toast.success('Plan decision saved');
    },
    onError: (err) => toast.error('Decision failed', err instanceof Error ? err.message : ''),
  });

  if (mode === 'team') {
    if (teamQuery.isLoading) return <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />;
    if (teamQuery.isError) {
      return (
        <ErrorState
          title="Could not load team view"
          message={teamQuery.error instanceof Error ? teamQuery.error.message : 'Forbidden'}
          onRetry={() => teamQuery.refetch()}
        />
      );
    }

    const data = teamQuery.data;
    const approvals = approvalsQuery.data?.approvals ?? [];

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard tone="blue" label="Direct Reports" value={data?.team_size ?? 0} icon={<Users size={15} />} />
          <StatCard
            tone="amber"
            label="Mandatory Compliance"
            value={`${data?.mandatory_compliance?.ratio != null ? Math.round(data.mandatory_compliance.ratio * 100) : 0}%`}
            icon={<ShieldCheck size={15} />}
          />
          <StatCard
            tone="emerald"
            label="Strategic Coverage"
            value={`${data?.strategic_coverage?.ratio != null ? Math.round(data.strategic_coverage.ratio * 100) : 0}%`}
            icon={<ShieldCheck size={15} />}
          />
        </div>

        <SectionCard
          title={`Direct Report Plan Approvals (${approvals.length})`}
          subtitle="Approve or reject paid-course learning plans for your direct reports"
          icon={<Users size={18} />}
        >
          {approvals.length === 0 ? (
            <EmptyState
              title="No direct report plans awaiting review"
              description="Plans for your direct reports appear here."
            />
          ) : (
            <div className="space-y-3 text-xs">
              {approvals.map((a) => (
                <div key={a.plan_id} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {a.employee_name} · {a.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                      {a.approval_status}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentMap[a.plan_id] || ''}
                      onChange={(e) => setCommentMap((p) => ({ ...p, [a.plan_id]: e.target.value }))}
                      placeholder="Approval / rejection comment…"
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        approveMut.mutate({ planId: a.plan_id, approved: true, comment: commentMap[a.plan_id] })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      <Check size={11} /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        approveMut.mutate({ planId: a.plan_id, approved: false, comment: commentMap[a.plan_id] })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold"
                    >
                      <X size={11} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    );
  }

  if (orgQuery.isLoading) return <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />;
  if (orgQuery.isError) {
    return (
      <ErrorState
        title="Could not load organization overview"
        message={orgQuery.error instanceof Error ? orgQuery.error.message : 'Forbidden'}
        onRetry={() => orgQuery.refetch()}
      />
    );
  }
  const org = orgQuery.data;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard tone="blue" label="Verified Gains" value={org?.verified_skill_gains ?? 0} icon={<Building2 size={15} />} />
        <StatCard
          tone="emerald"
          label="Mandatory Compliance"
          value={`${org?.mandatory_compliance?.ratio != null ? Math.round(org.mandatory_compliance.ratio * 100) : 0}%`}
          icon={<Building2 size={15} />}
        />
        <StatCard
          tone="amber"
          label="Learning Hours"
          value={`${org?.learning_hours ?? 0}h`}
          icon={<Building2 size={15} />}
        />
        <StatCard
          tone="violet"
          label="Catalogue Cost (LKR)"
          value={(org?.catalogue_cost_lkr ?? 0).toLocaleString()}
          icon={<Building2 size={15} />}
        />
      </div>

      <SectionCard
        title={`Learning Audit Log (${auditEntries.length})`}
        subtitle="Plan changes, approvals, and assessment synchronizations"
        icon={<ShieldCheck size={18} />}
      >
        {auditEntries.length === 0 ? (
          <EmptyState title="No audit events yet" description="Actions on plans and assessments are recorded here." />
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {auditEntries.slice(0, 15).map((entry) => (
              <li key={entry.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold mr-2">{entry.action}</span>
                  <span className="text-slate-700">{entry.detail}</span>
                </div>
                <span className="text-slate-400 shrink-0">
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};
