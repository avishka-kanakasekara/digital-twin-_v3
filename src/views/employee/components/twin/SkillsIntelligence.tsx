import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  Edit2,
  History,
  Loader2,
  Network,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { Skill } from '../../../../lib/api/employee';
import type { SkillHistoryEntry } from '../../../../lib/api/skills';
import { useKnowledge, useSkills } from '../../../../hooks/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { EmptyState } from '../../../../components/ui/EmptyState';

interface SkillsIntelligenceProps {
  employeeId: string;
}

const SOURCE_LABELS: Record<string, string> = {
  document: 'Document (AI)',
  assessment: 'Assessment',
  manager: 'Manager',
  milestone_evidence: 'Milestone',
  challenge: 'Challenge',
  peer: 'Peer',
  manual: 'Self-reported',
};

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const width = 56;
  const height = 18;
  const coords = points.map((val, idx) => {
    const x = (idx / (points.length - 1)) * width;
    const y = height - ((Math.max(1, Math.min(10, val)) - 1) / 9) * (height - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg width={width} height={height} className="shrink-0" aria-hidden="true">
      <polyline
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

export const SkillsIntelligence: React.FC<SkillsIntelligenceProps> = ({ employeeId }) => {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    skillsQuery,
    historyQuery,
    upsertSkill,
    updateSkill,
    deleteSkill,
    approveProposal,
    rejectProposal,
  } = useSkills(employeeId);
  const { certificationsQuery } = useKnowledge(employeeId);

  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Technical');
  const [newProf, setNewProf] = useState(6);
  const [newTarget, setNewTarget] = useState(8);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editProf, setEditProf] = useState(6);
  const [showHistory, setShowHistory] = useState(false);

  const skills = skillsQuery.data ?? [];
  const history = historyQuery.data ?? [];
  const certifications = certificationsQuery.data ?? [];

  const pendingProposals = useMemo(
    () => skills.filter((s) => !s.verified && (s.source || '').toLowerCase() === 'document'),
    [skills]
  );

  const verifiedOrActiveSkills = useMemo(
    () => skills.filter((s) => s.verified || (s.source || '').toLowerCase() !== 'document'),
    [skills]
  );

  const grouped = useMemo(() => {
    const map: Record<string, Skill[]> = {};
    for (const sk of verifiedOrActiveSkills) {
      const cat = sk.category || 'Technical';
      if (!map[cat]) map[cat] = [];
      map[cat].push(sk);
    }
    return map;
  }, [verifiedOrActiveSkills]);

  const historyBySkill = useMemo(() => {
    const map: Record<string, SkillHistoryEntry[]> = {};
    for (const h of history) {
      const key = (h.skill_name || '').toLowerCase();
      if (!map[key]) map[key] = [];
      map[key].push(h);
    }
    return map;
  }, [history]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await upsertSkill.mutateAsync({
        name: newName.trim(),
        category: newCategory,
        proficiency: newProf,
        source: 'manual',
        verified: true,
        note: 'Added manually in Skill DNA',
      });
      setNewName('');
      setShowAdd(false);
      toast.success('Skill added', `${newName.trim()} (${newProf}/10) saved and synced across modules.`);
    } catch (err) {
      toast.error('Could not add skill', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleSaveEdit = async (skill: Skill) => {
    try {
      await updateSkill.mutateAsync({
        skillId: skill.id,
        data: { proficiency: editProf, source: 'manual', note: 'Updated in Skill DNA' },
      });
      setEditingId(null);
      toast.success('Skill updated', `${skill.name} updated to ${editProf}/10.`);
    } catch (err) {
      toast.error('Failed to update skill', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleDelete = async (skill: Skill) => {
    try {
      await deleteSkill.mutateAsync(skill.id);
      toast.info('Skill removed', `${skill.name} removed from your Skill DNA.`);
    } catch (err) {
      toast.error('Failed to delete skill', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleApprove = async (proposal: Skill) => {
    try {
      await approveProposal.mutateAsync({ proposalId: proposal.id, proficiency: proposal.proficiency });
      toast.success('Skill verified', `${proposal.name} is now verified on your Skill DNA.`);
    } catch (err) {
      toast.error('Approval failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleReject = async (proposal: Skill) => {
    try {
      await rejectProposal.mutateAsync(proposal.id);
      toast.info('Proposal dismissed', `${proposal.name} was rejected.`);
    } catch (err) {
      toast.error('Rejection failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  if (skillsQuery.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
        <div className="h-48 rounded-2xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  if (skillsQuery.isError) {
    return (
      <ErrorState
        title="Could not load Skill DNA"
        message={skillsQuery.error instanceof Error ? skillsQuery.error.message : 'Failed to fetch skills.'}
        onRetry={() => skillsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* AI-Proposed Skills Review Queue */}
      {pendingProposals.length > 0 && (
        <SectionCard
          title={`AI-Proposed Skills Review Queue (${pendingProposals.length})`}
          subtitle="Extracted from uploaded documents — confirm or reject before they count as verified"
          icon={<Sparkles size={18} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingProposals.map((prop) => (
              <div
                key={prop.id}
                className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{prop.name}</p>
                  <p className="text-xs text-slate-600">
                    {prop.category || 'Technical'} · Proposed {prop.proficiency}/10 ·{' '}
                    {prop.ai_confidence ?? 70}% AI confidence
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={approveProposal.isPending}
                    onClick={() => handleApprove(prop)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    <Check size={13} /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={rejectProposal.isPending}
                    onClick={() => handleReject(prop)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100"
                  >
                    <X size={13} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Main Skill DNA */}
      <SectionCard
        title="Skill DNA (1–10 Scale)"
        subtitle="Single verified skill ledger synced with Career Coach, Learning Hub, and Knowledge"
        icon={<Network size={18} />}
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              <History size={13} /> {showHistory ? 'Hide history' : `History (${history.length})`}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
            >
              <Plus size={13} /> Add skill
            </button>
          </div>
        }
      >
        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="mb-5 rounded-xl border border-blue-200 bg-blue-50/40 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Skill name</span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Kubernetes"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Category</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="Technical">Technical</option>
                <option value="Cloud & DevOps">Cloud & DevOps</option>
                <option value="Data & AI">Data & AI</option>
                <option value="Leadership">Leadership</option>
                <option value="Domain">Domain</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Proficiency (1–10): {newProf}</span>
              <input
                type="range"
                min={1}
                max={10}
                value={newProf}
                onChange={(e) => setNewProf(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <div className="sm:col-span-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={upsertSkill.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
              >
                {upsertSkill.isPending && <Loader2 size={13} className="animate-spin" />}
                Save Skill
              </button>
            </div>
          </form>
        )}

        {verifiedOrActiveSkills.length === 0 ? (
          <EmptyState
            icon={<Network size={28} />}
            title="No skills recorded yet"
            description="Add a skill manually or upload a CV in Knowledge to extract your Skill DNA."
          />
        ) : (
          <div className="space-y-5">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  {category} ({items.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {items.map((skill) => {
                    const skHistory = (historyBySkill[skill.name.toLowerCase()] ?? [])
                      .slice(0, 6)
                      .map((h) => h.new_proficiency)
                      .reverse();
                    const isEditing = editingId === skill.id;
                    const srcLabel = SOURCE_LABELS[(skill.source || 'manual').toLowerCase()] || skill.source;

                    return (
                      <div
                        key={skill.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-bold text-slate-900">{skill.name}</span>
                              {skill.verified ? (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold"
                                  title="Verified skill"
                                >
                                  <CheckCircle2 size={10} /> Verified
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                  Unverified
                                </span>
                              )}
                              {skill.manager_validated && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold">
                                  <ShieldCheck size={10} /> Manager
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 font-medium text-slate-700">
                                {srcLabel}
                              </span>
                              {skill.ai_confidence != null && (
                                <span>{skill.ai_confidence}% conf.</span>
                              )}
                              {skill.last_updated && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock size={10} /> {new Date(skill.last_updated).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Sparkline points={skHistory} />
                            {skill.trend === 'up' && <TrendingUp size={14} className="text-emerald-600" />}
                            {skill.trend === 'down' && <TrendingDown size={14} className="text-amber-600" />}
                            <span className="text-sm font-extrabold text-slate-900">
                              {skill.proficiency}/10
                            </span>
                          </div>
                        </div>

                        {/* Bar */}
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full transition-all"
                            style={{ width: `${Math.min(100, skill.proficiency * 10)}%` }}
                          />
                        </div>

                        {isEditing ? (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="range"
                              min={1}
                              max={10}
                              value={editProf}
                              onChange={(e) => setEditProf(Number(e.target.value))}
                              className="flex-1"
                            />
                            <span className="text-xs font-bold w-10 text-right">{editProf}/10</span>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(skill)}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-1 rounded-lg border border-slate-200 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => navigate(`/learning-hub?skill=${encodeURIComponent(skill.name)}`)}
                                className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                              >
                                <BookOpen size={12} /> Close gap in Learning
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate(`/career-coach?skill=${encodeURIComponent(skill.name)}`)}
                                className="inline-flex items-center gap-1 text-indigo-700 font-semibold hover:underline"
                              >
                                <Crosshair size={12} /> Career
                              </button>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Edit ${skill.name}`}
                                onClick={() => {
                                  setEditingId(skill.id);
                                  setEditProf(skill.proficiency);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${skill.name}`}
                                onClick={() => handleDelete(skill)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {showHistory && (
          <div className="mt-5 pt-4 border-t border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Skill Change Audit History
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No skill history entries recorded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {history.slice(0, 15).map((h) => (
                  <li key={h.id} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-semibold text-slate-900">{h.skill_name}</span>{' '}
                      <span className="text-slate-600">
                        ({h.previous_proficiency ?? '—'} → {h.new_proficiency}/10)
                      </span>{' '}
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {h.source}
                      </span>
                      {h.note && <span className="text-slate-500 ml-1.5">· {h.note}</span>}
                    </div>
                    <span className="text-slate-400 shrink-0">
                      {new Date(h.created_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </SectionCard>

      {/* Certifications inside Skills */}
      <SectionCard
        title="Certifications"
        subtitle="Verified credentials attached to your Skill DNA"
        icon={<Award size={18} />}
      >
        {certifications.length === 0 ? (
          <EmptyState
            title="No certifications yet"
            description="Upload a certificate in Knowledge or add one via Learning Hub."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {certifications.map((cert: Record<string, unknown>, idx) => (
              <div
                key={String(cert.id ?? idx)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
              >
                <p className="font-bold text-slate-900">{String(cert.name || cert.title || 'Certification')}</p>
                <p className="text-slate-500 mt-0.5">
                  {String(cert.issuer || 'Verified Credential')}
                  {cert.date_obtained ? ` · ${String(cert.date_obtained)}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
