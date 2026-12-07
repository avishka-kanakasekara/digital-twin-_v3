import React, { useState } from 'react';
import { Award, Lock } from 'lucide-react';
import type { Achievement } from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface AchievementsSectionProps {
  achievements: Achievement[];
}

export const AchievementsSection: React.FC<AchievementsSectionProps> = ({ achievements }) => {
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const filtered = achievements.filter((a) => {
    if (filter === 'unlocked') return Boolean(a.unlocked_at);
    if (filter === 'locked') return !a.unlocked_at;
    return true;
  });

  const unlockedCount = achievements.filter((a) => Boolean(a.unlocked_at)).length;

  return (
    <SectionCard
      title={`Achievements (${unlockedCount} / ${achievements.length} unlocked)`}
      subtitle="Automatically evaluated on XP, milestone, learning, and recognition events"
      icon={<Award size={18} />}
    >
      <div className="flex gap-2 mb-4 text-xs">
        {(['all', 'unlocked', 'locked'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-xl font-semibold capitalize ${
              filter === f ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No achievements match this filter" description="Switch filter to view all badges." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filtered.map((a) => {
            const unlocked = Boolean(a.unlocked_at);
            return (
              <div
                key={a.id}
                className={`rounded-2xl border p-4 text-xs space-y-2 ${
                  unlocked ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-slate-50/60 opacity-85'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{unlocked ? a.emoji : '🔒'}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                    {a.rarity} · +{a.xp_value} XP
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  {!unlocked && <Lock size={13} className="text-slate-400" />}
                  {a.name}
                </h3>
                <p className="text-slate-600">{a.description}</p>
                <p className="text-[11px] text-slate-500 pt-1">
                  {unlocked && a.unlocked_at
                    ? `Unlocked ${new Date(a.unlocked_at).toLocaleDateString()}`
                    : `Criteria: ${a.criteria_type || 'Activity'} ${a.criteria_value ? `(${String(a.criteria_value)})` : ''}`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
