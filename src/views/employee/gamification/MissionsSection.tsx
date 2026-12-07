import React, { useState } from 'react';
import { CheckCircle2, Clock, Target } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { GeneratedMission } from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface MissionsSectionProps {
  missions: GeneratedMission[];
}

export const MissionsSection: React.FC<MissionsSectionProps> = ({ missions }) => {
  const navigate = useNavigate();
  const [cadence, setCadence] = useState<'all' | 'daily' | 'weekly' | 'personal'>('all');

  const filtered = missions.filter((m) => cadence === 'all' || m.cadence === cadence);

  return (
    <SectionCard
      title={`Missions (${filtered.length})`}
      subtitle="Generated from your real Twin state and auto-completed by module events"
      icon={<Target size={18} />}
    >
      <div className="flex flex-wrap gap-2 mb-4 text-xs">
        {(['all', 'daily', 'weekly', 'personal'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setCadence(tab)}
            className={`px-3 py-1.5 rounded-xl font-semibold capitalize transition ${
              cadence === tab
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No missions in this view"
          description="Missions are generated automatically from your learning plans, roadmap, and profile."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((m) => {
            const pct = Math.min(100, Math.round((m.current_count / Math.max(1, m.target_count)) * 100));
            const done = m.status === 'completed';
            const expired = m.status === 'expired';
            return (
              <div
                key={m.id}
                className={`rounded-2xl border p-4 space-y-3 text-xs ${
                  done ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-blue-700">
                    {m.cadence}
                  </span>
                  <span className="font-bold text-emerald-700">
                    +{m.xp_reward} XP · +{m.points_reward} pts
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    {done && <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />}
                    {m.title}
                  </h3>
                  <p className="text-slate-600 mt-1">{m.description}</p>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>
                      Progress: {m.current_count} / {m.target_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} /> {done ? 'Completed' : expired ? 'Expired' : `Ends ${new Date(m.expires_at).toLocaleDateString()}`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${done ? 'bg-emerald-600' : 'bg-blue-600'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                {!done && !expired && (
                  <button
                    type="button"
                    onClick={() => navigate(m.deep_link)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700"
                  >
                    Complete in Module →
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
