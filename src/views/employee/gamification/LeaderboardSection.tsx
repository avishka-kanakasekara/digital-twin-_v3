import React, { useState } from 'react';
import { Crown, HeartHandshake, Send } from 'lucide-react';
import type { GamificationPrivacy, LeaderboardEntry } from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface LeaderboardSectionProps {
  entries: LeaderboardEntry[];
  scope: string;
  period: string;
  privacy?: GamificationPrivacy;
  sendingRecognition: boolean;
  onScopeChange: (scope: string) => void;
  onPeriodChange: (period: string) => void;
  onSendRecognition: (payload: { toEmployeeId: string; category: string; message: string }) => Promise<void>;
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  entries,
  scope,
  period,
  privacy,
  sendingRecognition,
  onScopeChange,
  onPeriodChange,
  onSendRecognition,
}) => {
  const [toEmployeeId, setToEmployeeId] = useState('');
  const [category, setCategory] = useState('Collaboration');
  const [message, setMessage] = useState('');

  const handleRecognize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toEmployeeId.trim() || !message.trim()) return;
    await onSendRecognition({ toEmployeeId: toEmployeeId.trim(), category, message: message.trim() });
    setMessage('');
  };

  return (
    <div className="space-y-5">
      <SectionCard
        title="Opt-In Leaderboard"
        subtitle="Only employees who opt in appear here; no public shaming for lower ranks"
        icon={<Crown size={18} />}
      >
        {privacy && !privacy.leaderboard_opt_in && (
          <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
            You have opted out of leaderboards. Your profile and rank are hidden from all scopes.
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-4 text-xs">
          {(['company', 'department', 'team'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onScopeChange(s)}
              className={`px-3 py-1.5 rounded-xl font-semibold capitalize ${
                scope === s ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
          <span className="w-px bg-slate-200 mx-1" />
          {(['weekly', 'monthly', 'all_time'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPeriodChange(p)}
              className={`px-3 py-1.5 rounded-xl font-semibold ${
                period === p ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p === 'all_time' ? 'All Time' : p === 'weekly' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>

        {entries.length === 0 ? (
          <EmptyState
            title="No opted-in leaderboard entries"
            description="Switch scope or period to view participants."
          />
        ) : (
          <div className="space-y-2 text-xs">
            {entries.map((entry) => (
              <div
                key={`${entry.rank}-${entry.name}`}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                  entry.is_me ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-bold text-slate-700 w-7">#{entry.rank}</span>
                  <span className="text-base">{entry.badge}</span>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">
                      {entry.name} {entry.is_me && <span className="text-blue-600">(You)</span>}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {entry.department} · Lv. {entry.level}
                    </p>
                  </div>
                </div>
                <span className="font-bold text-slate-900">{entry.xp.toLocaleString()} XP</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Peer Recognition */}
      <SectionCard
        title="Recognize a Peer"
        subtitle="Awards XP to both parties (daily cap 3/day) and appears in Personal Peers & Home Timeline"
        icon={<HeartHandshake size={18} />}
      >
        <form onSubmit={(e) => void handleRecognize(e)} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <input
            type="text"
            placeholder="Teammate Employee ID"
            value={toEmployeeId}
            onChange={(e) => setToEmployeeId(e.target.value)}
            required
            className="rounded-xl border border-slate-200 px-3 py-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
          >
            <option value="Collaboration">Collaboration</option>
            <option value="Mentoring">Mentoring</option>
            <option value="Innovation">Innovation</option>
            <option value="Ownership">Ownership</option>
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Write appreciation…"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
            />
            <button
              type="submit"
              disabled={sendingRecognition}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              <Send size={13} /> Send
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  );
};
