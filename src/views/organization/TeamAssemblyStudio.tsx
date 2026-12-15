import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Send,
  RefreshCw,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  Check,
  Users,
  ShieldCheck,
  Plus,
  X,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { saveNotification } from '../../lib/roleNotificationsStore';
import {
  teamBuilderAPI,
  type TbCatalogue,
  type TbOption,
  type TbRun,
  type TbSkillRequirement,
} from '../../lib/api';

type SkillPriority = 'mandatory' | 'important' | 'optional';

const PRIORITY_STYLE: Record<SkillPriority, string> = {
  mandatory: 'bg-rose-50 text-rose-700 border-rose-200',
  important: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  optional: 'bg-slate-50 text-slate-600 border-slate-200',
};

export const TeamAssemblyStudio: React.FC = () => {
  const { skills: adminSkills, projectTypes, roles: adminRoles, horizons } = useSettings();

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [catalogue, setCatalogue] = useState<TbCatalogue | null>(null);
  const [loadingCatalogue, setLoadingCatalogue] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Project Definition Inputs (populated dynamically from Admin Settings & DB catalogue)
  const [projectName, setProjectName] = useState('');
  const [projectType, setProjectType] = useState('');
  const [deliveryWindow, setDeliveryWindow] = useState('');
  const [headcount, setHeadcount] = useState<number>(4);
  const [allocationPct, setAllocationPct] = useState<number>(60);
  const [teamObjective, setTeamObjective] = useState('');
  const [strategicContext, setStrategicContext] = useState('');

  // Dynamic Skills & Roles Requirements
  const [skillRequirements, setSkillRequirements] = useState<TbSkillRequirement[]>([]);
  const [skillSearch, setSkillSearch] = useState('');
  const [selectedSkillPriority, setSelectedSkillPriority] = useState<SkillPriority>('mandatory');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [roleToAdd, setRoleToAdd] = useState('');

  // Optimization Run & Selection State
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [isAssembling, setIsAssembling] = useState(false);
  const [optimizationRun, setOptimizationRun] = useState<TbRun | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [acceptSmaller, setAcceptSmaller] = useState(true);
  const [invitedMemberIds, setInvitedMemberIds] = useState<string[]>([]);
  const [assembledOptionIds, setAssembledOptionIds] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Load live backend catalogue and latest run (if exists)
  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      setLoadingCatalogue(true);
      setLoadError(null);
      try {
        const [cat, runsRes] = await Promise.all([
          teamBuilderAPI.catalogue(),
          teamBuilderAPI.runs().catch(() => ({ runs: [] })),
        ]);
        if (!active) return;
        setCatalogue(cat);

        if (cat.skills.length > 0) {
          setSkillRequirements((prev) =>
            prev.length > 0
              ? prev
              : cat.skills.slice(0, 4).map((s, idx) => ({
                  name: s.name,
                  priority: idx < 2 ? 'mandatory' : 'important',
                }))
          );
        }

        if (cat.projects.length > 0) {
          setProjectName((prev) => prev || cat.projects[0].name);
        }

        const latestRunId = runsRes?.runs?.[0]?.run_id;
        if (latestRunId) {
          try {
            const runData = await teamBuilderAPI.run(latestRunId);
            if (!active) return;
            setOptimizationRun(runData);
            if (runData.options?.length > 0) {
              setSelectedOptionId(runData.options[0].id);
            }
          } catch {
            // Latest run lookup is optional; user can synthesize a fresh run
          }
        }
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load Team Assembly catalog');
      } finally {
        if (active) setLoadingCatalogue(false);
      }
    };
    loadInitial();
    return () => {
      active = false;
    };
  }, []);

  // Hydrate Admin Settings defaults dynamically when loaded
  useEffect(() => {
    if (!projectType && projectTypes.length > 0) {
      setProjectType(projectTypes[0]);
    }
  }, [projectType, projectTypes]);

  useEffect(() => {
    if (!deliveryWindow && horizons.length > 0) {
      setDeliveryWindow(horizons[0].label);
    }
  }, [deliveryWindow, horizons]);

  useEffect(() => {
    if (selectedRoles.length === 0 && adminRoles.length > 0) {
      setSelectedRoles(adminRoles.slice(0, 3).map((r) => r.title));
    }
  }, [selectedRoles.length, adminRoles]);

  // Merged live skill pool (Admin Settings + DB catalogue)
  const mergedSkills = useMemo(() => {
    const counts = new Map<string, number>();
    (catalogue?.skills || []).forEach((s) => {
      counts.set(s.name, s.employees);
    });
    adminSkills.forEach((name) => {
      if (!counts.has(name)) counts.set(name, 0);
    });
    return Array.from(counts.entries()).map(([name, employees]) => ({ name, employees }));
  }, [catalogue?.skills, adminSkills]);

  const filteredAvailableSkills = useMemo(() => {
    const existing = new Set(skillRequirements.map((s) => s.name.toLowerCase()));
    const q = skillSearch.trim().toLowerCase();
    return mergedSkills
      .filter((s) => !existing.has(s.name.toLowerCase()))
      .filter((s) => !q || s.name.toLowerCase().includes(q))
      .slice(0, 14);
  }, [mergedSkills, skillRequirements, skillSearch]);

  const selectedOption: TbOption | null = useMemo(() => {
    if (!optimizationRun?.options?.length) return null;
    return (
      optimizationRun.options.find((opt) => opt.id === selectedOptionId) ||
      optimizationRun.options[0]
    );
  }, [optimizationRun, selectedOptionId]);

  const handleAddSkill = (skillName: string) => {
    const clean = skillName.trim();
    if (!clean) return;
    if (skillRequirements.some((s) => s.name.toLowerCase() === clean.toLowerCase())) return;
    setSkillRequirements((prev) => [...prev, { name: clean, priority: selectedSkillPriority }]);
    setSkillSearch('');
  };

  const handleRemoveSkill = (skillName: string) => {
    setSkillRequirements((prev) => prev.filter((s) => s.name !== skillName));
  };

  const handleCyclePriority = (skillName: string) => {
    const order: SkillPriority[] = ['mandatory', 'important', 'optional'];
    setSkillRequirements((prev) =>
      prev.map((s) => {
        if (s.name !== skillName) return s;
        const nextIdx = (order.indexOf(s.priority) + 1) % order.length;
        return { ...s, priority: order[nextIdx] };
      })
    );
  };

  const handleAddRole = (roleName: string) => {
    const clean = roleName.trim();
    if (!clean || selectedRoles.includes(clean)) return;
    setSelectedRoles((prev) => [...prev, clean]);
    setRoleToAdd('');
  };

  const handleRemoveRole = (roleName: string) => {
    setSelectedRoles((prev) => prev.filter((r) => r !== roleName));
  };

  const handleSynthesizeTeam = async () => {
    const trimmedName = projectName.trim();
    if (trimmedName.length < 3) {
      showToast('Please enter a project name with at least 3 characters.');
      return;
    }
    if (skillRequirements.length === 0) {
      showToast('Select at least one required capability before synthesizing.');
      return;
    }

    setIsSynthesizing(true);
    try {
      const payload = {
        project_name: trimmedName,
        objective: teamObjective.trim() || undefined,
        project_type: projectType || undefined,
        headcount: Math.max(2, Math.min(10, Number(headcount) || 4)),
        allocation_pct: Math.max(10, Math.min(100, Number(allocationPct) || 60)),
        context:
          [strategicContext.trim(), deliveryWindow ? `Delivery window: ${deliveryWindow}` : '']
            .filter(Boolean)
            .join(' · ') || undefined,
        skills: skillRequirements,
        roles: selectedRoles,
      };

      const run = await teamBuilderAPI.optimize(payload);
      setOptimizationRun(run);
      const firstOption = run.options?.[0] || null;
      setSelectedOptionId(firstOption?.id || null);
      setCurrentStep(2);
      showToast(
        firstOption
          ? `Synthesized ${run.options.length} optimized team configuration(s) from live workforce telemetry.`
          : 'Optimization finished with no matching candidate sets — try relaxing skill requirements.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Team optimization request failed.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleInviteMember = async (
    employeeId: string,
    employeeName: string,
    roleTitle: string,
    fitScore: number,
    matchedSkills: string[]
  ) => {
    if (!selectedOption) return;
    await saveNotification({
      id: `notif-team-${selectedOption.id}-${employeeId}-${Date.now()}`,
      type: 'team_assembly_invite',
      roleTitle: roleTitle || 'Squad Specialist',
      department: projectType || 'Cross-Functional Team',
      source: 'AI Team Assembly Studio',
      employeeId,
      employeeName,
      fitScore: Math.round(fitScore),
      matchedSkills,
      skillGaps: selectedOption.uncovered.map((u) => u.skill),
      timestamp: new Date().toISOString(),
      status: 'unread',
      description: `Selected for ${projectName} (${selectedOption.name}) at ${allocationPct}% allocation.`,
    });
    setInvitedMemberIds((prev) => (prev.includes(employeeId) ? prev : [...prev, employeeId]));
    showToast(`Invitation queued for ${employeeName}.`);
  };

  const handleAssembleAndInviteAll = async () => {
    if (!selectedOption) return;
    setIsAssembling(true);
    try {
      const assembled = await teamBuilderAPI.assemble(selectedOption.id, acceptSmaller);
      setAssembledOptionIds((prev) => (prev.includes(assembled.id) ? prev : [...prev, assembled.id]));

      // Sync updated option back into run state
      setOptimizationRun((prev) =>
        prev
          ? {
              ...prev,
              options: prev.options.map((opt) => (opt.id === assembled.id ? assembled : opt)),
            }
          : prev
      );

      // Dispatch role notifications for every selected member
      for (const member of assembled.members) {
        if (!invitedMemberIds.includes(member.employee_id)) {
          await saveNotification({
            id: `notif-team-${assembled.id}-${member.employee_id}-${Date.now()}`,
            type: 'team_assembly_invite',
            roleTitle: member.role || 'Team Member',
            department: member.department || projectType || 'Cross-Functional',
            source: 'AI Team Assembly Studio',
            employeeId: member.employee_id,
            employeeName: member.full_name || member.employee_id,
            fitScore: Math.round(member.requirement_score),
            matchedSkills: member.matched.map((m) => m.skill),
            skillGaps: assembled.uncovered.map((u) => u.skill),
            timestamp: new Date().toISOString(),
            status: 'unread',
            description: `Team assembled for ${projectName} (${assembled.name}).`,
          });
        }
      }
      setInvitedMemberIds((prev) => [
        ...new Set([...prev, ...assembled.members.map((m) => m.employee_id)]),
      ]);
      showToast(`Team "${assembled.name}" assembled and member invitations dispatched.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to assemble team option.');
    } finally {
      setIsAssembling(false);
    }
  };

  const recommendationPct =
    selectedOption?.metrics?.recommendation_score != null
      ? Math.round(selectedOption.metrics.recommendation_score)
      : null;
  const mandatoryPct =
    selectedOption?.metrics?.mandatory_coverage != null
      ? Math.round(selectedOption.metrics.mandatory_coverage)
      : null;
  const capacityPct =
    selectedOption?.metrics?.capacity_fit != null
      ? Math.round(selectedOption.metrics.capacity_fit)
      : null;
  const successProbPct =
    selectedOption?.prediction?.probability != null
      ? Math.round(selectedOption.prediction.probability * 100)
      : null;

  return (
    <div className="space-y-6 pb-12">
      {/* Stepper Toolbar */}
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs">
          {[
            { step: 1 as const, label: '1. Scope & Skills' },
            { step: 2 as const, label: '2. Optimal Roster' },
            { step: 3 as const, label: '3. Review & Assemble' },
          ].map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => {
                if (item.step === 1 || optimizationRun) setCurrentStep(item.step);
              }}
              disabled={item.step > 1 && !optimizationRun}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                currentStep === item.step
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs border border-indigo-100'
                  : item.step > 1 && !optimizationRun
                  ? 'text-slate-300 cursor-not-allowed'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Toast */}
      {toastMessage && (
        <div className="bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between text-xs font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button type="button" onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-2xl flex items-center gap-2.5 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Workforce Catalogue Status Bar */}
      {catalogue && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Active Talent Pool</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">{catalogue.workforce.active} Staff</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">With Capacity Data</div>
            <div className="text-lg font-bold text-emerald-700 mt-0.5">{catalogue.workforce.with_capacity} Staff</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Verified Skills</div>
            <div className="text-lg font-bold text-indigo-700 mt-0.5">{mergedSkills.length} Skills</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Tracked Projects</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">{catalogue.projects.length} Active</div>
          </div>
        </div>
      )}

      {/* STEP 1: Scope, Roles & Required Capabilities */}
      {currentStep === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Project Configuration */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">1. Initiative Scope & Parameters</h2>
              {loadingCatalogue && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Syncing catalog...
                </span>
              )}
            </div>

            {catalogue && catalogue.projects.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Quick-Load Tracked Initiatives
                </div>
                <div className="flex flex-wrap gap-2">
                  {catalogue.projects.slice(0, 6).map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => setProjectName(proj.name)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        projectName === proj.name
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {proj.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Project / Squad Name</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Enter initiative or project name..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Project Type</label>
                  <select
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                  >
                    {projectTypes.length === 0 && <option value="">Manage Project Types in Admin Settings</option>}
                    {projectTypes.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Delivery Horizon</label>
                  <select
                    value={deliveryWindow}
                    onChange={(e) => setDeliveryWindow(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                  >
                    {horizons.length === 0 && <option value="">Manage Horizons in Admin Settings</option>}
                    {horizons.map((h) => (
                      <option key={h.id} value={h.label}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Target Headcount ({headcount} Members)
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={1}
                    value={headcount}
                    onChange={(e) => setHeadcount(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                  <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
                    <span>2</span>
                    <span>6</span>
                    <span>10</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Required Allocation ({allocationPct}% per Member)
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={10}
                    value={allocationPct}
                    onChange={(e) => setAllocationPct(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                  <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
                    <span>10%</span>
                    <span>50%</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Delivery Objective</label>
                <textarea
                  rows={2}
                  value={teamObjective}
                  onChange={(e) => setTeamObjective(e.target.value)}
                  placeholder="Describe what this team needs to build or deliver..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Strategic Context (Optional)</label>
                <input
                  type="text"
                  value={strategicContext}
                  onChange={(e) => setStrategicContext(e.target.value)}
                  placeholder="Alignment pillar, deadline notes, or operational priority..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                />
              </div>
            </div>
          </div>

          {/* Right: Dynamic Skills & Roles Requirements */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">2. Required Capabilities & Roles</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Click any added skill to cycle priority (`mandatory` → `important` → `optional`).
                </p>
              </div>

              {/* Selected Skills */}
              <div className="flex flex-wrap gap-2 min-h-[44px] p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                {skillRequirements.length === 0 ? (
                  <span className="text-xs text-slate-400">No skills selected yet. Add skills below.</span>
                ) : (
                  skillRequirements.map((req) => (
                    <div
                      key={req.name}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-semibold ${PRIORITY_STYLE[req.priority]}`}
                    >
                      <button
                        type="button"
                        onClick={() => handleCyclePriority(req.name)}
                        title="Click to cycle priority"
                        className="hover:underline"
                      >
                        {req.name} · {req.priority}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(req.name)}
                        className="opacity-70 hover:opacity-100"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Skill Picker */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={skillSearch}
                    onChange={(e) => setSkillSearch(e.target.value)}
                    placeholder="Filter or add skill..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <select
                    value={selectedSkillPriority}
                    onChange={(e) => setSelectedSkillPriority(e.target.value as SkillPriority)}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700"
                  >
                    <option value="mandatory">Mandatory</option>
                    <option value="important">Important</option>
                    <option value="optional">Optional</option>
                  </select>
                  {skillSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddSkill(skillSearch)}
                      className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pt-1">
                  {filteredAvailableSkills.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => handleAddSkill(s.name)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors"
                    >
                      + {s.name} {s.employees > 0 ? `(${s.employees})` : ''}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Roles */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Target Squad Roles</label>
                <div className="flex flex-wrap gap-1.5">
                  {selectedRoles.map((r) => (
                    <span
                      key={r}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-violet-50 text-violet-700 border border-violet-200 text-xs font-medium"
                    >
                      {r}
                      <button type="button" onClick={() => handleRemoveRole(r)} className="hover:text-violet-900">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <select
                    value={roleToAdd}
                    onChange={(e) => {
                      if (e.target.value) handleAddRole(e.target.value);
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white text-slate-700"
                  >
                    <option value="">+ Add role from Admin Settings...</option>
                    {adminRoles
                      .filter((r) => !selectedRoles.includes(r.title))
                      .map((r) => (
                        <option key={r.id} value={r.title}>
                          {r.title}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSynthesizeTeam}
              disabled={isSynthesizing}
              className="w-full py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              {isSynthesizing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Running Optimization Engine...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Synthesize Optimal Team
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Optimization Results & Roster Inspection */}
      {currentStep === 2 && optimizationRun && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Adjust Scope & Skills
            </button>

            <div className="flex flex-wrap gap-2">
              {optimizationRun.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOptionId(opt.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    selectedOption?.id === opt.id
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {opt.name} ({opt.metrics?.recommendation_score != null ? `${Math.round(opt.metrics.recommendation_score)}%` : '—'})
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              disabled={!selectedOption}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              Review & Assemble <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!selectedOption ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
              No feasible team options returned for the current constraints. Try widening allocation or lowering mandatory skills.
            </div>
          ) : (
            <>
              {/* ML + Coverage Metrics Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Recommendation Score</div>
                  <div className="text-2xl font-bold text-indigo-700 mt-1">
                    {recommendationPct != null ? `${recommendationPct}%` : '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 capitalize">{selectedOption.feasibility.replace(/_/g, ' ')}</div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Mandatory Coverage</div>
                  <div className="text-2xl font-bold text-emerald-700 mt-1">
                    {mandatoryPct != null ? `${mandatoryPct}%` : '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selectedOption.actual_headcount ?? selectedOption.members.length} of{' '}
                    {selectedOption.requested_headcount ?? headcount} seats filled
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">ML Team Success Prediction</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    {successProbPct != null ? `${successProbPct}%` : selectedOption.prediction?.display_label || 'Pending'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selectedOption.prediction?.display_label || 'LogisticRegression predictor'}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Skill-Fit ML Score</div>
                  <div className="text-2xl font-bold text-violet-700 mt-1">
                    {selectedOption.skill_model?.score != null ? `${Math.round(selectedOption.skill_model.score)}%` : '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {capacityPct != null ? `Capacity Fit: ${capacityPct}%` : selectedOption.skill_model?.label || ''}
                  </div>
                </div>
              </div>

              {(selectedOption.warnings.length > 0 || selectedOption.uncovered.length > 0) && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 space-y-1">
                  {selectedOption.uncovered.length > 0 && (
                    <div>
                      <strong>Uncovered Skills:</strong>{' '}
                      {selectedOption.uncovered.map((u) => `${u.skill} (${u.priority})`).join(', ')}
                    </div>
                  )}
                  {selectedOption.warnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}

              {/* Selected Member Roster */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {selectedOption.members.map((member) => {
                  const isInvited = invitedMemberIds.includes(member.employee_id);
                  return (
                    <div
                      key={member.employee_id}
                      className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">
                              {member.full_name || member.employee_id}
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700">
                              {Math.round(member.requirement_score)}% Match
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {member.role || 'Role Unassigned'} · {member.department || 'General'}
                          </div>
                        </div>

                        <span className="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-slate-100 text-slate-700 capitalize">
                          {member.capacity_status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">{member.explanation}</p>

                      <div className="flex flex-wrap gap-1.5">
                        {member.matched.map((m) => (
                          <span
                            key={`${member.employee_id}-${m.skill}`}
                            className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-medium"
                          >
                            {m.skill} {m.proficiency != null ? `L${m.proficiency}` : ''}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <span className="text-[11px] text-slate-400">ID: {member.employee_id}</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleInviteMember(
                              member.employee_id,
                              member.full_name || member.employee_id,
                              member.role || 'Team Member',
                              member.requirement_score,
                              member.matched.map((m) => m.skill)
                            )
                          }
                          disabled={isInvited}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                            isInvited
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          {isInvited ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Invited
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" /> Send Coach Invite
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* STEP 3: Executive Verification & Team Assembly */}
      {currentStep === 3 && selectedOption && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Roster
            </button>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-4 h-4" /> Option: {selectedOption.name}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Overall Recommendation</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {recommendationPct != null ? `${recommendationPct}%` : '—'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{selectedOption.rationale}</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Headcount & Coverage</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {selectedOption.members.length} / {selectedOption.requested_headcount ?? headcount} Members
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Mandatory Coverage: {mandatoryPct != null ? `${mandatoryPct}%` : 'N/A'}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Predicted Outcome</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {selectedOption.prediction?.display_label || 'Pending Evaluation'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {successProbPct != null ? `Estimated success probability: ${successProbPct}%` : 'Live model inference'}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptSmaller}
                onChange={(e) => setAcceptSmaller(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Allow assembling team even if available roster is smaller than target headcount
            </label>

            <button
              type="button"
              onClick={handleAssembleAndInviteAll}
              disabled={isAssembling || assembledOptionIds.includes(selectedOption.id)}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm"
            >
              {isAssembling ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Provisioning Team...
                </>
              ) : assembledOptionIds.includes(selectedOption.id) ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> Team Assembled & Invites Sent
                </>
              ) : (
                <>
                  <Users className="w-4 h-4" /> Assemble Team & Dispatch Invitations
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
