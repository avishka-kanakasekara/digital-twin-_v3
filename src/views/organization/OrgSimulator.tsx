import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Users, DollarSign, Clock, Coins, Sliders, TrendingUp, CheckCircle,
  Lock, RefreshCw, ArrowDownRight, ShieldCheck, X, ChevronDown, Building2,
  Cpu, Workflow, Cloud, Globe2, AlertTriangle
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import api, { type ScenarioRecord, type ScenarioSimulationResult } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import { QuickAddDepartmentModal } from '../../components/QuickAddDepartmentModal';

export interface OrgUnitOption {
  id: string;
  name: string;
  fteCount: number;
  head: string;
}

export const OrgSimulator: React.FC = () => {
  const { user } = useAuth();
  const { departments: settingsDepartments, horizons } = useSettings();
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);

  // Live Catalog State from Backend
  const [scenarios, setScenarios] = useState<ScenarioRecord[]>([]);
  const [backendOrgUnits, setBackendOrgUnits] = useState<OrgUnitOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<ScenarioSimulationResult | null>(null);

  // Global Filters & Scenario Context
  const [selectedScenario, setSelectedScenario] = useState<string>('');
  const [selectedOrgUnit, setSelectedOrgUnit] = useState<string>('ALL');
  const [selectedHorizonId, setSelectedHorizonId] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Precision What-If Levers (initialized from selected scenario's variables)
  const [automationShare, setAutomationShare] = useState<number>(0);
  const [headcountDeltaPct, setHeadcountDeltaPct] = useState<number>(0);
  const [reskillingRate, setReskillingRate] = useState<number>(0);
  const [attritionRate, setAttritionRate] = useState<number>(8.0);
  const [offshoringRate, setOffshoringRate] = useState<number>(0);
  const [wageInflation, setWageInflation] = useState<number>(4.0);
  const [activeArchetype, setActiveArchetype] = useState<string>('scenario');

  // Modals State
  const [isFreezeModalOpen, setIsFreezeModalOpen] = useState<boolean>(false);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState<boolean>(false);
  const [freezeTag, setFreezeTag] = useState<string>('');
  const [promoteJustification, setPromoteJustification] = useState<string>('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const triggerToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  const applyScenarioDefaults = useCallback((scen: ScenarioRecord) => {
    const vars = scen.variables || [];
    const getVarPct = (type: string, fallbackPct: number) => {
      const found = vars.find((v) => v.variable_type === type);
      return found && typeof found.value === 'number' ? Math.round(found.value * 1000) / 10 : fallbackPct;
    };
    const autoPct = getVarPct('Automation share', 20);
    const reskillPct = getVarPct('Reskilling rate', 10);
    const attrPct = getVarPct('Attrition rate', 8);
    const hirePct = getVarPct('Hiring rate', 5);
    const derivedHcDelta = Math.round(hirePct - attrPct - autoPct * 0.25);

    setAutomationShare(autoPct);
    setReskillingRate(reskillPct);
    setAttritionRate(attrPct);
    setHeadcountDeltaPct(Math.max(-25, Math.min(20, derivedHcDelta)));
    setOffshoringRate(scen.scenario_type === 'Outsourcing' ? 25 : 0);
    setWageInflation(4.0);
    setActiveArchetype('scenario');
  }, []);

  // Load Scenarios & Org Units from backend on mount
  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    Promise.allSettled([api.scenario.getScenarios(), api.scenario.getOrgUnits()])
      .then(([scenRes, ouRes]) => {
        if (!active) return;
        if (scenRes.status === 'fulfilled' && Array.isArray(scenRes.value)) {
          setScenarios(scenRes.value);
          if (scenRes.value.length > 0) {
            const first = scenRes.value[0];
            setSelectedScenario(first.scenario_id);
            setSelectedOrgUnit(first.org_unit_id || 'ALL');
            applyScenarioDefaults(first);
          }
        }
        if (ouRes.status === 'fulfilled' && Array.isArray(ouRes.value)) {
          setBackendOrgUnits(
            ouRes.value.map((u) => ({
              id: u.org_unit_id,
              name: u.org_unit_name,
              fteCount: u.headcount_current || 0,
              head: u.head || 'Unit Lead',
            }))
          );
        }
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyScenarioDefaults]);

  // Sync default horizon when horizons load from Admin Settings
  useEffect(() => {
    if (horizons.length > 0 && !selectedHorizonId) {
      setSelectedHorizonId(horizons[0].id);
    }
  }, [horizons, selectedHorizonId]);

  const activeHorizon = useMemo(
    () => horizons.find((h) => h.id === selectedHorizonId) || horizons[0],
    [horizons, selectedHorizonId]
  );

  const orgUnitOptions = useMemo<OrgUnitOption[]>(() => {
    const totalFte = backendOrgUnits.reduce((sum, u) => sum + u.fteCount, 0);
    const list: OrgUnitOption[] = [
      { id: 'ALL', name: `Enterprise (${totalFte || backendOrgUnits.length} FTEs)`, fteCount: totalFte, head: 'Enterprise' },
      ...backendOrgUnits,
    ];
    const existingNames = new Set(list.map((u) => u.name.toLowerCase()));
    settingsDepartments.forEach((d) => {
      if (!existingNames.has(d.name.toLowerCase())) {
        list.push({
          id: d.id,
          name: d.name,
          fteCount: d.memberCount || 0,
          head: d.head || 'Department Head',
        });
      }
    });
    return list;
  }, [backendOrgUnits, settingsDepartments]);

  // Execute real backend causal + ML simulation whenever scenario/levers/unit/horizon change
  useEffect(() => {
    if (!selectedScenario) return;
    let active = true;
    const timer = setTimeout(() => {
      setSimulating(true);
      api.scenario
        .simulateScenario(selectedScenario, {
          automation_share: automationShare / 100,
          reskilling_rate: reskillingRate / 100,
          attrition_rate: attritionRate / 100,
          offshoring_rate: offshoringRate / 100,
          wage_inflation: wageInflation / 100,
          headcount_delta_pct: headcountDeltaPct,
          org_unit_id: selectedOrgUnit,
          horizon_start_fy: activeHorizon?.start_fy,
          horizon_end_fy: activeHorizon?.end_fy,
        })
        .then((res) => {
          if (active && res) setSimResult(res);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSimulating(false);
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    selectedScenario,
    selectedOrgUnit,
    activeHorizon,
    automationShare,
    headcountDeltaPct,
    reskillingRate,
    attritionRate,
    offshoringRate,
    wageInflation,
  ]);

  const [activeChartMetric, setActiveChartMetric] = useState<'headcount' | 'cost' | 'savings'>('headcount');

  const handleSelectScenario = (scenId: string) => {
    setSelectedScenario(scenId);
    const scen = scenarios.find((s) => s.scenario_id === scenId);
    if (scen) {
      setSelectedOrgUnit(scen.org_unit_id || 'ALL');
      applyScenarioDefaults(scen);
      triggerToast(`Loaded ${scen.scenario_id} · ${scen.scenario_name}`);
    }
  };

  const applyArchetype = (type: string) => {
    setActiveArchetype(type);
    if (type === 'genai') {
      setAutomationShare(40);
      setHeadcountDeltaPct(-16);
      setReskillingRate(14);
      setOffshoringRate(10);
      triggerToast('Applied Preset: Digital Operations');
    } else if (type === 'auto') {
      setAutomationShare(30);
      setHeadcountDeltaPct(-12);
      setReskillingRate(8);
      setOffshoringRate(5);
      triggerToast('Applied Preset: Process Automation');
    } else if (type === 'cloud') {
      setAutomationShare(20);
      setHeadcountDeltaPct(-6);
      setReskillingRate(12);
      setOffshoringRate(8);
      triggerToast('Applied Preset: Cloud & DevOps');
    } else if (type === 'offshore') {
      setAutomationShare(15);
      setHeadcountDeltaPct(-10);
      setReskillingRate(5);
      setOffshoringRate(25);
      triggerToast('Applied Preset: Shared Services');
    }
  };

  const resetToBaseline = () => {
    const scen = scenarios.find((s) => s.scenario_id === selectedScenario);
    if (scen) {
      applyScenarioDefaults(scen);
    } else {
      setAutomationShare(0);
      setHeadcountDeltaPct(0);
      setReskillingRate(4);
      setAttritionRate(8);
      setOffshoringRate(0);
      setWageInflation(4);
    }
    triggerToast('Reset simulator levers to active scenario baseline');
  };

  const handleConfirmFreeze = async () => {
    setSubmittingAction(true);
    try {
      const snap = await api.scenario.freezeSnapshot({
        org_unit_id: selectedOrgUnit,
        headcount_current: simResult?.baseline.headcount,
        run_cost_annual_lkr: simResult?.baseline.run_cost_annual_lkr,
        capability_gap: simResult?.baseline.capability_gap,
      });
      setIsFreezeModalOpen(false);
      triggerToast(`Baseline Snapshot ${snap.snapshot_id} frozen (${snap.org_unit_name || selectedOrgUnit}).`);
    } catch (err: any) {
      triggerToast(err?.message || 'Unable to freeze baseline snapshot.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleConfirmPromote = async () => {
    if (!selectedScenario) return;
    setSubmittingAction(true);
    try {
      const res = await api.scenario.promoteScenario(selectedScenario, {
        action: 'promote',
        actor_employee_id: user?.id || 'ADMIN',
        actor_role: user?.access_role || 'admin',
        comment: promoteJustification.trim() || undefined,
      });
      setScenarios((prev) =>
        prev.map((s) => (s.scenario_id === selectedScenario ? { ...s, promotion_status: res.current_status } : s))
      );
      setIsPromoteModalOpen(false);
      triggerToast(`Scenario ${selectedScenario} promoted (${res.current_status}). Audit trail logged.`);
    } catch (err: any) {
      triggerToast(err?.message || 'Unable to promote scenario.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Live metrics directly from backend simulation payload
  const baselineHC = simResult?.baseline.headcount ?? 0;
  const baselineCostM = Number(((simResult?.baseline.run_cost_annual_lkr ?? 0) / 1_000_000).toFixed(1));
  const simulatedHC = simResult?.simulation_summary.projected_headcount_end ?? 0;
  const hcDelta = simResult?.simulation_summary.headcount_variance ?? 0;
  const hcDeltaPct = baselineHC > 0 ? Math.round((hcDelta / baselineHC) * 100) : 0;

  const simulatedCostM = Number(((simResult?.simulation_summary.projected_run_cost_annual_lkr ?? 0) / 1_000_000).toFixed(1));
  const costVarianceM = Number(((simResult?.simulation_summary.cost_variance_lkr ?? 0) / 1_000_000).toFixed(1));
  const annualSavingsM = Number((-costVarianceM).toFixed(1));
  const savingsPct = simResult?.simulation_summary.cost_variance_pct ?? 0;

  const transitionCostM = Number(((simResult?.simulation_summary.total_transition_cost_lkr ?? 0) / 1_000_000).toFixed(1));
  const paybackMonths = simResult?.simulation_summary.break_even_months ?? null;

  const chartData = useMemo(() => {
    if (!simResult) return [];
    const baseRow = {
      year: 'Baseline',
      baselineHC: simResult.baseline.headcount,
      simulatedHC: simResult.baseline.headcount,
      baselineCost: Math.round(simResult.baseline.run_cost_annual_lkr / 1_000_000),
      simulatedCost: Math.round(simResult.baseline.run_cost_annual_lkr / 1_000_000),
      savings: 0,
    };
    const yearly = (simResult.yearly_projections || []).map((y) => ({
      year: y.fiscal_year,
      baselineHC: y.baseline_headcount,
      simulatedHC: y.headcount,
      baselineCost: Math.round(y.baseline_run_cost_lkr / 1_000_000),
      simulatedCost: Math.round(y.run_cost_annual_lkr / 1_000_000),
      savings: Math.max(0, Math.round((y.baseline_run_cost_lkr - y.run_cost_annual_lkr) / 1_000_000)),
    }));
    return [baseRow, ...yearly];
  }, [simResult]);

  return (
    <div className="flex flex-col gap-4 w-full pb-12 text-slate-800">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold animate-fade-in border border-slate-700">
          <CheckCircle size={15} className="text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Unified Simulation Controls Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative inline-flex items-center">
              <Sliders size={13} className="text-slate-400 pointer-events-none absolute left-3" />
              <select
                aria-label="Select scenario"
                value={selectedScenario}
                onChange={(e) => handleSelectScenario(e.target.value)}
                disabled={catalogLoading || scenarios.length === 0}
                className="h-9 pl-8.5 pr-8 bg-slate-50/70 hover:bg-slate-100 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none transition-colors max-w-[260px] truncate"
              >
                {scenarios.length === 0 && <option value="">{catalogLoading ? 'Loading scenarios...' : 'No scenarios available'}</option>}
                {scenarios.map((scen) => (
                  <option key={scen.scenario_id} value={scen.scenario_id}>
                    {scen.scenario_id} · {scen.scenario_name}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            <div className="relative inline-flex items-center">
              <Building2 size={13} className="text-slate-400 pointer-events-none absolute left-3" />
              <select
                aria-label="Select organization unit"
                value={selectedOrgUnit}
                onChange={(e) => {
                  if (e.target.value === '__add__') {
                    setShowAddDeptModal(true);
                    return;
                  }
                  setSelectedOrgUnit(e.target.value);
                  const ou = orgUnitOptions.find((u) => u.id === e.target.value);
                  triggerToast(`Scope: ${ou?.name || e.target.value}`);
                }}
                className="h-9 pl-8.5 pr-8 bg-slate-50/70 hover:bg-slate-100 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none transition-colors max-w-[220px] truncate"
              >
                {orgUnitOptions.map((ou) => (
                  <option key={ou.id} value={ou.id}>
                    {ou.name}
                  </option>
                ))}
                <option value="__add__">+ Add New Department...</option>
              </select>
              <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            <div className="relative inline-flex items-center">
              <Clock size={13} className="text-slate-400 pointer-events-none absolute left-3" />
              <select
                aria-label="Select planning horizon"
                value={selectedHorizonId}
                onChange={(e) => {
                  setSelectedHorizonId(e.target.value);
                  const h = horizons.find((item) => item.id === e.target.value);
                  if (h) triggerToast(`Horizon: ${h.label}`);
                }}
                className="h-9 pl-8.5 pr-8 bg-slate-50/70 hover:bg-slate-100 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none transition-colors"
              >
                {horizons.length === 0 && <option value="">Default Horizon</option>}
                {horizons.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setIsFreezeModalOpen(true)}
              disabled={!simResult}
              className="inline-flex items-center gap-2 h-9 px-3.5 bg-white border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Lock size={13} className="text-slate-500" />
              <span>Freeze Baseline</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPromoteModalOpen(true)}
              disabled={!simResult}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <ShieldCheck size={14} className="shrink-0" />
              <span>Promote Model</span>
            </button>
          </div>
        </div>
      </section>

      {/* UNIFIED EXECUTIVE KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 block truncate">
              Projected Headcount
            </span>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {simResult ? simulatedHC : '—'}
              </h3>
              <span className="text-xs font-medium text-slate-400">FTEs</span>
              {simResult && (
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums border ${
                  hcDelta < 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200/70'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                }`}>
                  {hcDelta >= 0 ? `+${hcDelta}` : hcDelta} ({hcDeltaPct}%)
                </span>
              )}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
            <Users size={18} />
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 block truncate">
              Projected Annual OpEx
            </span>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {simResult ? `LKR ${simulatedCostM}M` : '—'}
              </h3>
              {simResult && (
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-0.5 tabular-nums border ${
                  savingsPct <= 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}>
                  <ArrowDownRight size={10} />
                  <span>{savingsPct > 0 ? `+${savingsPct}%` : `${savingsPct}%`}</span>
                </span>
              )}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
            <DollarSign size={18} />
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 block truncate">
              Restructuring Cap
            </span>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {simResult ? `LKR ${transitionCostM}M` : '—'}
              </h3>
              <span className="text-[11px] font-medium text-slate-400">
                {simResult?.simulation_summary.opex_guardrail_status || 'Transition'}
              </span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
            <Coins size={18} />
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 block truncate">
              Payback Duration
            </span>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {paybackMonths !== null ? `${paybackMonths} mo` : 'N/A'}
              </h3>
              {simResult && (
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 ${
                  simResult.simulation_summary.feasibility === 'Feasible'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                    : 'bg-amber-50 text-amber-800 border-amber-200/70'
                }`}>
                  {simResult.simulation_summary.feasibility === 'Feasible' ? (
                    <CheckCircle size={10} className="text-emerald-600" />
                  ) : (
                    <AlertTriangle size={10} className="text-amber-600" />
                  )}
                  <span>{simResult.simulation_summary.feasibility}</span>
                </span>
              )}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
            <Clock size={18} />
          </div>
        </div>
      </div>

      {/* CORE 2-COLUMN SIMULATION WORKBENCH */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full items-stretch">
        <div className="lg:col-span-5 flex flex-col">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-4 h-full">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 flex items-center justify-center">
                  <Sliders size={14} />
                </div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Simulation Levers
                </h2>
              </div>
              <button
                type="button"
                onClick={resetToBaseline}
                className="text-[11px] font-semibold text-slate-500 hover:text-blue-600 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RefreshCw size={11} className={simulating ? 'animate-spin text-blue-600' : ''} />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                { key: 'genai', icon: Cpu, title: 'Digital Ops' },
                { key: 'auto', icon: Workflow, title: 'Automation' },
                { key: 'cloud', icon: Cloud, title: 'Cloud' },
                { key: 'offshore', icon: Globe2, title: 'Shared Hub' },
              ].map((preset) => {
                const Icon = preset.icon;
                const isSelected = activeArchetype === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => applyArchetype(preset.key)}
                    className={`h-8 px-2.5 rounded-lg border inline-flex items-center justify-center gap-1.5 text-[11px] transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-2xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/80 font-medium'
                    }`}
                  >
                    <Icon size={12} className="shrink-0" />
                    <span className="truncate">{preset.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-4 flex-1 justify-center">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Automation Adoption</span>
                  <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 tabular-nums">
                    {automationShare}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="60"
                  step="1"
                  value={automationShare}
                  onChange={(e) => {
                    setAutomationShare(Number(e.target.value));
                    setActiveArchetype('custom');
                  }}
                  className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Headcount Adjustment</span>
                  <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 tabular-nums">
                    {headcountDeltaPct > 0 ? `+${headcountDeltaPct}` : headcountDeltaPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min="-25"
                  max="20"
                  step="1"
                  value={headcountDeltaPct}
                  onChange={(e) => {
                    setHeadcountDeltaPct(Number(e.target.value));
                    setActiveArchetype('custom');
                  }}
                  className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Internal Reskilling Rate</span>
                  <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 tabular-nums">
                    {reskillingRate}% / yr
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="20"
                  step="0.5"
                  value={reskillingRate}
                  onChange={(e) => {
                    setReskillingRate(Number(e.target.value));
                    setActiveArchetype('custom');
                  }}
                  className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-4 h-full">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 flex items-center justify-center">
                  <TrendingUp size={15} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Multi-Year Strategic Trajectory
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {simResult ? `${simResult.org_unit_name} · ${activeHorizon?.label || `${activeHorizon?.start_fy || 'FY26'} – ${activeHorizon?.end_fy || 'FY28'}`}` : 'Backend ML causal forecast'}
                  </p>
                </div>
              </div>

              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 text-xs font-semibold self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveChartMetric('headcount')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    activeChartMetric === 'headcount'
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Headcount
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChartMetric('cost')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    activeChartMetric === 'cost'
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  OpEx (LKR M)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChartMetric('savings')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    activeChartMetric === 'savings'
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Net Savings
                </button>
              </div>
            </div>

            <div className="h-[255px] w-full pt-1">
              {chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  {catalogLoading || simulating ? 'Running backend causal simulation…' : 'Select a scenario to view projections.'}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 15, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorBaseline" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#94a3b8" stopOpacity={0.0}/>
                      </linearGradient>
                      <linearGradient id="colorSimulated" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor={activeChartMetric === 'cost' ? '#10b981' : activeChartMetric === 'savings' ? '#9333ea' : '#2563eb'}
                          stopOpacity={0.35}
                        />
                        <stop
                          offset="95%"
                          stopColor={activeChartMetric === 'cost' ? '#10b981' : activeChartMetric === 'savings' ? '#9333ea' : '#2563eb'}
                          stopOpacity={0.0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="year" stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                        fontSize: '11px',
                        fontWeight: 'bold'
                      }}
                    />
                    {activeChartMetric === 'headcount' && (
                      <>
                        <Area type="monotone" dataKey="baselineHC" name="Frozen Baseline" stroke="#94a3b8" strokeDasharray="4 4" fill="url(#colorBaseline)" strokeWidth={2} />
                        <Area type="monotone" dataKey="simulatedHC" name="Simulated Headcount" stroke="#2563eb" fill="url(#colorSimulated)" strokeWidth={3} />
                      </>
                    )}
                    {activeChartMetric === 'cost' && (
                      <>
                        <Area type="monotone" dataKey="baselineCost" name="Baseline OpEx (LKR M)" stroke="#94a3b8" strokeDasharray="4 4" fill="url(#colorBaseline)" strokeWidth={2} />
                        <Area type="monotone" dataKey="simulatedCost" name="Simulated OpEx (LKR M)" stroke="#10b981" fill="url(#colorSimulated)" strokeWidth={3} />
                      </>
                    )}
                    {activeChartMetric === 'savings' && (
                      <Area type="monotone" dataKey="savings" name="Annual Net Savings (LKR M)" stroke="#9333ea" fill="url(#colorSimulated)" strokeWidth={3} />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-slate-400"></span>
                  <span className="text-slate-500 font-medium">Frozen Baseline</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`w-3 h-1 rounded-full ${
                    activeChartMetric === 'cost' ? 'bg-emerald-600' : activeChartMetric === 'savings' ? 'bg-purple-600' : 'bg-blue-600'
                  }`}></span>
                  <span className="text-slate-800 font-bold">Simulated Horizon</span>
                </div>
              </div>
              <span className="text-[11px] text-slate-400">
                {simResult?.ml_operational_impact ? `Productivity ${simResult.ml_operational_impact.productivity_score}% (${simResult.ml_operational_impact.productivity_delta})` : 'Live ML Telemetry'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Role & Operational Impact Row */}
      {simResult && simResult.role_shifts.length > 0 && (
        <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Projected Role Shifts &amp; Operational Impact</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">{simResult.knowledge_succession_impact.summary}</p>
            </div>
            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
              {simResult.knowledge_succession_impact.knowledge_concentration_index}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {simResult.role_shifts.map((shift) => (
              <div key={shift.role_id} className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">{shift.role_title}</span>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                    shift.direction === 'up' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}>
                    {shift.shift_pct}
                  </span>
                </div>
                <span className="text-[10.5px] font-semibold text-blue-700">{shift.action} · {shift.exposure}</span>
                <p className="text-[11px] text-slate-500 leading-relaxed">{shift.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* MODAL: FREEZE BASELINE SNAPSHOT */}
      {isFreezeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 flex flex-col gap-5 relative">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Lock size={17} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Freeze Baseline Snapshot</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Lock current metrics in backend snapshot ledger</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFreezeModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">Snapshot Label (Optional)</label>
                <div className="relative flex items-center">
                  <Lock size={14} className="absolute left-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={freezeTag}
                    onChange={(e) => setFreezeTag(e.target.value)}
                    className="w-full h-10 pl-10 pr-3 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-500 outline-none transition-all"
                    placeholder="Optional reference note"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Active Headcount</span>
                  <div className="text-base font-bold text-slate-900 mt-1 tabular-nums">
                    {baselineHC} <span className="text-xs font-semibold text-slate-400">FTEs</span>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Annual Run Cost</span>
                  <div className="text-base font-bold text-slate-900 mt-1 tabular-nums">LKR {baselineCostM}M</div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setIsFreezeModalOpen(false)}
                className="h-9 px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all border border-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={handleConfirmFreeze}
                className="h-9 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all shadow-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Lock size={13} />
                <span>{submittingAction ? 'Freezing...' : 'Confirm & Freeze'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PROMOTE SCENARIO */}
      {isPromoteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 flex flex-col gap-5 relative">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Promote to Target Operating Model</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Persist promotion decision to Promotion Audit Trail</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPromoteModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Target HC</span>
                  <span className="text-base font-bold text-slate-900 block mt-0.5 tabular-nums">{simulatedHC}</span>
                  <span className="text-[10px] font-semibold text-slate-600 bg-white px-1.5 py-0.5 rounded border border-slate-200 inline-block mt-1">
                    {hcDelta >= 0 ? `+${hcDelta}` : hcDelta} FTEs
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Cost Variance</span>
                  <span className="text-base font-bold text-slate-900 block mt-0.5 tabular-nums">
                    {annualSavingsM >= 0 ? `+LKR ${annualSavingsM}M` : `-${Math.abs(annualSavingsM)}M`}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Payback</span>
                  <span className="text-base font-bold text-slate-900 block mt-0.5 tabular-nums">
                    {paybackMonths !== null ? `${paybackMonths} mo` : 'N/A'}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">Executive Justification</label>
                <textarea
                  rows={3}
                  value={promoteJustification}
                  onChange={(e) => setPromoteJustification(e.target.value)}
                  className="w-full text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:bg-white focus:border-blue-500 outline-none transition-all leading-relaxed"
                  placeholder="Enter strategic rationale for audit log..."
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setIsPromoteModalOpen(false)}
                className="h-9 px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-all border border-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={handleConfirmPromote}
                className="h-9 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all shadow-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck size={14} />
                <span>{submittingAction ? 'Promoting...' : 'Approve & Promote'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickAddDepartmentModal
        isOpen={showAddDeptModal}
        onClose={() => setShowAddDeptModal(false)}
        onCreated={(deptName, created) => {
          if (created) setSelectedOrgUnit(created.id);
          triggerToast(`Added department "${deptName}" to Organization Twin.`);
        }}
      />
    </div>
  );
};
