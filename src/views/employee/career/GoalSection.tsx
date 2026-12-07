import React, { useEffect, useState } from 'react';
import { BookOpen, Eye, EyeOff, History, Loader2, Search, Target, Trash2 } from 'lucide-react';
import {
  careerCoachAPI,
  type CoachPlan,
  type CoachRolePreview,
  type RoleLibraryEntry,
} from '../../../lib/api/career';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface GoalSectionProps {
  employeeId: string;
  plan: CoachPlan;
  roleLibrary: RoleLibraryEntry[];
  busy: boolean;
  onSetGoal: (data: {
    target_role: string;
    target_months: number;
    hours_per_week: number;
    visible_to_manager: boolean;
  }) => Promise<void>;
  onAbandonGoal: (reason?: string) => Promise<void>;
  onToggleVisibility: (visible: boolean) => Promise<void>;
}

export const GoalSection: React.FC<GoalSectionProps> = ({
  employeeId,
  plan,
  roleLibrary,
  busy,
  onSetGoal,
  onAbandonGoal,
  onToggleVisibility,
}) => {
  const [role, setRole] = useState(plan.goal?.target_role || '');
  const [months, setMonths] = useState(plan.settings?.target_months || 12);
  const [hours, setHours] = useState(plan.settings?.hours_per_week || 5);
  const [visible, setVisible] = useState(plan.goal?.visible_to_manager ?? false);
  const [preview, setPreview] = useState<CoachRolePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [abandonReason, setAbandonReason] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const trimmed = role.trim();
    if (trimmed.length < 3) {
      setPreview(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setPreviewLoading(true);
      careerCoachAPI
        .roles(employeeId, trimmed)
        .then((res) => setPreview(res.preview ?? null))
        .catch(() => setPreview(null))
        .finally(() => setPreviewLoading(false));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [employeeId, role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role.trim().length < 3) return;
    await onSetGoal({
      target_role: role.trim(),
      target_months: months,
      hours_per_week: hours,
      visible_to_manager: visible,
    });
  };

  const filteredLibrary = roleLibrary.filter((r) =>
    r.role.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard
          title={plan.goal ? 'Update Career Goal' : 'Set Your Career Goal'}
          subtitle="Goals are private by default; toggle manager visibility anytime"
          icon={<Target size={18} />}
          className="lg:col-span-7"
          action={
            plan.goal && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onToggleVisibility(!plan.goal!.visible_to_manager)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {plan.goal.visible_to_manager ? <Eye size={13} /> : <EyeOff size={13} />}
                {plan.goal.visible_to_manager ? 'Shared with manager' : 'Private'}
              </button>
            )
          }
        >
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <label className="block">
              <span className="font-semibold text-slate-700">Target role</span>
              <input
                type="text"
                required
                minLength={3}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Cloud Architect or Principal Engineer"
                list="career-role-options"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="career-role-options">
                {plan.role_options.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-semibold text-slate-700">Timeline: {months} months</span>
                <input
                  type="range"
                  min={3}
                  max={36}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  className="mt-2 w-full"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Weekly commitment: {hours}h/week</span>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                  className="mt-2 w-full"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={visible}
                onChange={(e) => setVisible(e.target.checked)}
              />
              <span>Share this goal and progress with my manager</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="submit"
                disabled={busy || role.trim().length < 3}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-55"
              >
                {busy && <Loader2 size={13} className="animate-spin" />}
                {plan.goal ? 'Save & Rebuild Plan' : 'Create Career Plan'}
              </button>

              {plan.goal && !confirmAbandon && (
                <button
                  type="button"
                  onClick={() => setConfirmAbandon(true)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                >
                  <Trash2 size={12} /> Abandon Goal
                </button>
              )}
            </div>

            {confirmAbandon && (
              <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 space-y-2 mt-2">
                <input
                  type="text"
                  value={abandonReason}
                  onChange={(e) => setAbandonReason(e.target.value)}
                  placeholder="Reason for abandoning goal (optional)"
                  className="w-full rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await onAbandonGoal(abandonReason);
                      setConfirmAbandon(false);
                      setAbandonReason('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                  >
                    Confirm Abandon
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAbandon(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </form>
        </SectionCard>

        {/* Requirements Preview */}
        <SectionCard
          title="Role Requirements Preview"
          subtitle="Live comparison against your Skill DNA before committing"
          icon={<BookOpen size={18} />}
          className="lg:col-span-5"
        >
          {previewLoading ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
              <Loader2 size={14} className="animate-spin" /> Researching requirements…
            </div>
          ) : !preview ? (
            <EmptyState
              title="Enter a target role"
              description="Type at least 3 characters to preview required skills and estimated hours."
            />
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{preview.target_role}</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                  {preview.readiness_pct}% ready · {preview.total_hours}h
                </span>
              </div>
              <div className="space-y-1.5">
                {preview.to_build.slice(0, 5).map((item) => (
                  <div key={item.skill} className="flex justify-between bg-slate-50 rounded-lg px-2.5 py-1.5">
                    <span className="font-medium text-slate-800">{item.skill}</span>
                    <span className="text-amber-700 font-semibold">
                      {item.current}/10 → {item.required}/10
                    </span>
                  </div>
                ))}
                {preview.met.slice(0, 3).map((item) => (
                  <div key={item.skill} className="flex justify-between bg-emerald-50/70 rounded-lg px-2.5 py-1.5">
                    <span className="font-medium text-emerald-900">{item.skill}</span>
                    <span className="text-emerald-700 font-semibold">Met ({item.current}/10)</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Role Requirement Library */}
      <SectionCard
        title={`Role Requirement Library (${filteredLibrary.length})`}
        subtitle="Internal open roles and standard fallback role bars"
        icon={<Search size={18} />}
        action={
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter roles…"
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs"
          />
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredLibrary.slice(0, 9).map((entry) => (
            <button
              key={entry.role}
              type="button"
              onClick={() => setRole(entry.role)}
              className="text-left rounded-xl border border-slate-200 hover:border-indigo-300 bg-white p-3 text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 truncate">{entry.role}</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold uppercase text-slate-600">
                  {entry.source}
                </span>
              </div>
              <p className="text-slate-500 truncate">{entry.department}</p>
              <div className="flex flex-wrap gap-1 pt-1">
                {entry.requirements.slice(0, 3).map((req) => (
                  <span key={req.skill} className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px]">
                    {req.skill} ({req.level}/10)
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      </SectionCard>

      {/* Goal History */}
      {(plan.goal_history ?? []).length > 0 && (
        <SectionCard title="Goal History" subtitle="Past and active career goals" icon={<History size={18} />}>
          <ul className="divide-y divide-slate-100 text-xs">
            {plan.goal_history!.map((item) => (
              <li key={item.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-900">{item.target_role}</span>
                  <span className="text-slate-500 ml-2">
                    {item.timeline || ''} · {item.readiness_score}% readiness
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    item.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.goal_status || (item.is_active ? 'active' : 'archived')}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
};
