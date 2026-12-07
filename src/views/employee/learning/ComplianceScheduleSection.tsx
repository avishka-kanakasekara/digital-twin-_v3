import React, { useState } from 'react';
import { Calendar, Clock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { ComplianceMetric } from '../../../lib/api/learning';
import { SectionCard } from '../../../components/ui/SectionCard';
import { StatCard } from '../../../components/ui/StatCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface ComplianceScheduleSectionProps {
  mode: 'compliance' | 'schedule';
  mandatory?: ComplianceMetric;
  strategic?: ComplianceMetric;
  schedule?: {
    weekly_budget_hours: number;
    planned_hours: number;
    blocks: Array<{ id: string; day_of_week: string; hours: number; title: string }>;
  };
  onUpdateBudget: (hours: number) => Promise<void>;
  onAddBlock: (body: { day_of_week: string; hours: number; title: string }) => Promise<void>;
  onDeleteBlock: (blockId: string) => Promise<void>;
}

export const ComplianceScheduleSection: React.FC<ComplianceScheduleSectionProps> = ({
  mode,
  mandatory,
  strategic,
  schedule,
  onUpdateBudget,
  onAddBlock,
  onDeleteBlock,
}) => {
  const [day, setDay] = useState('Monday');
  const [hours, setHours] = useState(1.5);
  const [title, setTitle] = useState('');
  const [budget, setBudget] = useState(schedule?.weekly_budget_hours ?? 5);

  if (mode === 'compliance') {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <StatCard
            tone="amber"
            label="Mandatory Compliance"
            value={`${mandatory?.ratio != null ? Math.round(mandatory.ratio * 100) : 0}%`}
            hint={`${mandatory?.verified_completed ?? 0} of ${mandatory?.assigned ?? 0} verified`}
            icon={<ShieldCheck size={15} />}
          />
          <StatCard
            tone="blue"
            label="Strategic Coverage"
            value={`${strategic?.ratio != null ? Math.round(strategic.ratio * 100) : 0}%`}
            hint={`${strategic?.verified_completed ?? 0} of ${strategic?.assigned ?? 0} verified`}
            icon={<ShieldCheck size={15} />}
          />
        </div>

        <SectionCard
          title="Compliance & Strategic Requirements"
          subtitle="Unverified course completions do not satisfy compliance until the assessment is passed & synced"
          icon={<ShieldCheck size={18} />}
        >
          <p className="text-xs text-slate-600 leading-relaxed">
            Mandatory courses assigned to your role and strategic priority courses are tracked here.
            Complete the course and pass its assessment in the Assessments tab to move your verified
            compliance count.
          </p>
        </SectionCard>
      </div>
    );
  }

  const blocks = schedule?.blocks ?? [];
  return (
    <div className="space-y-5">
      <SectionCard
        title="Weekly Learning Budget (Shared with Career Coach)"
        subtitle={`Currently planned: ${schedule?.planned_hours ?? 0}h / ${schedule?.weekly_budget_hours ?? 5}h per week`}
        icon={<Clock size={18} />}
        action={
          <div className="flex items-center gap-2 text-xs">
            <input
              type="number"
              min={1}
              max={20}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-16 rounded-lg border border-slate-300 px-2 py-1"
            />
            <button
              type="button"
              onClick={() => onUpdateBudget(budget)}
              className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
            >
              Save Budget
            </button>
          </div>
        }
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            await onAddBlock({ day_of_week: day, hours, title: title.trim() });
            setTitle('');
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs mb-4"
        >
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0.5}
            max={8}
            step={0.5}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5"
          />
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Study block topic…"
            className="rounded-lg border border-slate-300 px-2.5 py-1.5"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
          >
            <Plus size={12} /> Add Block
          </button>
        </form>

        {blocks.length === 0 ? (
          <EmptyState
            icon={<Calendar size={26} />}
            title="No study blocks scheduled"
            description="Reserve weekly study blocks above to stay on pace with your Career Coach timeline."
          />
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {blocks.map((b) => (
              <li key={b.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-900">{b.day_of_week}</span> ·{' '}
                  <span className="text-slate-700">{b.title}</span>{' '}
                  <span className="text-slate-500">({b.hours}h)</span>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${b.title}`}
                  onClick={() => onDeleteBlock(b.id)}
                  className="p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};
