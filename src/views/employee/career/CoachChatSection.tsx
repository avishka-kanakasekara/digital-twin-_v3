import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Bot, Check, Loader2, RefreshCw, Send, Sparkles } from 'lucide-react';
import { careerCoachAPI, type CoachProposedAction } from '../../../lib/api/career';
import { useToast } from '../../../components/ui/Toast';
import { SectionCard } from '../../../components/ui/SectionCard';

interface CoachChatSectionProps {
  employeeId: string;
  onConfirmAction: (action: CoachProposedAction) => Promise<void>;
}

interface ChatEntry {
  role: 'user' | 'assistant';
  content: string;
  grounding?: string[];
  source?: string;
  proposed_actions?: CoachProposedAction[];
}

export const CoachChatSection: React.FC<CoachChatSectionProps> = ({
  employeeId,
  onConfirmAction,
}) => {
  const toast = useToast();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatEntry[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const sendQuestion = async (question: string) => {
    const q = question.trim();
    if (!q || loading) return;
    setInput('');
    const next: ChatEntry[] = [...turns, { role: 'user', content: q }];
    setTurns(next);
    setLoading(true);
    try {
      const res = await careerCoachAPI.ask(
        employeeId,
        q,
        next.slice(-6).map((t) => ({ role: t.role, content: t.content }))
      );
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.answer,
          grounding: res.grounding,
          source: res.source || 'deterministic_fallback',
          proposed_actions: res.proposed_actions ?? [],
        },
      ]);
    } catch (err) {
      toast.error('Coach chat failed', err instanceof Error ? err.message : 'Request timed out.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (action: CoachProposedAction) => {
    setConfirmingId(action.id);
    try {
      await onConfirmAction(action);
      toast.success('Action applied', action.label);
    } catch (err) {
      toast.error('Action failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <SectionCard
      title="Career Coach Chat"
      subtitle="Grounded in your goal, gaps, roadmap, and twin skills — proposed actions require your confirmation"
      icon={<Bot size={18} />}
    >
      <div className="space-y-3">
        {turns.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs">
            <p className="font-semibold text-slate-800 mb-2 flex items-center gap-1.5">
              <Sparkles size={13} className="text-indigo-600" /> Ask your coach:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                'What should I focus on this week?',
                'Am I behind schedule and should I raise hours?',
                'Log my 2h check-in for my top gap',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuestion(q)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 text-slate-700"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {turns.map((turn, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-3.5 text-xs space-y-2 ${
                  turn.role === 'user'
                    ? 'bg-indigo-600 text-white ml-8'
                    : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4'
                }`}
              >
                <div className="prose prose-xs max-w-none">
                  <ReactMarkdown>{turn.content}</ReactMarkdown>
                </div>

                {turn.role === 'assistant' && (
                  <div className="pt-2 border-t border-slate-200/80 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {turn.source && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] uppercase">
                            Source: {turn.source}
                          </span>
                        )}
                        {(turn.grounding ?? []).map((g, gi) => (
                          <span
                            key={gi}
                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-600"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                      {idx === turns.length - 1 && turns[idx - 1]?.role === 'user' && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => sendQuestion(turns[idx - 1].content)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline"
                        >
                          <RefreshCw size={11} /> Regenerate
                        </button>
                      )}
                    </div>

                    {(turn.proposed_actions ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {turn.proposed_actions!.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            disabled={confirmingId === act.id}
                            onClick={() => handleConfirm(act)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                          >
                            {confirmingId === act.id ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              <Check size={11} />
                            )}
                            Confirm: {act.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your readiness, gaps, schedule, or mentors…"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-55"
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Ask
          </button>
        </form>
      </div>
    </SectionCard>
  );
};
