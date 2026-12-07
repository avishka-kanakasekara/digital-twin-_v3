import React, { useMemo, useState } from 'react';
import { ExternalLink, History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { XPLedgerEntry } from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface HistorySectionProps {
  entries: XPLedgerEntry[];
}

const MODULE_LINKS: Record<string, string> = {
  learning: '/learning-hub',
  career: '/career-coach',
  personal: '/employee-twin',
  gamification: '/gamification-hub',
};

export const HistorySection: React.FC<HistorySectionProps> = ({ entries }) => {
  const navigate = useNavigate();
  const [moduleFilter, setModuleFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  const modules = useMemo(
    () => Array.from(new Set(entries.map((e) => e.source_module).filter(Boolean))),
    [entries]
  );
  const categories = useMemo(
    () => Array.from(new Set(entries.map((e) => e.category).filter(Boolean))),
    [entries]
  );

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (moduleFilter !== 'all' && e.source_module !== moduleFilter) return false;
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (search.trim() && !e.reason.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [entries, moduleFilter, categoryFilter, search]);

  return (
    <SectionCard
      title={`XP Ledger History (${filtered.length})`}
      subtitle="Every XP change with idempotent source module and audit trail"
      icon={<History size={18} />}
    >
      <div className="flex flex-wrap gap-2 mb-4 text-xs">
        <select
          aria-label="Filter by module"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 bg-white"
        >
          <option value="all">All modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 bg-white"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search reason…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 flex-1 min-w-[180px]"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No matching XP entries" description="Try clearing the filters." />
      ) : (
        <div className="space-y-2">
          {filtered.map((entry) => {
            const link = MODULE_LINKS[entry.source_module];
            return (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {entry.emoji || '⚡'} {entry.reason}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    <span className="capitalize font-medium">{entry.source_module}</span> ·{' '}
                    <span>{entry.category}</span> ·{' '}
                    <span>{new Date(entry.created_at).toLocaleString()}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {link && (
                    <button
                      type="button"
                      onClick={() => navigate(link)}
                      className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                    >
                      Source <ExternalLink size={11} />
                    </button>
                  )}
                  <span
                    className={`font-bold px-2.5 py-1 rounded-full ${
                      entry.amount >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {entry.amount >= 0 ? `+${entry.amount}` : entry.amount} XP
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
