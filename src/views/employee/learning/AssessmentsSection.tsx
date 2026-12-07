import React, { useState } from 'react';
import { Award, CheckCircle2, ClipboardCheck, Loader2, RefreshCw } from 'lucide-react';
import {
  learningRecommendationAPI,
  type LearningAssessment,
  type LearningClosure,
  type LearningPlan,
} from '../../../lib/api/learning';
import { useToast } from '../../../components/ui/Toast';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface AssessmentsSectionProps {
  plans: LearningPlan[];
  assessments: LearningAssessment[];
  closures: LearningClosure[];
  busyId: string | null;
  onSubmitAssessment: (itemId: string, answers: number[]) => Promise<void>;
  onSync: (assessmentId: string) => Promise<void>;
  onRetrySync: (assessmentId: string) => Promise<void>;
}

export const AssessmentsSection: React.FC<AssessmentsSectionProps> = ({
  plans,
  assessments,
  closures,
  busyId,
  onSubmitAssessment,
  onSync,
  onRetrySync,
}) => {
  const toast = useToast();
  const [quizItemId, setQuizItemId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState('');
  const [questions, setQuestions] = useState<Array<{ id: string; prompt: string; options: string[] }>>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [loadingQuiz, setLoadingQuiz] = useState(false);

  const completedWithQuiz = plans
    .flatMap((p) => p.items)
    .filter((item) => item.status === 'Completed' && item.has_assessment);

  const startQuiz = async (itemId: string, courseId: string, title: string) => {
    setLoadingQuiz(true);
    setQuizItemId(itemId);
    setQuizTitle(title);
    try {
      const res = await learningRecommendationAPI.questions(courseId);
      setQuestions(res.questions);
      setAnswers(new Array(res.questions.length).fill(0));
    } catch (err) {
      toast.error('Could not load quiz questions', err instanceof Error ? err.message : '');
      setQuizItemId(null);
    } finally {
      setLoadingQuiz(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Available Quizzes */}
      <SectionCard
        title="Ready for Assessment"
        subtitle="Complete a course to unlock its assessment; pass & sync to verify proficiency"
        icon={<ClipboardCheck size={18} />}
      >
        {completedWithQuiz.length === 0 ? (
          <EmptyState
            title="No completed courses awaiting assessment"
            description="Mark a course item Completed in Plans to unlock its assessment."
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {completedWithQuiz.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => startQuiz(item.id, item.course_id, item.course_title || 'Course')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
              >
                <ClipboardCheck size={13} /> Take Assessment: {item.course_title}
              </button>
            ))}
          </div>
        )}

        {quizItemId && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3 text-xs">
            <p className="text-sm font-bold text-slate-900">Assessment: {quizTitle}</p>
            {loadingQuiz ? (
              <div className="flex items-center gap-2 text-slate-600">
                <Loader2 size={14} className="animate-spin" /> Loading questions…
              </div>
            ) : (
              <>
                {questions.map((q, qi) => (
                  <div key={q.id} className="space-y-1.5 bg-white rounded-lg p-3 border border-slate-200">
                    <p className="font-semibold text-slate-900">
                      {qi + 1}. {q.prompt}
                    </p>
                    <div className="space-y-1">
                      {q.options.map((opt, oi) => (
                        <label key={oi} className="flex items-center gap-2 cursor-pointer text-slate-700">
                          <input
                            type="radio"
                            name={`q-${qi}`}
                            checked={answers[qi] === oi}
                            onChange={() =>
                              setAnswers((prev) => prev.map((v, idx) => (idx === qi ? oi : v)))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === quizItemId}
                    onClick={async () => {
                      await onSubmitAssessment(quizItemId, answers);
                      setQuizItemId(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold"
                  >
                    Submit Answers
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuizItemId(null)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </SectionCard>

      {/* Assessment Results & Sync */}
      <SectionCard
        title={`Assessments & Sync Queue (${assessments.length})`}
        subtitle="Synchronize passed assessments to update Skill DNA (1–10) and close gaps"
        icon={<Award size={18} />}
      >
        {assessments.length === 0 ? (
          <EmptyState
            title="No assessment attempts yet"
            description="Your scores and synchronization statuses will appear here."
          />
        ) : (
          <div className="space-y-3">
            {assessments.map((a) => {
              const busy = busyId === a.id;
              return (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">{a.skill_name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          a.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {a.passed ? 'Passed' : 'Not passed'} ({a.assessment_score_pct}%)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        Sync: {a.sfa_sync_status}
                      </span>
                    </div>
                    <p className="text-slate-500 mt-1">
                      Before: {a.proficiency_before} →{' '}
                      {a.proficiency_verified_flag
                        ? `Verified ${a.proficiency_after}`
                        : 'Pending synchronization'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {a.passed && a.sfa_sync_status === 'Pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSync(a.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                      >
                        {busy && <Loader2 size={12} className="animate-spin" />}
                        Sync Proficiency (+60 XP)
                      </button>
                    )}
                    {a.sfa_sync_status === 'Failed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRetrySync(a.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 text-white font-semibold"
                      >
                        <RefreshCw size={12} /> Retry Sync
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Gap Closures */}
      {closures.length > 0 && (
        <SectionCard
          title={`Gap Closure Records (${closures.length})`}
          subtitle="Verified closures recorded across Career and Learning"
          icon={<CheckCircle2 size={18} />}
        >
          <ul className="divide-y divide-slate-100 text-xs">
            {closures.map((c, idx) => (
              <li key={`${c.source_gap_reference}-${idx}`} className="py-2 flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  {c.skill_name} ({c.before_level} → {c.after_level} / req {c.required_level})
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                  {c.closure_status}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
};
