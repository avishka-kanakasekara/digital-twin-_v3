import React, { useState } from 'react';
import { AlertCircle, CalendarCheck, Flame, Loader2, Plus } from 'lucide-react';
import type { CoachPlan } from '../../../lib/api/career';
import { SectionCard } from '../../../components/ui/SectionCard';
import { StatCard } from '../../../components/ui/StatCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface CheckinsSectionProps {
  plan: CoachPlan;
  busy: boolean;
  onAddCheckin: (data: { hours: number; skill?: string; note?: string }) => Promise<void>;
}

export const CheckinsSection: React.FC<CheckinsSectionProps> = ({
  plan,
  busy,
  onAddCheckin,
}) => {
  const [hours, setHours] = useState(2);
  const [skill, setSkill] = useState(plan.requirements?.[0]?.skill || '');
  const [note, setNote] = useState('');

  const streak = plan.checkin_streak;
  const checkins = plan.checkins ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onAddCheckin({
      hours,
      skill: skill || undefined,
      note: note.trim() || undefined,
    });
    setNote('');
  };

  return (
    <div className="space-y-5">
      {streak?.missed_week_prompt && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900"
        >
          <AlertCircle size={16} className="text-amber-600 shrink-0" />
          <span>
            You haven&apos;t logged a check-in this week yet. Log your hours below to protect your
            weekly streak and earn +15 XP (once per week).
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          tone="amber"
          label="Check-in Streak"
          value={`${streak?.streak_weeks ?? plan.momentum?.streak_weeks ?? 0} week(s)`}
          hint={streak?.checked_in_this_week ? 'Checked in this week' : 'Due this week'}
          icon={<Flame size={15} />}
        />
        <StatCard
          tone="blue"
          label="Hours This Week"
          value={`${plan.momentum?.hours_this_week ?? 0}h`}
          hint={`Weekly goal: ${plan.settings?.hours_per_week ?? 5}h`}
          icon={<CalendarCheck size={15} />}
        />
        <StatCard
          tone="emerald"
          label="4-Week Total"
          value={`${plan.momentum?.hours_last_4_weeks ?? 0}h`}
          hint={`Planned: ${plan.momentum?.planned_last_4_weeks ?? 20}h`}
          icon={<CalendarCheck size={15} />}
        />
      </div>

      <SectionCard
        title="Log Weekly Check-in"
        subtitle="Feeds behind-schedule pace calculation and awards XP once per ISO week"
        icon={<Plus size={18} />}
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="block">
            <span className="font-semibold text-slate-700">Hours practiced</span>
            <input
              type="number"
              min={0.5}
              max={60}
              step={0.5}
              required
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Skill practiced</span>
            <select
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">General progress</option>
              {(plan.requirements ?? []).map((r) => (
                <option key={r.skill} value={r.skill}>
                  {r.skill}
                </option>
              ))}
            </select>
          </label>

          <label className="block sm:col-span-3">
            <span className="font-semibold text-slate-700">Progress &amp; blockers</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What did you practice, and is anything blocking you?"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>

          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-55"
            >
              {busy && <Loader2 size={13} className="animate-spin" />}
              Save Check-in
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title={`Recent Check-ins (${checkins.length})`}
        subtitle="Weekly activity history"
        icon={<CalendarCheck size={18} />}
      >
        {checkins.length === 0 ? (
          <EmptyState
            title="No check-ins logged yet"
            description="Log your first weekly check-in above to track momentum."
          />
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {checkins.map((c) => (
              <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">
                    {c.hours}h{c.skill ? ` · ${c.skill}` : ''}
                  </p>
                  {c.note && <p className="text-slate-600 mt-0.5">{c.note}</p>}
                </div>
                <span className="text-slate-400 shrink-0">
                  {new Date(c.created_at).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};
