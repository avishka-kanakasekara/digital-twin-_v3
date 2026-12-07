import React, { useState } from 'react';
import { AlertTriangle, BarChart3, ShieldAlert } from 'lucide-react';
import type {
  GamificationAdminAnalytics,
  GamificationAuditEntry,
  SuspiciousFlag,
} from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { StatCard } from '../../../components/ui/StatCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface AdminSectionProps {
  analytics?: GamificationAdminAnalytics;
  flags: SuspiciousFlag[];
  logs: GamificationAuditEntry[];
  busy: boolean;
  onAdjustXP: (payload: { employeeId: string; amount: number; reason: string }) => Promise<void>;
}

export const AdminSection: React.FC<AdminSectionProps> = ({
  analytics,
  flags,
  logs,
  busy,
  onAdjustXP,
}) => {
  const [empId, setEmpId] = useState('');
  const [amount, setAmount] = useState(50);
  const [reason, setReason] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empId.trim() || !reason.trim()) return;
    await onAdjustXP({ employeeId: empId.trim(), amount, reason: reason.trim() });
    setReason('');
  };

  return (
    <div className="space-y-5">
      {analytics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Active Players" value={analytics.active_players} icon={<BarChart3 size={18} />} />
          <StatCard label="Total XP Awarded" value={analytics.total_xp_awarded.toLocaleString()} icon={<BarChart3 size={18} />} />
          <StatCard label="Average Level" value={analytics.avg_level} icon={<BarChart3 size={18} />} />
          <StatCard label="Pending Reward Claims" value={analytics.pending_claims} icon={<BarChart3 size={18} />} />
        </div>
      )}

      <SectionCard
        title="Manual XP Adjustment (Audited)"
        subtitle="Mandatory reason required; recorded in gamification_audit_log"
        icon={<ShieldAlert size={18} />}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <input
            type="text"
            placeholder="Employee ID"
            value={empId}
            onChange={(e) => setEmpId(e.target.value)}
            required
            className="rounded-xl border border-slate-200 px-3 py-2"
          />
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            required
            className="rounded-xl border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            placeholder="Mandatory audit reason…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            className="rounded-xl border border-slate-200 px-3 py-2"
          />
          <button
            type="submit"
            disabled={busy || !reason.trim()}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            Apply Adjustment
          </button>
        </form>
      </SectionCard>

      <SectionCard
        title={`Suspicious Pattern Flags (${flags.length})`}
        subtitle="Anti-gaming signals for review (never auto-penalized)"
        icon={<AlertTriangle size={18} />}
      >
        {flags.length === 0 ? (
          <EmptyState title="No active suspicious flags" description="All activity is within expected caps." />
        ) : (
          <div className="space-y-2 text-xs">
            {flags.map((f) => (
              <div key={f.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                <p className="font-bold text-slate-900">
                  [{f.severity.toUpperCase()}] {f.rule_code} — {f.employee_id}
                </p>
                <p className="text-slate-600 mt-0.5">{f.detail}</p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={`Audit Trail (${logs.length})`}
        subtitle="Recent admin and reviewer actions"
        icon={<ShieldAlert size={18} />}
      >
        {logs.length === 0 ? (
          <EmptyState title="No audit logs yet" description="Actions will appear here." />
        ) : (
          <div className="space-y-1.5 text-xs">
            {logs.slice(0, 15).map((l) => (
              <div key={l.id} className="flex items-center justify-between border-b border-slate-100 py-1.5">
                <span className="text-slate-800">
                  <strong>{l.action}</strong> — {l.detail}
                </span>
                <span className="text-slate-400 text-[11px]">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
