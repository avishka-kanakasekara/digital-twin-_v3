import React, { useState } from 'react';
import { CheckCircle2, Loader2, Star, UserPlus, Users } from 'lucide-react';
import type { CoachPlan } from '../../../lib/api/career';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface MentorsSectionProps {
  plan: CoachPlan;
  busy: boolean;
  onRequestIntro: (mentorId: string, skill: string) => Promise<void>;
  onRateMentor: (mentorId: string, rating: number, feedback?: string) => Promise<void>;
}

export const MentorsSection: React.FC<MentorsSectionProps> = ({
  plan,
  busy,
  onRequestIntro,
  onRateMentor,
}) => {
  const mentors = plan.mentors ?? [];
  const ratings = plan.mentor_ratings ?? {};
  const [ratingId, setRatingId] = useState<string | null>(null);
  const [score, setScore] = useState(5);
  const [feedback, setFeedback] = useState('');

  return (
    <SectionCard
      title={`Matched Mentors (${mentors.length})`}
      subtitle="Colleagues already at or above the target bar for your open skill gaps"
      icon={<Users size={18} />}
    >
      {mentors.length === 0 ? (
        <EmptyState
          title="No mentor matches yet"
          description="As colleagues verify skills matching your target role gaps, they will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mentors.map((mentor) => {
            const existingRating = ratings[mentor.employee_id];
            const isRating = ratingId === mentor.employee_id;
            return (
              <div
                key={mentor.employee_id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{mentor.name}</p>
                    <p className="text-slate-500">
                      {mentor.role || 'Teammate'} · {mentor.department || 'Org'}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                    {mentor.skill} ({mentor.level}/10)
                  </span>
                </div>

                <p className="text-slate-600">
                  Recorded skill: {mentor.recorded_as || mentor.skill} at {mentor.level}/10.
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {mentor.intro_requested ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 size={13} /> Intro Requested
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRequestIntro(mentor.employee_id, mentor.skill)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-55"
                    >
                      {busy ? <Loader2 size={12} className="animate-spin" /> : <UserPlus size={12} />}
                      Request Intro
                    </button>
                  )}

                  {existingRating ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                      <Star size={12} /> Rated {existingRating.rating}/5
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRatingId(isRating ? null : mentor.employee_id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                    >
                      <Star size={12} /> Rate Mentoring
                    </button>
                  )}
                </div>

                {isRating && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center gap-2">
                      <span>Rating: {score}/5</span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={score}
                        onChange={(e) => setScore(Number(e.target.value))}
                        className="flex-1"
                      />
                    </div>
                    <input
                      type="text"
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      placeholder="Optional mentoring feedback…"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        await onRateMentor(mentor.employee_id, score, feedback);
                        setRatingId(null);
                        setFeedback('');
                      }}
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold"
                    >
                      Submit Rating
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
