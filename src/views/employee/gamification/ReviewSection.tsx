import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react';
import type { PendingReviewItem, PendingVerificationItem } from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface ReviewSectionProps {
  reviews: PendingReviewItem[];
  verifications: PendingVerificationItem[];
  busy: boolean;
  onReviewSubmission: (payload: { submissionId: string; approve: boolean; score?: number; feedback?: string }) => Promise<void>;
  onVerifyChallenge: (payload: { employeeId: string; challengeId: string; approve: boolean }) => Promise<void>;
}

export const ReviewSection: React.FC<ReviewSectionProps> = ({
  reviews,
  verifications,
  busy,
  onReviewSubmission,
  onVerifyChallenge,
}) => {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});

  return (
    <div className="space-y-5">
      <SectionCard
        title={`Submission Review Queue (${reviews.length})`}
        subtitle="Human-in-the-loop grading with conflict-of-interest enforcement"
        icon={<ClipboardCheck size={18} />}
      >
        {reviews.length === 0 ? (
          <EmptyState title="No submissions awaiting review" description="Manual-review submissions appear here." />
        ) : (
          <div className="space-y-3 text-xs">
            {reviews.map((sub) => (
              <div key={sub.id} className="rounded-xl border border-slate-200 p-4 space-y-2 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">
                      {sub.challenges?.title || 'Challenge'} — {sub.challenge_steps?.title || 'Step'}
                    </p>
                    <p className="text-slate-500">
                      Submitted by {sub.employees?.full_name || sub.employee_id} ·{' '}
                      {new Date(sub.submitted_at).toLocaleString()}
                    </p>
                  </div>
                  <span className="font-semibold text-blue-700">
                    Max {sub.challenge_steps?.xp_value ?? 0} XP
                  </span>
                </div>
                <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 border border-slate-100 p-3 text-[11px] text-slate-700 max-h-40 overflow-auto">
                  {sub.content}
                </pre>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="Score (80)"
                    value={scores[sub.id] ?? 80}
                    onChange={(e) => setScores((p) => ({ ...p, [sub.id]: Number(e.target.value) }))}
                    className="w-24 rounded-xl border border-slate-200 px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Feedback comment…"
                    value={feedbacks[sub.id] ?? ''}
                    onChange={(e) => setFeedbacks((p) => ({ ...p, [sub.id]: e.target.value }))}
                    className="flex-1 min-w-[180px] rounded-xl border border-slate-200 px-3 py-1.5"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onReviewSubmission({
                        submissionId: sub.id,
                        approve: true,
                        score: scores[sub.id] ?? 80,
                        feedback: feedbacks[sub.id],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                  >
                    <CheckCircle2 size={13} /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onReviewSubmission({
                        submissionId: sub.id,
                        approve: false,
                        feedback: feedbacks[sub.id] || 'Does not meet rubric criteria',
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold hover:bg-rose-700"
                  >
                    <XCircle size={13} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={`Challenge Verifications (${verifications.length})`}
        subtitle="100% completed legacy challenges awaiting verification"
        icon={<CheckCircle2 size={18} />}
      >
        {verifications.length === 0 ? (
          <EmptyState title="No pending verifications" description="All completed challenges have been verified." />
        ) : (
          <div className="space-y-2 text-xs">
            {verifications.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 bg-white"
              >
                <div>
                  <p className="font-bold text-slate-900">{v.challenges?.title || v.challenge_id}</p>
                  <p className="text-slate-500">
                    {v.employees?.full_name || v.employee_id} · +{v.challenges?.xp_reward ?? 0} XP
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onVerifyChallenge({
                        employeeId: v.employee_id,
                        challengeId: v.challenge_id,
                        approve: true,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onVerifyChallenge({
                        employeeId: v.employee_id,
                        challengeId: v.challenge_id,
                        approve: false,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
