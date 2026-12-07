import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  Loader2,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import {
  gamificationAPI,
  type Challenge,
  type ChallengeDetail,
  type HintResponse,
  type StepEvaluationResponse,
} from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useToast } from '../../../components/ui/Toast';

interface ChallengesSectionProps {
  employeeId: string;
  challenges: Challenge[];
  onRefresh: () => Promise<void>;
}

export const ChallengesSection: React.FC<ChallengesSectionProps> = ({
  employeeId,
  challenges,
  onRefresh,
}) => {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ChallengeDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [storagePath, setStoragePath] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastEval, setLastEval] = useState<StepEvaluationResponse | null>(null);
  const [hint, setHint] = useState<HintResponse | null>(null);
  const [hintStepConfirm, setHintStepConfirm] = useState<string | null>(null);

  const openChallenge = async (challengeId: string) => {
    setSelectedId(challengeId);
    setLoadingDetail(true);
    setLastEval(null);
    setHint(null);
    try {
      const d = await gamificationAPI.getChallengeDetail(employeeId, challengeId);
      setDetail(d);
      const firstOpen = d.steps.find((s) => s.status !== 'passed') || d.steps[0];
      setActiveStepId(firstOpen ? firstOpen.id : null);
    } catch (err) {
      toast.error('Could not load challenge', err instanceof Error ? err.message : '');
      setSelectedId(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const res = await gamificationAPI.uploadSubmission(employeeId, file);
      setStoragePath(res.storage_path);
      setContent((prev) => (prev ? `${prev}\n\n[Uploaded: ${res.filename}]\n${res.content}` : res.content));
      toast.success('File uploaded', res.filename);
    } catch (err) {
      toast.error('Upload rejected', err instanceof Error ? err.message : '');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitStep = async (stepId: string) => {
    if (!selectedId || !content.trim()) {
      toast.error('Evidence required', 'Provide submission notes, a link, or upload a file.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await gamificationAPI.submitStep(employeeId, selectedId, stepId, content, storagePath);
      setLastEval(res);
      setContent('');
      setStoragePath(undefined);
      await openChallenge(selectedId);
      await onRefresh();
      toast.success(
        res.passed ? 'Step passed!' : res.status === 'manual_review' ? 'Sent for human review' : 'Evaluated',
        res.passed ? `+${res.xp_awarded} XP` : res.feedback
      );
    } catch (err) {
      toast.error('Submission failed', err instanceof Error ? err.message : '');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestHint = async (stepId: string) => {
    if (!selectedId) return;
    try {
      const nextLvl = hint ? Math.min(3, hint.hint_level + 1) : 1;
      const res = await gamificationAPI.getHint(employeeId, selectedId, stepId, nextLvl);
      setHint(res);
      setHintStepConfirm(null);
    } catch (err) {
      toast.error('Could not load hint', err instanceof Error ? err.message : '');
    }
  };

  return (
    <div className="space-y-5">
      <SectionCard
        title={`Challenges (${challenges.length})`}
        subtitle="AI-evaluated with rubric and human review fallback; linked skill evidence updates after approval"
        icon={<Target size={18} />}
      >
        {challenges.length === 0 ? (
          <EmptyState title="No active challenges" description="Check back soon or ask your admin to publish challenges." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {challenges.map((ch) => (
              <div
                key={ch.id}
                className={`rounded-2xl border p-4 text-xs space-y-2 transition ${
                  selectedId === ch.id ? 'border-blue-400 bg-blue-50/30' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px] uppercase">
                    {ch.type} · {ch.difficulty}
                  </span>
                  <span className="font-bold text-emerald-700">+{ch.xp_reward} XP</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  {ch.bonus_badge || '🎯'} {ch.title}
                </h3>
                <p className="text-slate-600 line-clamp-2">{ch.description}</p>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-slate-500">Progress: {ch.progress ?? 0}%</span>
                  <button
                    type="button"
                    onClick={() => void openChallenge(ch.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800"
                  >
                    {ch.completed ? 'View' : 'Open'} <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {selectedId && (
        <SectionCard
          title={detail?.challenge.title || 'Challenge Detail'}
          subtitle={detail?.challenge.description || 'Loading steps…'}
          icon={<Sparkles size={18} />}
        >
          {loadingDetail || !detail ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
              <Loader2 size={14} className="animate-spin" /> Loading challenge steps…
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              {detail.steps.map((step) => {
                const isActive = activeStepId === step.id;
                const passed = step.status === 'passed';
                return (
                  <div
                    key={step.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      passed ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveStepId(step.id)}
                        className="text-left font-bold text-sm text-slate-900 flex items-center gap-1.5"
                      >
                        {passed && <CheckCircle2 size={15} className="text-emerald-600" />}
                        Step {step.step_order}: {step.title}
                      </button>
                      <span className="font-semibold text-slate-600">
                        {step.xp_value} XP · {step.status || 'not_started'}
                      </span>
                    </div>
                    <p className="text-slate-600">{step.instructions}</p>
                    <p className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                      <strong>Rubric:</strong> {step.evaluation_rubric}
                    </p>

                    {isActive && !passed && (
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold cursor-pointer hover:bg-slate-50">
                            <Upload size={13} />
                            {uploading ? 'Uploading…' : 'Attach Evidence File'}
                            <input
                              type="file"
                              className="hidden"
                              disabled={uploading}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleFileUpload(file);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setHintStepConfirm(step.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 font-semibold"
                          >
                            <HelpCircle size={13} /> Use Hint (-XP penalty)
                          </button>
                        </div>

                        {hintStepConfirm === step.id && (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-amber-900 font-medium">
                              <AlertCircle size={14} /> Using a hint reduces step bonus XP (typically -15 to -40 XP). Continue?
                            </span>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setHintStepConfirm(null)}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRequestHint(step.id)}
                                className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold"
                              >
                                Confirm Hint
                              </button>
                            </div>
                          </div>
                        )}

                        {hint && (
                          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-blue-900">
                            <p className="font-bold">Hint Level {hint.hint_level} (-{hint.xp_penalty} XP penalty):</p>
                            <p className="mt-1">{hint.hint}</p>
                          </div>
                        )}

                        <textarea
                          rows={3}
                          placeholder="Paste evidence link, summary, or code…"
                          value={content}
                          onChange={(e) => setContent(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 p-3 text-xs"
                        />

                        <button
                          type="button"
                          disabled={submitting || !content.trim()}
                          onClick={() => void handleSubmitStep(step.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50"
                        >
                          {submitting ? 'Evaluating…' : 'Submit for Evaluation'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {lastEval && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                  <p className="font-bold text-slate-900">
                    Evaluation ({lastEval.status}): Score {lastEval.ai_score}% ·{' '}
                    {lastEval.passed ? `Passed (+${lastEval.xp_awarded} XP)` : 'Needs revision or human review'}
                  </p>
                  <p className="text-slate-600">{lastEval.feedback}</p>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
};
