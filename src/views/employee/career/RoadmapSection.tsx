import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { careerCoachAPI, type CoachPlan } from '../../../lib/api/career';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface RoadmapSectionProps {
  employeeId: string;
  plan: CoachPlan;
  busy: boolean;
  onSubmitEvidence: (stepId: string, description: string, file?: File | null) => Promise<void>;
  onReopenStep: (stepId: string) => Promise<void>;
  onRescheduleStep: (stepId: string, dueWindow: string) => Promise<void>;
}

export const RoadmapSection: React.FC<RoadmapSectionProps> = ({
  employeeId,
  plan,
  busy,
  onSubmitEvidence,
  onReopenStep,
  onRescheduleStep,
}) => {
  const navigate = useNavigate();
  const milestones = plan.milestones ?? [];
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [newDate, setNewDate] = useState('');

  const [aiSuggestions, setAiSuggestions] = useState<{
    source: string;
    steps: Array<{ title: string; description: string; estimated_hours: number; phase: string }>;
  } | null>(null);
  const [regenLoading, setRegenLoading] = useState(false);

  const handleRegenerate = async () => {
    setRegenLoading(true);
    try {
      const res = await careerCoachAPI.regenerateRoadmap(employeeId);
      setAiSuggestions(res);
    } finally {
      setRegenLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionCard
        title="Dated Roadmap & Milestones"
        subtitle="Learn → Apply → Prove for each open skill gap; evidence updates skills_service and awards XP once"
        icon={<Calendar size={18} />}
        action={
          <button
            type="button"
            disabled={regenLoading}
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {regenLoading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            Regenerate AI Suggestions
          </button>
        }
      >
        {aiSuggestions && aiSuggestions.steps.length > 0 && (
          <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-indigo-950">Suggested Next Steps</span>
              <span className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-[10px] font-bold uppercase text-indigo-700">
                Source: {aiSuggestions.source}
              </span>
            </div>
            <ul className="space-y-1.5">
              {aiSuggestions.steps.map((s, idx) => (
                <li key={idx} className="bg-white rounded-lg px-3 py-2 border border-indigo-100">
                  <p className="font-bold text-slate-900">
                    [{s.phase.toUpperCase()}] {s.title} ({s.estimated_hours}h)
                  </p>
                  <p className="text-slate-600">{s.description}</p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {milestones.length === 0 ? (
          <EmptyState
            title="No milestones yet"
            description="Set a career goal to generate dated milestones."
          />
        ) : (
          <div className="space-y-4">
            {milestones.map((ms) => (
              <div key={ms.skill} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {ms.skill} ({ms.current}/10 → {ms.required}/10)
                    </h3>
                    <p className="text-xs text-slate-500">{ms.why}</p>
                  </div>
                  {ms.learning?.plan_id && (
                    <button
                      type="button"
                      onClick={() => navigate(`/learning-hub?plan=${encodeURIComponent(ms.learning.plan_id!)}`)}
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Learning Plan: {ms.learning.progress_pct}%
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {ms.phases.map((phase) => {
                    const done = phase.status === 'achieved';
                    const isEvidenceOpen = activeStepId === phase.id;
                    const isRescheduleOpen = rescheduleId === phase.id;

                    return (
                      <div
                        key={phase.id}
                        className={`rounded-xl border p-3 text-xs space-y-2 ${
                          done ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            {done ? (
                              <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Circle size={15} className="text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900">
                                [{phase.phase.toUpperCase()}] {phase.title}
                              </p>
                              <p className="text-slate-600">{phase.detail}</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                Due {phase.due || 'TBD'} · {phase.hours}h
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {!done && phase.phase === 'apply' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveStepId(isEvidenceOpen ? null : phase.id);
                                  setEvidenceText('');
                                  setEvidenceFile(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                              >
                                <Upload size={11} /> Submit Evidence
                              </button>
                            )}
                            {!done && phase.phase === 'learn' && (
                              <button
                                type="button"
                                onClick={() => navigate(`/learning-hub?skill=${encodeURIComponent(ms.skill)}`)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                              >
                                Open Learning
                              </button>
                            )}
                            {!done && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRescheduleId(isRescheduleOpen ? null : phase.id);
                                  setNewDate(phase.due || '');
                                }}
                                className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold"
                              >
                                Reschedule
                              </button>
                            )}
                            {done && phase.phase !== 'prove' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onReopenStep(phase.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700"
                              >
                                <RotateCcw size={11} /> Reopen
                              </button>
                            )}
                          </div>
                        </div>

                        {isEvidenceOpen && (
                          <div className="pt-2 border-t border-slate-200 space-y-2">
                            <textarea
                              rows={2}
                              value={evidenceText}
                              onChange={(e) => setEvidenceText(e.target.value)}
                              placeholder="Describe what you built, shipped, or delivered (min 20 chars or attach a file)…"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <input
                                type="file"
                                onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                                className="text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={busy || (evidenceText.trim().length < 20 && !evidenceFile)}
                                onClick={async () => {
                                  await onSubmitEvidence(phase.id, evidenceText, evidenceFile);
                                  setActiveStepId(null);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold disabled:opacity-55"
                              >
                                {busy && <Loader2 size={12} className="animate-spin" />}
                                Complete Milestone (+XP)
                              </button>
                            </div>
                          </div>
                        )}

                        {isRescheduleOpen && (
                          <div className="pt-2 border-t border-slate-200 flex items-center gap-2">
                            <input
                              type="date"
                              value={newDate}
                              onChange={(e) => setNewDate(e.target.value)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy || !newDate}
                              onClick={async () => {
                                await onRescheduleStep(phase.id, newDate);
                                setRescheduleId(null);
                              }}
                              className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold"
                            >
                              Save Date
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
