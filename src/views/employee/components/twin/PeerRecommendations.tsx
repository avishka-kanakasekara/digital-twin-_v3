import React, { useState } from 'react';
import { Award, HandHeart, Loader2, Send, Star, ThumbsUp } from 'lucide-react';
import { useEmployee } from '../../../../contexts/EmployeeContext';
import { usePeers, useSkills } from '../../../../hooks/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';
import { StatCard } from '../../../../components/ui/StatCard';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { EmptyState } from '../../../../components/ui/EmptyState';

interface PeerRecommendationsProps {
  employeeId: string;
  compact?: boolean;
}

export const PeerRecommendations: React.FC<PeerRecommendationsProps> = ({
  employeeId,
  compact = false,
}) => {
  const toast = useToast();
  const { employees } = useEmployee();
  const {
    receivedQuery,
    sentQuery,
    summaryQuery,
    giveRecommendation,
    endorseSkill,
  } = usePeers(employeeId);
  const { skillsQuery } = useSkills(employeeId);

  const [recipientId, setRecipientId] = useState('');
  const [relationship, setRelationship] = useState('Peer');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [endorseNote, setEndorseNote] = useState('');

  const teammates = employees.filter((e) => e.id !== employeeId);
  const received = receivedQuery.data ?? [];
  const sent = sentQuery.data ?? [];
  const summary = summaryQuery.data;
  const skills = skillsQuery.data ?? [];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || !comment.trim()) return;
    try {
      await giveRecommendation.mutateAsync({
        recipientId,
        payload: {
          author_id: employeeId,
          relationship,
          rating,
          comment: comment.trim(),
        },
      });
      setComment('');
      setRecipientId('');
      toast.success('Recommendation sent (+XP)', 'Both twins updated (subject to daily XP cap).');
    } catch (err) {
      toast.error('Could not send recommendation', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleEndorse = async (skillId: string, skillName: string) => {
    try {
      await endorseSkill.mutateAsync({ skillId, note: endorseNote.trim() || undefined });
      setEndorseNote('');
      toast.success('Skill endorsed', `Added endorsement evidence to ${skillName}.`);
    } catch (err) {
      toast.error('Endorsement failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  if (receivedQuery.isLoading || summaryQuery.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
        <div className="h-40 rounded-2xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  if (receivedQuery.isError) {
    return (
      <ErrorState
        title="Could not load peer recommendations"
        message={receivedQuery.error instanceof Error ? receivedQuery.error.message : 'Request failed.'}
        onRetry={() => receivedQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            tone="violet"
            label="Received"
            value={summary?.total_received ?? received.length}
            hint="Peer endorsements on your twin"
            icon={<HandHeart size={15} />}
          />
          <StatCard
            tone="blue"
            label="Given"
            value={summary?.total_given ?? sent.length}
            hint="Teammates you recognized"
            icon={<Send size={15} />}
          />
          <StatCard
            tone="amber"
            label="Avg Rating"
            value={summary?.average_rating ? `${summary.average_rating.toFixed(1)} / 5` : '—'}
            hint="Across peer feedback"
            icon={<Star size={15} />}
          />
        </div>
      )}

      {/* Give Recommendation */}
      {!compact && (
        <SectionCard
          title="Recognize a Colleague"
          subtitle="Peer recognition awards XP to both sides (capped at 3 awards/day)"
          icon={<Send size={18} />}
        >
          <form onSubmit={handleSend} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Colleague</span>
              <select
                required
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">Select teammate…</option>
                {teammates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.department || t.role})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Category / Relationship</span>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="Collaboration">Collaboration</option>
                <option value="Technical Excellence">Technical Excellence</option>
                <option value="Mentorship">Mentorship</option>
                <option value="Delivery">Delivery</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Rating ({rating}/5)</span>
              <input
                type="range"
                min={1}
                max={5}
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="mt-2.5 w-full"
              />
            </label>

            <label className="block sm:col-span-3">
              <span className="text-xs font-semibold text-slate-700">Message</span>
              <textarea
                required
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share specific impact or skills demonstrated…"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </label>

            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={giveRecommendation.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
              >
                {giveRecommendation.isPending ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Send size={13} />
                )}
                Send Recommendation
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Endorse a Skill */}
      {!compact && skills.length > 0 && (
        <SectionCard
          title="Skill Endorsements (Evidence)"
          subtitle="Endorsing a skill attaches peer evidence and logs audit history"
          icon={<Award size={18} />}
        >
          <div className="mb-3">
            <input
              type="text"
              value={endorseNote}
              onChange={(e) => setEndorseNote(e.target.value)}
              placeholder="Optional endorsement note (e.g. Led the EKS migration smoothly)"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {skills.slice(0, 12).map((sk) => (
              <button
                key={sk.id}
                type="button"
                disabled={endorseSkill.isPending}
                onClick={() => handleEndorse(sk.id, sk.name)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-semibold text-slate-800 transition-colors"
              >
                <ThumbsUp size={12} className="text-blue-600" />
                {sk.name} ({sk.proficiency}/10)
              </button>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Received List */}
      <SectionCard
        title={`Received Recommendations (${received.length})`}
        subtitle="Verified peer feedback on your Digital Twin"
        icon={<HandHeart size={18} />}
      >
        {received.length === 0 ? (
          <EmptyState
            title="No recommendations received yet"
            description="Collaborate with teammates or send a recommendation above to build social proof."
          />
        ) : (
          <div className="space-y-3">
            {(compact ? received.slice(0, 3) : received).map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {rec.author_name || rec.from_employee_name || 'Teammate'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                    <Star size={11} /> {rec.rating}/5
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{rec.comment || rec.message}</p>
                <p className="text-[11px] text-slate-400">
                  {rec.relationship || rec.category} ·{' '}
                  {rec.created_at ? new Date(rec.created_at).toLocaleDateString() : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
