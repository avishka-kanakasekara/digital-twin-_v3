import React, { useState } from 'react';
import { Bot, Loader2, Send, Shield, Sparkles } from 'lucide-react';
import { twinAPI, type TwinChatCitation } from '../../../../lib/api/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';

interface AskMyTwinPanelProps {
  employeeId: string;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  citations?: TwinChatCitation[];
  redacted?: string[];
}

export const AskMyTwinPanel: React.FC<AskMyTwinPanelProps> = ({ employeeId }) => {
  const toast = useToast();
  const [mode, setMode] = useState<'self' | 'colleague'>('self');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || loading) return;
    setInput('');
    const nextTurns: ChatTurn[] = [...turns, { role: 'user', content: q }];
    setTurns(nextTurns);
    setLoading(true);
    try {
      const res = await twinAPI.askTwin(
        employeeId,
        q,
        nextTurns.slice(-8).map((t) => ({ role: t.role, content: t.content })),
        mode
      );
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.response,
          citations: res.citations,
          redacted: res.redacted_fields,
        },
      ]);
    } catch (err) {
      toast.error('Ask My Twin failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SectionCard
      title="Ask My Twin"
      subtitle="Grounded in your live twin bundle with explicit citations and privacy enforcement"
      icon={<Bot size={18} />}
      action={
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('self')}
            className={`px-2.5 py-1 rounded-lg font-semibold ${
              mode === 'self' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Self Mode
          </button>
          <button
            type="button"
            onClick={() => setMode('colleague')}
            className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 ${
              mode === 'colleague' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Shield size={11} /> Colleague View
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {turns.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600">
            <p className="font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
              <Sparkles size={13} className="text-blue-600" /> Try asking:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                'What are my strongest verified skills?',
                'Summarize my active projects and readiness',
                'What is my phone number and career goal?',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setInput(prompt)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-slate-700"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {turns.map((turn, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-3 text-xs ${
                  turn.role === 'user'
                    ? 'bg-blue-600 text-white ml-8'
                    : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4'
                }`}
              >
                <p className="whitespace-pre-wrap leading-relaxed">{turn.content}</p>
                {turn.citations && turn.citations.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-200/80 flex flex-wrap gap-1.5">
                    {turn.citations.map((c, ci) => (
                      <span
                        key={`${c.label}-${ci}`}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-700"
                      >
                        [{c.type}] {c.label}
                        {c.detail ? ` · ${c.detail}` : ''}
                      </span>
                    ))}
                  </div>
                )}
                {turn.redacted && turn.redacted.length > 0 && mode === 'colleague' && (
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    Protected fields not shared in Colleague View: {turn.redacted.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAsk} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              mode === 'colleague'
                ? 'Test what a colleague can ask your twin…'
                : 'Ask your Digital Twin anything…'
            }
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-55"
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Ask
          </button>
        </form>
      </div>
    </SectionCard>
  );
};
