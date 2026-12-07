import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity, ArrowRight, BadgeCheck, BookOpen, Check, Circle, CircleCheck,
  Clock, FileCheck, FileClock, Gauge, GitBranch, Lock, Network, PenLine,
  Plus, RefreshCw, ShieldAlert, TrendingUp, TriangleAlert, UserCheck
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../contexts/AuthContext';
import { transferAPI, type TransferRole, type TransferPerson, type TransferArtifact } from '../../lib/api';

/* ───── design tokens ───── */
const C    = 'bg-white border border-slate-200 rounded-2xl shadow-sm';
const BTN  = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 active:scale-[.98] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed';
const BTNG = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 active:scale-[.98] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed';
const BTN2 = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 hover:bg-slate-50 active:scale-[.98] transition-colors shadow-sm disabled:opacity-50';

const colorOf    = (v: number) => v >= 90 ? '#10b981' : v >= 80 ? '#3b82f6' : v >= 70 ? '#f59e0b' : '#ef4444';
const scoreColor = (v: number) => v >= 90 ? 'text-emerald-600' : v >= 80 ? 'text-blue-600' : v >= 70 ? 'text-amber-600' : 'text-rose-600';
const scoreBg    = (v: number) => v >= 90 ? 'bg-emerald-500' : v >= 80 ? 'bg-blue-500' : v >= 70 ? 'bg-amber-500' : 'bg-rose-500';
const shortDate  = (date: string) => new Date(date.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const KPI_TONES = {
  blue: {
    blob: 'bg-blue-50 group-hover:bg-blue-100',
    iconBox: 'bg-blue-50 text-blue-600 border-blue-100',
    trend: 'text-blue-700',
  },
  rose: {
    blob: 'bg-rose-100 group-hover:bg-rose-200',
    iconBox: 'bg-rose-100 text-rose-600 border-rose-200',
    trend: 'text-rose-700',
  },
  emerald: {
    blob: 'bg-emerald-50 group-hover:bg-emerald-100',
    iconBox: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    trend: 'text-emerald-700',
  },
  violet: {
    blob: 'bg-violet-50 group-hover:bg-violet-100',
    iconBox: 'bg-violet-50 text-violet-600 border-violet-100',
    trend: 'text-violet-700',
  },
} as const;

/* ───── utility components ───── */
function Pill({ children, cls = 'bg-slate-100 text-slate-600' }: { children: ReactNode; cls?: string }) {
  return <span className={'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ' + cls}>{children}</span>;
}

function Ring({ value, size = 64, stroke = 7 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - value / 100);
  const tint = colorOf(value);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tint} strokeWidth={stroke}
        strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off}
        style={{ transition: 'stroke-dashoffset .6s' }} />
    </svg>
  );
}

function Kpi({ label, value, info, icon: Icon, trend: Trend, color, alert = false }:
  { label: string; value: ReactNode; info: string; icon: LucideIcon; trend: LucideIcon; color: keyof typeof KPI_TONES; alert?: boolean }) {
  const t = KPI_TONES[color];
  return (
    <div className={`${alert ? 'bg-rose-50/50 border-rose-200' : 'bg-white border-slate-200'} border rounded-2xl p-6 flex flex-col gap-5 relative overflow-hidden group shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-1`}>
      <div className={`absolute top-0 right-0 w-32 h-32 rounded-full blur-3xl transition-colors opacity-50 ${t.blob}`} />
      <div className="flex justify-between items-start gap-3 z-10">
        <div className="min-w-0">
          <p className={`text-xs ${alert ? 'text-rose-600' : 'text-slate-500'} font-semibold uppercase tracking-wide mb-1 flex items-center gap-1.5`}>
            {alert && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />}
            {label}
          </p>
          <h3 className={`text-3xl font-bold whitespace-nowrap ${alert ? 'text-rose-700' : 'text-slate-900'}`}>{value}</h3>
        </div>
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${t.iconBox}`}>
          <Icon size={22} />
        </div>
      </div>
      <div className={`text-sm flex items-center gap-1.5 font-medium z-10 ${t.trend}`}>
        <Trend size={16} />{info}
      </div>
    </div>
  );
}

function StepHead({ n, title, sub, tone = 'blue', locked }: { n: number; title: string; sub: string; tone?: string; locked?: string }) {
  const bg = locked ? '#e2e8f0' : tone === 'blue' ? '#2563eb' : tone === 'violet' ? '#7c3aed' : '#059669';
  const fg = locked ? '#64748b' : '#fff';
  return (
    <div className="flex items-center gap-3">
      <span className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0"
        style={{ background: bg, color: fg }}>{n}</span>
      <div className="min-w-0">
        <h3 className="font-bold leading-tight text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500">{sub}</p>
      </div>
      {locked && (
        <span className="ml-auto shrink-0">
          <Pill cls="bg-slate-100 text-slate-500"><Lock size={11} />{locked}</Pill>
        </span>
      )}
    </div>
  );
}

function Avatar({ person, origin = false, small = false }: { person: TransferPerson | null; origin?: boolean; small?: boolean }) {
  if (!person) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-dashed border-rose-300 text-rose-400 font-bold ${small ? 'w-7 h-7 text-[10px]' : 'w-12 h-12 text-xs'}`}>?</span>
    );
  }
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${small ? 'w-7 h-7 text-[10px]' : 'w-12 h-12 text-xs'} ${origin ? 'bg-slate-800 text-white' : 'bg-gradient-to-br from-violet-500 to-blue-600 text-white'}`}>
      {person.initials}
    </span>
  );
}

/* ───── Page header ───── */
function PageHead({ sync, onRefresh, refreshing }: { sync: string; onRefresh: () => void; refreshing: boolean }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold mb-1 text-slate-900 tracking-tight">Succession Transfer Service</h1>
        <p className="text-base text-slate-500 font-medium">Organization Twin • Protect critical roles: pick a successor, transfer the knowledge, sign the handover — and the Organization Twin updates itself.</p>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-700 shadow-sm">
            <Activity size={13} className="animate-pulse" />Live Aggregation
          </span>
          {sync && <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Last Sync: {sync}</span>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 bg-white/80 backdrop-blur-md p-1.5 rounded-xl shadow-sm border border-slate-200 w-fit shrink-0">
        <button className={BTN2} disabled={refreshing} onClick={onRefresh}>
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />Refresh
        </button>
        <Link className={BTN2} to="/succession/register">
          <ShieldAlert size={16} />Role Register
        </Link>
        <Link className={BTN} to="/succession/register?new=critical">
          <Plus size={16} />New Critical Role
        </Link>
      </div>
    </div>
  );
}

function RiskPill({ row }: { row: TransferRole }) {
  if (row.completed_at) return <Pill cls="bg-emerald-50 text-emerald-700 border border-emerald-200"><Check size={12} /> Transferred</Pill>;
  if (row.risk === 'SPOF') return <Pill cls="bg-rose-50 text-rose-700 border border-rose-200"><TriangleAlert size={12} /> SPOF</Pill>;
  if (row.risk === 'Medium') return <Pill cls="bg-amber-50 text-amber-700 border border-amber-200">Medium</Pill>;
  return <Pill cls="bg-emerald-50 text-emerald-700 border border-emerald-200">Covered</Pill>;
}

/* ───── Knowledge Graph (exported for Dashboard & inline modal) ───── */
export function DomainGraph({ row }: { row: TransferRole }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">{row.title} · Knowledge holders in the Organization Twin</p>
      {row.domains.map(d => (
        <div key={d.name} className="grid grid-cols-[1fr_24px_1fr] items-center gap-2">
          <strong className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{d.name}</strong>
          <GitBranch size={18} className="text-slate-400" />
          <div className="space-y-1">
            {d.holders.map(p => <div key={p.id} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700">{p.full_name}</div>)}
            {!d.holders.length && <span className="text-xs text-rose-600 font-medium">No recorded holders</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ───── Status panel (right side, emerald border) ───── */
function StatusPanel({ row, onOpenGraph }: { row: TransferRole; onOpenGraph: () => void }) {
  const rd = row.readiness;
  const prog = row.progress;
  const signed = row.artifacts.filter(a => a.signed).length;
  const milestones: [string, boolean][] = [
    ['Successor confirmed', !!row.successor],
    ['Shadowing underway', row.steps.some(s => s.done)],
    ['Plan 80% complete', prog >= 80],
    ['All artifacts signed', !!row.successor && signed === row.artifacts.length],
    ['Transfer signed off', !!row.completed_at],
  ];

  return (
    <div className="rounded-2xl border-2 border-emerald-500 bg-white overflow-hidden shadow-sm min-w-0 xl:sticky xl:top-4">
      <div className="px-5 py-4 bg-emerald-50 border-b border-slate-200 flex items-center gap-3">
        <span className="text-[11px] font-extrabold tracking-[.14em] uppercase bg-emerald-600 text-white px-3 py-1 rounded-md">Status</span>
        <div><div className="font-bold text-slate-900">Transfer status</div><div className="text-xs text-slate-500">Updates live as knowledge moves</div></div>
      </div>
      <div className="p-5 space-y-5">
        {/* Incumbent → Successor avatar transfer bar */}
        <div className="flex items-center gap-4">
          <div className="text-center">
            <Avatar person={row.incumbent} origin />
            <div className="text-[11px] font-medium text-slate-600 mt-1">{row.incumbent.full_name.split(' ')[0]}</div>
          </div>
          <div className="flex-1 relative h-1.5 rounded-full bg-slate-100">
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-500" style={{ width: (row.successor ? prog : 0) + '%' }} />
            <ArrowRight size={18} className="absolute right-0 -top-2 text-slate-400" />
          </div>
          <div className="text-center">
            {row.successor ? (
              <>
                <Avatar person={row.successor} />
                <div className="text-[11px] font-medium text-slate-600 mt-1">{row.successor.full_name.split(' ')[0]}</div>
              </>
            ) : (
              <>
                <Avatar person={null} />
                <div className="text-[11px] text-rose-600 font-medium mt-1">No successor</div>
              </>
            )}
          </div>
        </div>

        {/* Readiness ring gauge */}
        <div className="flex items-center gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
          <div className="relative shrink-0">
            <Ring value={rd} size={64} stroke={7} />
            <div className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-slate-900">{rd}%</div>
          </div>
          <div className="text-sm text-slate-700">
            <b className="text-slate-900">Successor readiness</b><br />
            {row.completed_at ? 'Transfer signed off & verified' : row.successor ? (rd >= 90 ? 'Ready to sign off (≥ 90%)' : `${90 - rd} points to the 90% bar`) : 'Choose a successor to start'}
          </div>
        </div>

        {/* Knowledge coverage per domain */}
        <div className="space-y-2.5">
          <h4 className="text-sm font-bold text-slate-800">Knowledge coverage after transfer</h4>
          {row.domains.map(d => (
            <div key={d.name}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">{d.name}</span>
                <span className={`font-bold ${scoreColor(d.coverage)}`}>{d.coverage}%</span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-500 ${d.coverage >= 90 ? 'bg-emerald-500' : d.coverage >= 70 ? 'bg-blue-500' : 'bg-amber-500'}`}
                  style={{ width: d.coverage + '%' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Timeline milestones */}
        <div className="space-y-2">
          <h4 className="text-sm font-bold text-slate-800">Timeline</h4>
          {milestones.map(([t, ok]) => (
            <div key={t} className={`flex items-center gap-2.5 text-sm ${ok ? 'text-slate-800 font-medium' : 'text-slate-400'}`}>
              {ok ? <CircleCheck size={16} className="text-emerald-500 shrink-0" /> : <Circle size={16} className="text-slate-300 shrink-0" />}
              <span>{t}</span>
            </div>
          ))}
        </div>

        <div className="space-y-2 pt-1">
          <button type="button" className={BTN2 + ' w-full'} onClick={onOpenGraph}>
            <Network size={16} />Preview Knowledge Graph
          </button>
          <Link className="block text-center text-xs font-semibold text-blue-600 hover:underline" to={'/?knowledgeRole=' + encodeURIComponent(row.id)}>
            Open in Organization Twin Dashboard →
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ───── Transfer workflow panel (left side, blue border with 5 steps) ───── */
type Action = Parameters<typeof transferAPI.act>[1];
type Input  = Parameters<typeof transferAPI.act>[2];

function TransferPanel({ row, busy, run }: { row: TransferRole; busy: boolean; run: (action: Action, data?: Input) => Promise<boolean> }) {
  const { user } = useAuth();
  const [pick, setPick] = useState('');
  const [artifact, setArtifact] = useState<TransferArtifact | null>(null);
  const [reference, setReference] = useState('');
  const [replace, setReplace] = useState(false);
  const [showGraph, setShowGraph] = useState(false);

  const locked = row.successor ? undefined : 'After step 2';
  const signed = row.artifacts.filter(a => a.signed).length;
  const prog = row.progress;
  const rd = row.readiness;
  const can = row.can_complete;
  const doneSteps = row.steps.filter(s => s.done).length;

  const gateValues: [string, string, boolean][] = [
    ['Readiness (≥ 90%)', rd + '%', rd >= 90],
    ['Plan done (≥ 80%)', prog + '%', prog >= 80],
    ['Artifacts signed', `${signed}/${row.artifacts.length}`, signed === row.artifacts.length],
  ];

  async function confirm() {
    if (await run('confirm', { target: pick })) {
      setPick('');
      setReplace(false);
    }
  }

  const blockerReasons: string[] = [];
  if (row.successor && !row.completed_at) {
    if (rd < 90) blockerReasons.push(`reach 90% readiness (+${90 - rd}%)`);
    if (prog < 80) blockerReasons.push(`complete 80% of plan steps`);
    if (signed < row.artifacts.length) blockerReasons.push(`sign all ${row.artifacts.length} artifacts (${row.artifacts.length - signed} remaining)`);
    if (!row.can_manage) blockerReasons.push(`HR/Admin approval required`);
  }

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* ── LEFT: Transfer workflow ── */}
        <div className="rounded-2xl border-2 border-blue-500 bg-white overflow-hidden shadow-sm min-w-0">
          <div className="px-5 py-4 bg-blue-50 border-b border-slate-200 flex items-center gap-3">
            <span className="text-[11px] font-extrabold tracking-[.14em] uppercase bg-blue-600 text-white px-3 py-1 rounded-md">Transfer</span>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-slate-900 truncate">{row.title}</div>
              <div className="text-xs text-slate-500">Five steps from risk to signed-off handover.</div>
            </div>
            <RiskPill row={row} />
          </div>
          <div className="p-5 space-y-6">
            {/* Step 1: Critical role & knowledge at risk */}
            <div className="space-y-3">
              <StepHead n={1} title="Critical role & knowledge at risk"
                sub={`${row.incumbent.full_name} · window ${row.window ? shortDate(row.window) : 'Unscheduled'}`} tone="blue" />
              <div className="space-y-1.5">
                {row.domains.map(d => {
                  const spof = d.holders.length <= 1;
                  return (
                    <div key={d.name} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border ${spof ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200'}`}>
                      {spof ? <TriangleAlert size={16} className="text-rose-500 shrink-0" /> : <BookOpen size={16} className="text-slate-400 shrink-0" />}
                      <span className="flex-1 text-sm font-semibold text-slate-800">{d.name}</span>
                      <span className={`text-xs ${spof ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                        bus factor {d.holders.length} · {d.holders.map(p => p.full_name.split(' ')[0]).join(', ') || 'No holders'}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button type="button" onClick={() => setShowGraph(true)}
                className="text-[11px] text-blue-600 font-semibold flex items-center gap-1.5 hover:underline">
                <Network size={13} />Inspect knowledge holders in Organization Twin graph
              </button>
            </div>

            <div className="h-px bg-slate-200" />

            {/* Step 2: Choose the successor */}
            <div className="space-y-3">
              <StepHead n={2} title="Choose the successor"
                sub="AI ranks internal talent on the knowledge this role holds."
                tone="violet" locked={row.completed_at ? 'Completed' : undefined} />
              {row.completed_at || !row.can_manage ? (
                row.successor ? (
                  <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-violet-200 bg-violet-50/40">
                    <Avatar small person={row.successor} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900">{row.successor.full_name}</div>
                      <div className="text-[11px] text-slate-500">{row.successor.role || 'Designated Successor'}</div>
                    </div>
                    <Pill cls="bg-violet-100 text-violet-700"><BadgeCheck size={12} /> Confirmed</Pill>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic">Pending HR successor selection.</p>
                )
              ) : (
                <>
                  <div className="space-y-1.5">
                    {row.candidates.map(c => {
                      const cur = row.successor?.id === c.person.id;
                      const on = pick ? pick === c.person.id : cur;
                      return (
                        <label key={c.person.id}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border-[1.5px] cursor-pointer transition-colors ${on ? 'border-violet-500 bg-violet-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                          <input type="radio" name="succPick" checked={on} disabled={busy}
                            onChange={() => setPick(c.person.id)} />
                          <Avatar small person={c.person} />
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-semibold text-slate-900">
                              {c.person.full_name}
                              {cur && <span className="text-[10px] font-bold text-violet-700 ml-1.5">CURRENT</span>}
                            </span>
                            <span className="block text-[11px] text-slate-500 truncate">
                              {c.person.role || 'Employee'} · {Object.entries(c.fit).map(([name, v]) => `${name.split(' ')[0]} ${Math.round(v * 100)}%`).join(' · ')}
                            </span>
                          </span>
                          <span className={`text-base font-extrabold ${scoreColor(c.score)}`}>{c.score}%</span>
                        </label>
                      );
                    })}
                  </div>
                  {!row.candidates.length && (
                    <p className="text-sm text-slate-500">No eligible employee has a matching skill. Review the role requirements or employee skills.</p>
                  )}
                  {pick && pick !== row.successor?.id && (
                    <button disabled={busy} className={BTN + ' !py-2 !bg-violet-600 hover:!bg-violet-500'}
                      onClick={() => row.successor ? setReplace(true) : void confirm()}>
                      <UserCheck size={16} />Confirm {row.candidates.find(c => c.person.id === pick)?.person.full_name} as successor
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="h-px bg-slate-200" />

            {/* Step 3: Knowledge transfer plan */}
            <div className="space-y-3">
              <StepHead n={3} title="Knowledge transfer plan"
                sub={row.successor ? `${doneSteps} of ${row.steps.length} steps complete · ${prog}% done` : 'Generated automatically once a successor is chosen.'}
                tone="blue" locked={locked} />
              {row.successor ? (
                <>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-blue-500 transition-all duration-500" style={{ width: prog + '%' }} />
                  </div>
                  <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
                    {row.steps.map(t => (
                      <label key={t.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" className="mt-1" checked={t.done}
                          disabled={busy || !!row.completed_at || !row.can_work}
                          onChange={() => void run('step', { target: t.id, done: !t.done })} />
                        <span className={`flex-1 text-sm ${t.done ? 'line-through text-slate-400' : 'text-slate-700'}`}>{t.title}</span>
                        <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">Wk {t.week} · {shortDate(t.due)}</span>
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-400 italic">Select and confirm a successor in Step 2 to generate the knowledge transfer schedule.</p>
              )}
            </div>

            <div className="h-px bg-slate-200" />

            {/* Step 4: Signed handover artifacts */}
            <div className="space-y-3">
              <StepHead n={4} title="Signed handover artifacts"
                sub={row.successor ? `${signed}/${row.artifacts.length} signed by both participants` : 'Runbooks and ownership records, signed by both people.'}
                tone="green" locked={locked} />
              {row.successor ? (
                <div className="space-y-2">
                  {row.artifacts.map(a => {
                    const sg = a.signed;
                    const incSigned = !!a.signers[row.incumbent.id];
                    const succSigned = !!a.signers[row.successor!.id];
                    const meSigned = !!a.signers[user?.id || ''];
                    const canUserSignNow = !sg && row.can_sign && !meSigned && !row.completed_at;
                    return (
                      <div key={a.key} className={`flex flex-wrap items-center gap-3 px-3.5 py-2.5 rounded-xl border ${sg ? 'border-slate-200 bg-white' : 'border-amber-200 bg-amber-50/40'}`}>
                        {sg ? <FileCheck size={18} className="text-emerald-600 shrink-0" /> : <FileClock size={18} className="text-amber-600 shrink-0" />}
                        <div className="flex-1 min-w-[200px]">
                          <div className="text-sm font-semibold text-slate-900">{a.name}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded ${incSigned ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                              {incSigned ? <Check size={10} /> : <Clock size={10} />}
                              {row.incumbent.full_name.split(' ')[0]}
                            </span>
                            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded ${succSigned ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                              {succSigned ? <Check size={10} /> : <Clock size={10} />}
                              {row.successor!.full_name.split(' ')[0]}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {sg ? (
                            <>
                              <Pill cls="bg-emerald-50 text-emerald-700"><BadgeCheck size={12} /> Signed</Pill>
                              <button type="button" className={BTN2 + ' !py-1 !px-2.5 !text-xs'}
                                onClick={() => { setArtifact(a); setReference(a.reference); }}>
                                View
                              </button>
                            </>
                          ) : canUserSignNow ? (
                            <button type="button" className={BTN + ' !py-1 !px-2.5 !text-xs'}
                              onClick={() => { setArtifact(a); setReference(a.reference); }}>
                              <PenLine size={13} />Sign
                            </button>
                          ) : (
                            <button type="button" className={BTN2 + ' !py-1 !px-2.5 !text-xs'}
                              onClick={() => { setArtifact(a); setReference(a.reference); }}>
                              {meSigned ? 'You signed · View' : 'View'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">Handover artifacts will be created once a successor is confirmed.</p>
              )}
            </div>

            <div className="h-px bg-slate-200" />

            {/* Step 5: Sign-off & complete */}
            <div className="space-y-3">
              <StepHead n={5} title="Sign-off & complete"
                sub="Needs readiness ≥ 90%, plan ≥ 80% done and every artifact signed."
                tone="green" locked={locked} />
              {row.successor && (
                row.completed_at ? (
                  <div role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                    <b>✓ Transfer complete.</b> {row.successor.full_name} is now a holder of {row.domains.map(d => d.name).join(', ')} in the knowledge graph; the role risk is cleared.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      {gateValues.map(([label, v, ok]) => (
                        <div key={label} className={`p-2.5 rounded-xl border ${ok ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50/40'}`}>
                          <div className="text-[10px] text-slate-500 font-medium">{label}</div>
                          <div className={`font-bold text-sm mt-0.5 ${ok ? 'text-emerald-700' : 'text-slate-900'}`}>{v}</div>
                        </div>
                      ))}
                    </div>
                    {blockerReasons.length > 0 && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        To unlock sign-off: {blockerReasons.join(' · ')}.
                      </p>
                    )}
                    <button className={BTNG + ' !py-2.5 w-full sm:w-auto'} disabled={busy || !can}
                      onClick={() => void run('complete')}>
                      <BadgeCheck size={16} />Sign off & complete transfer
                    </button>
                  </>
                )
              )}
            </div>
          </div>
        </div>

        {/* ── RIGHT: Status panel ── */}
        <StatusPanel row={row} onOpenGraph={() => setShowGraph(true)} />
      </div>

      {/* Modals */}
      <Modal isOpen={replace} onClose={() => setReplace(false)} title="Replace the confirmed successor?">
        <p className="mb-4 text-sm text-slate-600">The current pairing will be withdrawn. The new successor starts a fresh plan and needs new signatures.</p>
        <div className="flex justify-end gap-2">
          <button className={BTN2} onClick={() => setReplace(false)}>Cancel</button>
          <button disabled={busy} className={BTN + ' !bg-violet-600 hover:!bg-violet-700'} onClick={() => void confirm()}>Confirm replacement</button>
        </div>
      </Modal>

      <Modal isOpen={showGraph} onClose={() => setShowGraph(false)} title="Organization Twin · Knowledge Graph">
        <DomainGraph row={row} />
      </Modal>

      <Modal isOpen={!!artifact} onClose={() => setArtifact(null)} title={artifact?.name || 'Handover evidence'}>
        {artifact && (
          <div className="space-y-4">
            <label className="block text-sm font-semibold text-slate-800">Document reference or evidence note
              <textarea className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                rows={3} maxLength={1000}
                placeholder="e.g. Runbook v2.1 published in Confluence & walkthrough completed..."
                value={reference} readOnly={!!artifact.reference || !row.can_sign}
                onChange={e => setReference(e.target.value)} />
            </label>
            <div className="space-y-1.5">
              {Object.values(artifact.signers).length ? (
                Object.values(artifact.signers).map(s => (
                  <p key={s.at} className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                    <BadgeCheck size={14} /> Signed by {s.name} · {new Date(s.at).toLocaleString()}
                  </p>
                ))
              ) : (
                <p className="text-xs text-slate-500">No signatures recorded yet.</p>
              )}
            </div>
            {row.can_sign && !artifact.signers[user?.id || ''] && !row.completed_at ? (
              <button disabled={busy || reference.trim().length < 5} className={BTN}
                onClick={async () => { if (await run('sign', { target: artifact.key, reference })) setArtifact(null); }}>
                <PenLine size={15} /> Sign as {user?.full_name}
              </button>
            ) : (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                {artifact.signed
                  ? 'Both participants have attested to this handover artifact.'
                  : `Requires attestation from ${row.incumbent.full_name} and ${row.successor?.full_name || 'the successor'} using their own accounts.`}
              </p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

/* ───── MAIN COMPONENT ───── */
export function SuccessionTransfer() {
  const [data, setData] = useState<Awaited<ReturnType<typeof transferAPI.list>> | null>(null);
  const [params] = useSearchParams();
  const [selected, setSelected] = useState(params.get('role') || '');
  useEffect(() => { if (params.has('role')) setSelected(params.get('role') || ''); }, [params]);
  const [filter, setFilter] = useState<'all' | 'SPOF' | 'Medium' | 'Covered' | 'Transferred'>('all');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const [sync, setSync] = useState('');
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const result = await transferAPI.list();
      setData(result);
      setSync(new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }));
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { refresh().catch(e => setError(e.message)); }, [refresh]);

  const rows = data?.roles || [];
  const filteredRows = filter === 'all' ? rows : rows.filter(r => r.risk === filter);
  const row = filteredRows.find(r => r.id === selected) || rows.find(r => r.id === selected) || filteredRows[0] || rows[0];
  const paired = rows.filter(r => r.successor);
  const spof = rows.filter(r => r.risk === 'SPOF').length;
  const avgReadiness = paired.length ? Math.round(paired.reduce((n, r) => n + r.readiness, 0) / paired.length) : 0;
  const inProgress = paired.filter(r => !r.completed_at && r.steps.some(s => s.done)).length;

  async function run(action: Action, body?: Input) {
    if (!row || busy) return false;
    setBusy(true);
    setError('');
    try {
      await transferAPI.act(row, action, body);
      await refresh();
      setNotice({
        confirm: 'Successor confirmed · transfer plan generated',
        step: 'Knowledge transfer step verified',
        sign: 'Artifact digitally signed & sealed in the vault',
        complete: 'Transfer complete · the Organization Twin knowledge graph has been updated',
      }[action]);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Transfer update failed.');
      await refresh().catch(() => {});
      return false;
    } finally { setBusy(false); }
  }

  return (
    <main className="mx-auto w-full max-w-[1440px] pb-8 text-slate-900">
      {/* ── Toast notification ── */}
      {notice && (
        <div className="fixed bottom-5 right-5 z-[60] w-80 max-w-[calc(100vw-2.5rem)] animate-[fadeIn_.3s_ease]">
          <div className="bg-white border border-emerald-200 rounded-xl shadow-lg px-4 py-3 flex items-start gap-3 text-sm">
            <CircleCheck size={18} className="text-emerald-600 mt-0.5 shrink-0" />
            <div className="text-slate-700 font-medium">{notice}</div>
          </div>
        </div>
      )}

      {/* ── Error banner ── */}
      {error && (
        <div role="alert" className="mb-4 rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex items-center gap-3">
          <TriangleAlert size={18} className="shrink-0" />
          <span className="flex-1">{error}</span>
          <button className="text-blue-600 font-semibold hover:underline" onClick={() => { setError(''); refresh().catch(e => setError(e.message)); }}>Retry</button>
        </div>
      )}

      {!data ? (
        !error && <p role="status" className="text-sm text-slate-500 animate-pulse">Loading succession pipeline…</p>
      ) : (
        <>
          <PageHead sync={sync} refreshing={refreshing} onRefresh={() => refresh().catch(e => setError(e.message))} />

          {/* ── 4 KPI cards ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-6">
            <Kpi label="Critical Roles" value={String(rows.length)} icon={ShieldAlert} trend={Check}
              info={`${rows.filter(r => r.completed_at).length} transferred`} color="blue" />
            <Kpi label="SPOF Alerts" value={String(spof)} icon={TriangleAlert}
              trend={spof ? TriangleAlert : CircleCheck}
              info={spof ? 'Single holders of key knowledge' : 'None left'}
              color={spof ? 'rose' : 'emerald'} alert={spof > 0} />
            <Kpi label="Avg Successor Readiness"
              value={<>{avgReadiness}<span className="text-lg text-slate-400 font-medium">%</span></>}
              icon={Gauge} trend={Activity}
              info="Live from transfer progress" color="emerald" />
            <Kpi label="Transfers In Progress" value={String(inProgress)} icon={GitBranch} trend={TrendingUp}
              info="Knowledge moving now" color="violet" />
          </div>

          {/* ── Pipeline table ── */}
          <section className={C + ' p-5 mb-6'}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-bold text-slate-800">
                Critical roles succession pipeline <span className="font-normal text-slate-400">· click a role to open its transfer</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'SPOF', 'Medium', 'Covered', 'Transferred'] as const).map(f => {
                  const count = f === 'all' ? rows.length : rows.filter(r => r.risk === f).length;
                  return (
                    <button key={f} type="button" onClick={() => setFilter(f)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${filter === f ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                      {f === 'all' ? 'All' : f} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="overflow-x-auto scroll-thin">
              <table className="w-full text-sm min-w-[860px]">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                    <th className="py-2.5 px-3 font-semibold">Critical role</th>
                    <th className="py-2.5 px-3 font-semibold">Incumbent</th>
                    <th className="py-2.5 px-3 font-semibold">Successor</th>
                    <th className="py-2.5 px-3 font-semibold">Readiness</th>
                    <th className="py-2.5 px-3 font-semibold">Knowledge at risk</th>
                    <th className="py-2.5 px-3 font-semibold">Risk</th>
                    <th className="py-2.5 px-3 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map(r => {
                    const rr = r.readiness;
                    const active = r.id === row?.id;
                    return (
                      <tr key={r.id}
                        className={`border-b border-slate-100 cursor-pointer transition-colors ${active ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                        onClick={() => { if (!busy) setSelected(r.id); }}>
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-slate-900">{r.title}</div>
                          {r.window && <div className="text-[11px] text-slate-400">Window: {shortDate(r.window)}</div>}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2">
                            <Avatar small origin person={r.incumbent} />
                            <span className="text-slate-700 font-medium">{r.incumbent.full_name}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          {r.successor ? (
                            <div className="flex items-center gap-2">
                              <Avatar small person={r.successor} />
                              <span className="text-slate-700 font-medium">{r.successor.full_name}</span>
                            </div>
                          ) : (
                            <span className="text-rose-600 font-semibold text-xs">— Unassigned —</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${scoreBg(rr)}`} style={{ width: rr + '%' }} />
                            </div>
                            <span className={`text-xs font-bold ${scoreColor(rr)}`}>{rr}%</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 max-w-[260px]">
                          <div className="flex flex-wrap gap-1">
                            {r.domains.map(d => (
                              <Pill key={d.name} cls={d.holders.length <= 1 ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}>
                                {d.name}
                              </Pill>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-3"><RiskPill row={r} /></td>
                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <span className={`text-xs font-semibold ${active ? 'text-blue-700' : 'text-blue-600'}`}>
                            {active ? 'Open ↓' : 'Open →'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <div className="py-8 text-center text-sm text-slate-500">
                {data.can_manage ? (
                  <>No critical roles registered. <Link to="/succession/register?new=critical" className="text-blue-600 underline">Register a business-critical role</Link> to start a transfer.</>
                ) : 'No critical roles are assigned to you.'}
              </div>
            )}
            {rows.length > 0 && !filteredRows.length && (
              <div className="py-6 text-center text-sm text-slate-500">
                No roles match the <b>{filter}</b> filter. <button className="text-blue-600 font-semibold hover:underline" onClick={() => setFilter('all')}>Show all</button>
              </div>
            )}
          </section>

          {/* ── Transfer workflow + Status ── */}
          {row && <TransferPanel key={row.id} row={row} busy={busy} run={run} />}
        </>
      )}
    </main>
  );
}
