import React, { useState, useEffect } from 'react';
import { Card } from '../../components/Card';
import {
  Users, TrendingUp, Layers, Target, Activity,
  ArrowUpRight, CheckCircle2, X, BrainCircuit,
  Search, ShieldAlert, UserMinus, UserPlus, Award, AlertTriangle, Clock, ShieldCheck, Building2, ChevronDown
} from 'lucide-react';
import {
  ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area,
  PieChart, Pie, Cell
} from 'recharts';
import api from '../../lib/api';
import { TwinChatModal } from '../../components/TwinChatModal';
import { WorkforceProfileModal } from '../../components/WorkforceProfileModal';
import { useSettings } from '../../context/SettingsContext';
import { QuickAddDepartmentModal } from '../../components/QuickAddDepartmentModal';

const CHART_PALETTE = [
  '#3b82f6', '#6366f1', '#10b981', '#f59e0b',
  '#ec4899', '#06b6d4', '#8b5cf6', '#14b8a6',
];

interface WorkforcePlanningProps {
  initialTab?: 'analytics' | 'radar';
}

export const WorkforcePlanning: React.FC<WorkforcePlanningProps> = ({ initialTab = 'analytics' }) => {
  const { departments: settingsDepartments, horizons } = useSettings();
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'analytics' | 'radar' | 'certifications'>(initialTab);
  const [radarView, setRadarView] = useState<'critical-roles' | 'retention-watch' | 'actions'>('critical-roles');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [scope, setScope] = useState('All Departments');
  const [horizon, setHorizon] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [hiringAttrition, setHiringAttrition] = useState<any[]>([]);
  const [deptDistribution, setDeptDistribution] = useState<any[]>([]);
  const [experienceDistribution, setExperienceDistribution] = useState<any[]>([]);
  const [skillShortages, setSkillShortages] = useState<any[]>([]);

  // Net Gap Pipeline State (Loaded from /api/workforce/net-gap-pipeline)
  const [netGapData, setNetGapData] = useState<any | null>(null);

  // Gap Heatmap State
  const [heatmapData, setHeatmapData] = useState<any | null>(null);

  // Critical Roles At Risk
  const [criticalRolesAtRisk, setCriticalRolesAtRisk] = useState<any[]>([]);
  const [selectedCriticalRole, setSelectedCriticalRole] = useState<any | null>(null);

  // At-Risk Radar & Interventions State
  const [atRiskEmployees, setAtRiskEmployees] = useState<any[]>([]);
  const [interventionEffectiveness, setInterventionEffectiveness] = useState<any[]>([]);
  const [chattingEmployee, setChattingEmployee] = useState<{ name: string; role: string } | null>(null);
  const [selectedWorkforceEmployee, setSelectedWorkforceEmployee] = useState<{ id: string; name: string; role: string } | null>(null);
  const [riskSearchQuery, setRiskSearchQuery] = useState('');

  // Certifications State
  const [certificationsData, setCertificationsData] = useState<any[]>([]);

  useEffect(() => {
    if (horizons.length > 0 && !horizon) {
      setHorizon(horizons[0].label);
    }
  }, [horizons, horizon]);

  const triggerToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const fallbackRiskProfiles = () => {
    api.organization
      .getRiskProfiles()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setAtRiskEmployees(
            data.map((d: any) => ({
              name: d.employee_id,
              employee_id: d.employee_id,
              role: d.primary_factor,
              dept: 'At-Risk Employee',
              urgency: d.risk_level === 'Critical' ? 'High' : d.risk_level === 'High' ? 'Moderate' : 'Low',
              burnoutScore: `${Math.round((d.burnout_probability || 0) * 100)}%`,
              attritionRisk: Math.round(d.risk_score || 0),
              perfCurrent: `${Math.round((d.career_stagnation_score || 0) * 100)}%`,
              aiSuggestion: d.ai_retention_suggestion,
              contributingFactors: d.primary_factor ? [d.primary_factor] : [],
              trendDirection: 'Stable',
              last1on1: d.last_1_on_1,
            }))
          );
        } else {
          setAtRiskEmployees([]);
        }
      })
      .catch(() => setAtRiskEmployees([]));
  };

  const loadData = () => {
    // 1. Dynamic Net Gap Pipeline
    api.workforce
      .getNetGapPipeline(scope)
      .then((res) => {
        if (res) setNetGapData(res);
      })
      .catch(() => setNetGapData(null));

    // 2. Capability Gaps & Skill Shortages from Module 2 API
    api.workforce
      .getCapabilityGaps(scope)
      .then((res) => {
        const list = res?.data ?? [];
        if (Array.isArray(list) && list.length > 0) {
          const ranked = list.map((r: any, idx: number) => {
            const primarySkill = r.skill_gaps && r.skill_gaps[0] ? r.skill_gaps[0] : null;
            return {
              rank: idx + 1,
              role_id: r.role_id,
              role: r.role_title,
              skill: primarySkill ? primarySkill.skill_name : 'Core Capability',
              target_prof: primarySkill ? primarySkill.target_proficiency : 4,
              mean_prof: primarySkill ? primarySkill.mean_effective_proficiency : 0,
              dept: r.dept,
              urgency: r.criticality_tier === 'Tier 1' || r.capability_gap_score > 0.4 ? 'HIGH' : 'MEDIUM',
              gap: `-${r.headcount_gap ?? 0}`,
              headcount_gap: r.headcount_gap,
              current_headcount: r.current_headcount,
              demand_headcount_net: r.demand_headcount_net,
              capability_gap_score: r.capability_gap_score,
              internal_supply_ratio: r.internal_supply_ratio,
              skill_scarcity_index: r.skill_scarcity_index,
              workforce_readiness_score: r.workforce_readiness_score,
              readiness_band: r.readiness_band,
              time_to_close_build_months: r.time_to_close_build_months,
              time_to_close_buy_days: r.time_to_close_buy_days,
              closure_feasibility: r.closure_feasibility,
              knowledge_concentration_index: r.knowledge_concentration_index,
              retirement_exposure: r.retirement_exposure,
              critical_risk_flag: r.critical_risk_flag,
              skill_gaps: r.skill_gaps || [],
            };
          });
          setSkillShortages(ranked);
        } else {
          setSkillShortages([]);
        }
      })
      .catch(() => setSkillShortages([]));

    // 3. Compound Critical Roles at Risk
    api.workforce
      .getCriticalRolesAtRisk()
      .then((res) => {
        setCriticalRolesAtRisk(Array.isArray(res?.at_risk_roles) ? res.at_risk_roles : []);
      })
      .catch(() => setCriticalRolesAtRisk([]));

    // 4. Gap Heatmap
    api.workforce
      .getGapHeatmap()
      .then((res) => {
        setHeatmapData(res && Array.isArray(res.matrix) && res.matrix.length > 0 ? res : null);
      })
      .catch(() => setHeatmapData(null));

    // 5. Distributions & Hiring/Attrition History
    api.workforce
      .getWorkforceDistributions()
      .then((res) => {
        if (res) {
          setDeptDistribution(Array.isArray(res.departments) ? res.departments : []);
          setExperienceDistribution(Array.isArray(res.experience) ? res.experience : []);
          if (Array.isArray(res.hiring_attrition) && res.hiring_attrition.length > 0) {
            setHiringAttrition(res.hiring_attrition);
          }
        }
      })
      .catch(() => {});

    api.organization
      .getHistory({ limit: 12 })
      .then((data: any[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setHiringAttrition(
            data.slice(-12).map((d: any) => ({
              month: d.month,
              hired: d.new_hires ?? 0,
              attrition: Math.round(((d.total_headcount || 0) * (d.voluntary_attrition_rate || 0)) / 100),
            }))
          );
        }
      })
      .catch(() => {});

    // 7. At-Risk Risk Signals & Interventions
    api.workforce
      .getRiskSignals()
      .then((signals) => {
        if (Array.isArray(signals) && signals.length > 0) {
          setAtRiskEmployees(
            signals.map((s: any) => ({
              name: s.display_name || s.employee_id,
              employee_id: s.employee_id,
              role: s.role_title,
              dept: s.dept || 'Enterprise',
              urgency: s.attrition_risk_band === 'High' ? 'High' : s.attrition_risk_band === 'Medium' ? 'Moderate' : 'Low',
              burnoutScore: `${Math.round((s.knowledge_loss_likelihood || 0) * 100)}%`,
              attritionRisk: Math.round((s.attrition_risk_score || 0) * 100),
              perfCurrent: `${Math.round((s.confidence_level || 0) * 100)}% Conf.`,
              aiSuggestion: s.top_contributing_factors?.[0] || 'High risk retention review.',
              contributingFactors: s.top_contributing_factors || [],
              trendDirection: s.trend_direction || 'Stable',
              last1on1: s.calibration_review_due || '',
            }))
          );
        } else {
          fallbackRiskProfiles();
        }
      })
      .catch(fallbackRiskProfiles);

    // 8. Intervention Effectiveness
    api.organization
      .getInterventionEffectiveness()
      .then((data) => {
        setInterventionEffectiveness(Array.isArray(data) ? data : []);
      })
      .catch(() => setInterventionEffectiveness([]));

    // 9. Certifications Data Fetching
    api.workforce
      .getCertificationExpiry()
      .then((data) => {
        setCertificationsData(Array.isArray(data) ? data : []);
      })
      .catch(() => setCertificationsData([]));
  };

  useEffect(() => {
    loadData();
  }, [scope]);

  const handleGenerate = () => {
    setIsGenerating(true);
    setTimeout(() => {
      loadData();
      setIsGenerating(false);
      triggerToast('Workforce Intelligence recalculated: Capability gaps, compound risk signals, and net pipeline refreshed.');
    }, 1200);
  };

  const filteredRiskEmployees = atRiskEmployees.filter(emp => {
    const q = riskSearchQuery.toLowerCase();
    return (emp.name || '').toLowerCase().includes(q) ||
      (emp.role || '').toLowerCase().includes(q) ||
      (emp.dept || '').toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col gap-5 text-left w-full pb-12 relative">

      {/* Toast Alert Banner */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 animate-fade-in">
          <div className="glass px-6 py-4 rounded-2xl shadow-xl flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/30">
            <div className="rounded-full bg-emerald-500 flex items-center justify-center text-white shrink-0 shadow-md w-8 h-8">
              <CheckCircle2 size={16} />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-800">Action Confirmed</p>
              <p className="text-xs text-slate-600 font-medium mt-0.5">{toastMessage}</p>
            </div>
            <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-md cursor-pointer ml-4">
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Unified Controls & Tab Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Integrated Clean Navigation Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto bg-slate-100/80 p-1 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveTab('analytics');
              }}
              className={`h-8 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'analytics'
                  ? 'bg-white text-blue-700 shadow-2xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Target size={13} className={activeTab === 'analytics' ? 'text-blue-600' : 'text-slate-400'} />
              <span>Skill Shortages</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveTab('radar');
              }}
              className={`h-8 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'radar'
                  ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BrainCircuit size={13} className={activeTab === 'radar' ? 'text-indigo-600' : 'text-slate-400'} />
              <span>At-Risk Radar</span>
              {criticalRolesAtRisk.length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveTab('certifications');
              }}
              className={`h-8 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'certifications'
                  ? 'bg-white text-emerald-700 shadow-2xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Award size={13} className={activeTab === 'certifications' ? 'text-emerald-600' : 'text-slate-400'} />
              <span>Certifications</span>
              {certificationsData.some(c => c.renewal_flag) && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="relative inline-flex items-center">
              <Building2 size={14} className="text-slate-400 pointer-events-none absolute left-3" />
              <select
                aria-label="Department scope"
                value={scope}
                onChange={(e) => {
                  if (e.target.value === '__add__') {
                    setShowAddDeptModal(true);
                    return;
                  }
                  setScope(e.target.value);
                }}
                className="h-9 pl-8.5 pr-8 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none max-w-[230px] truncate transition-colors"
              >
                <option value="All Departments">All Departments (Enterprise)</option>
                {settingsDepartments.map((dept) => (
                  <option key={dept.id} value={dept.name}>
                    {dept.name}{dept.code ? ` (${dept.code})` : ''}
                  </option>
                ))}
                <option value="__add__">+ Add New Department...</option>
              </select>
              <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            <div className="relative inline-flex items-center">
              <Clock size={14} className="text-slate-400 pointer-events-none absolute left-3" />
              <select
                aria-label="Planning horizon"
                value={horizon}
                onChange={(e) => setHorizon(e.target.value)}
                className="h-9 pl-8.5 pr-8 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none transition-colors"
              >
                {horizons.map((h) => (
                  <option key={h.id} value={h.label}>
                    {h.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 h-9 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Activity size={13} className={isGenerating ? 'animate-spin' : ''} />
              <span>{isGenerating ? 'Recalculating...' : 'Run Refresh'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Container Content */}
      <div className="transition-all duration-300 w-full" style={{ opacity: isGenerating ? 0.5 : 1, pointerEvents: isGenerating ? 'none' : 'auto', filter: isGenerating ? 'blur(2px)' : 'none' }}>

        {/* TAB 1: CAPABILITY & SKILL SHORTAGES */}
        {activeTab === 'analytics' && (
          <div className="flex flex-col gap-5">

            {/* Dynamic Headcount Trajectory & Net Gap Equation Strip */}
            <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <TrendingUp size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Headcount Trajectory & Net Gap Pipeline</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Baseline Staff − Attrition − Retirements + Growth Demand = Net Gap</p>
                  </div>
                </div>
              </div>

              {/* Connected Math Equation Flow Strip */}
              <div className="flex flex-wrap 2xl:flex-nowrap items-stretch justify-between gap-2.5 bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">

                {/* 1. Baseline Current Headcount */}
                <div className="flex items-center gap-3 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex-1 min-w-[140px]">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                    <Users size={15} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-base font-bold text-slate-900 leading-tight tabular-nums">{netGapData?.baseline_staff ?? '—'}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Baseline Staff</span>
                  </div>
                </div>

                {/* Operator 1: - */}
                <div className="w-7 h-7 self-center rounded-full bg-slate-200/80 text-slate-600 font-bold text-xs flex items-center justify-center shrink-0">
                  -
                </div>

                {/* 2. Expected Attrition */}
                <div className="flex items-center gap-3 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex-1 min-w-[140px]">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 shrink-0">
                    <UserMinus size={15} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-base font-bold text-amber-600 leading-tight tabular-nums">{netGapData?.attrition ?? '—'}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Attrition</span>
                  </div>
                </div>

                {/* Operator 2: - */}
                <div className="w-7 h-7 self-center rounded-full bg-slate-200/80 text-slate-600 font-bold text-xs flex items-center justify-center shrink-0">
                  -
                </div>

                {/* 3. Retirements (3-Year Exposure) */}
                <div className="flex items-center gap-3 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex-1 min-w-[140px]">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100 shrink-0">
                    <Award size={15} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-base font-bold text-purple-700 leading-tight tabular-nums">{netGapData?.retirements ?? '—'}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Retirements (3y)</span>
                  </div>
                </div>

                {/* Operator 3: + */}
                <div className="w-7 h-7 self-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold text-xs flex items-center justify-center shrink-0">
                  +
                </div>

                {/* 4. Planned Growth */}
                <div className="flex items-center gap-3 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex-1 min-w-[140px]">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shrink-0">
                    <UserPlus size={15} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-base font-bold text-emerald-600 leading-tight tabular-nums">{netGapData?.growth_demand ?? '—'}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Growth Demand</span>
                  </div>
                </div>

                {/* Equal Operator: = */}
                <div className="w-7 h-7 self-center rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  =
                </div>

                {/* 5. Net Shortage Output Highlight */}
                <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-rose-50/80 border border-rose-200 flex-1 min-w-[155px]">
                  <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <ShieldAlert size={16} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-base font-bold text-rose-700 leading-tight tabular-nums">{netGapData?.net_shortage ?? '—'}</span>
                    <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">Net Shortage</span>
                  </div>
                </div>

              </div>
            </div>

            {/* Main Grid: Shortages & Trends */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

              {/* Left Column: Ranked Capability Gaps with Module 2 Metrics */}
              <div className="lg:col-span-2 flex flex-col gap-5">
                <Card className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs p-5 flex flex-col gap-4">
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3.5">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <div className="w-7 h-7 bg-blue-50 text-blue-600 rounded-lg border border-blue-100 flex items-center justify-center shrink-0"><Target size={14} /></div>
                        Ranked Capability Gaps & Strategic Fulfilment
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Derived against the Enterprise Role-Skill Map with Time-to-Close (Build/Buy) and Closure Feasibility.
                      </p>
                    </div>
                    <button onClick={() => triggerToast("Exporting Capability Gap Report...")} className="text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer px-3 py-1.5 bg-blue-50 rounded-xl border border-blue-200/80 flex items-center gap-1.5 shrink-0">
                      Export Report
                    </button>
                  </div>

                  <div className="flex flex-col gap-3.5 max-h-[760px] overflow-y-auto pr-1.5">
                    {skillShortages.map((item) => (
                      <div
                        key={item.rank}
                        className="p-4 bg-white rounded-2xl border border-slate-200/90 hover:border-blue-400 hover:shadow-md transition-all duration-200 flex flex-col gap-3 group shadow-2xs"
                      >
                        {/* Row 1: Role, Department, Critical Risk & Action Header */}
                        <div className="flex items-center justify-between gap-3">
                          
                          {/* Left: Rank, Role Title & Department Badge */}
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="w-8 h-8 rounded-xl bg-slate-100 group-hover:bg-blue-50 group-hover:text-blue-600 text-slate-700 font-black text-xs flex items-center justify-center shrink-0 transition-colors border border-slate-200/80">
                              #{item.rank}
                            </span>
                            <div className="flex items-center gap-2 min-w-0 flex-wrap">
                              <h4 className="font-extrabold text-slate-900 text-sm group-hover:text-blue-600 transition-colors truncate">
                                {item.role}
                              </h4>
                              <span className="text-[11px] font-semibold text-slate-600 bg-slate-100/80 px-2.5 py-0.5 rounded-md border border-slate-200/80 truncate">
                                {item.dept}
                              </span>
                              {item.critical_risk_flag && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                                  <AlertTriangle size={11} className="text-rose-500" /> Critical Risk
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Right: Gap Badge, Urgency & Open Reqs Button */}
                          <div className="flex items-center gap-2.5 shrink-0">
                            {/* Gap pill */}
                            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200">
                              <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">Gap</span>
                              <span className="text-xs font-black text-rose-700">{item.gap} FTE</span>
                            </div>

                            {/* Urgency */}
                            <span className={`text-[10px] font-black px-2 py-1 rounded-lg border uppercase tracking-wider ${
                              item.urgency === 'HIGH' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}>
                              {item.urgency}
                            </span>

                            {/* Action Button: Consistent blue button matching design standard */}
                            <button
                              type="button"
                              onClick={() => triggerToast(`Requisition opened for ${item.role}. Forwarded to Talent Marketplace & Learning Recommendations.`)}
                              className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap active:scale-[0.98]"
                            >
                              <span>Open Reqs</span>
                              <ArrowUpRight size={13} />
                            </button>
                          </div>
                        </div>

                        {/* Row 2: Skill Focus & Readiness Bar */}
                        <div className="flex items-center justify-between gap-3 bg-slate-50/80 px-3.5 py-2 rounded-xl border border-slate-200/70 text-xs">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-slate-400 font-bold text-[11px] uppercase tracking-wider shrink-0">Key Skill:</span>
                            <span className="font-extrabold text-slate-800 truncate">{item.skill}</span>
                            <span className="text-slate-500 text-[11px] shrink-0 font-medium">
                              (Current <strong className="text-slate-800 font-bold">Lv {item.mean_prof}</strong> → Target <strong className="text-blue-700 font-black">Lv {item.target_prof}</strong>)
                            </span>
                          </div>

                          {/* Readiness Badge */}
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Readiness:</span>
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-extrabold border ${
                                item.readiness_band === 'Green'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : item.readiness_band === 'Amber'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  item.readiness_band === 'Green'
                                    ? 'bg-emerald-500'
                                    : item.readiness_band === 'Amber'
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                                }`}
                              />
                              {Math.round((item.workforce_readiness_score || 0.45) * 100)}% ({item.readiness_band || 'Amber'})
                            </span>
                          </div>
                        </div>

                        {/* Row 3: 5-Column Symmetrical Metrics Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs pt-0.5">
                          <div className="bg-slate-50/90 rounded-xl p-2 border border-slate-200/60">
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Build Time</div>
                            <div className="font-extrabold text-slate-800 mt-0.5">{item.time_to_close_build_months || 6} mo</div>
                          </div>
                          <div className="bg-slate-50/90 rounded-xl p-2 border border-slate-200/60">
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Buy Time</div>
                            <div className="font-extrabold text-slate-800 mt-0.5">{item.time_to_close_buy_days || 155} d</div>
                          </div>
                          <div className="bg-slate-50/90 rounded-xl p-2 border border-slate-200/60">
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Bus Factor</div>
                            <div className="font-extrabold text-slate-800 mt-0.5">{item.knowledge_concentration_index || 0.5}</div>
                          </div>
                          <div className="bg-slate-50/90 rounded-xl p-2 border border-slate-200/60">
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Internal Supply</div>
                            <div className="font-extrabold text-slate-800 mt-0.5">{Math.round((item.internal_supply_ratio || 0.22) * 100)}%</div>
                          </div>
                          <div className="bg-slate-50/90 rounded-xl p-2 border border-slate-200/60 flex flex-col justify-center items-center">
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Feasibility</div>
                            <div className={`text-[11px] font-black mt-0.5 ${item.closure_feasibility === 'Feasible' ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {item.closure_feasibility || 'At Risk'}
                            </div>
                          </div>
                        </div>

                      </div>
                    ))}
                  </div>
                </Card>

                </div>

              {/* Right Column: Workforce Distributions */}
              <div className="col-span-1 flex flex-col gap-5">

                {/* Department Distribution */}
                <Card className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs flex flex-col p-5 relative" style={{ minHeight: '390px' }}>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1"><Users size={16} className="text-blue-600" /> Department Distribution</h3>
                  <p className="text-xs text-slate-500 mb-3 font-medium">Headcount spread across major operational divisions.</p>
                  <div className="w-full relative flex justify-center items-center" style={{ height: '180px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                        <Pie data={deptDistribution} cx="50%" cy="50%" innerRadius={42} outerRadius={68} paddingAngle={2} dataKey="employees" stroke="#ffffff" strokeWidth={2}>
                          {deptDistribution.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={CHART_PALETTE[index % CHART_PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', fontWeight: 'bold' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-3 max-h-[110px] overflow-y-auto pr-1">
                    {deptDistribution.map((d, i) => (
                      <div key={d.name} title={`${d.name}: ${d.employees} employees`} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs hover:border-blue-300 transition-colors">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }}></div>
                          <span className="text-[11px] font-bold text-slate-700 truncate">{d.name}</span>
                        </div>
                        <span className="text-[11px] font-black text-slate-900 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200 shrink-0 ml-1.5">{d.employees}</span>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Experience Levels */}
                <Card className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs flex flex-col p-5 relative" style={{ minHeight: '390px' }}>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1"><Layers size={16} className="text-blue-600" /> Seniority & Experience Levels</h3>
                  <p className="text-xs text-slate-500 mb-3 font-medium">Tenure and seniority makeup across active roles.</p>
                  <div className="w-full relative flex justify-center items-center" style={{ height: '180px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                        <Pie data={experienceDistribution} cx="50%" cy="50%" innerRadius={35} outerRadius={68} dataKey="value" stroke="#ffffff" strokeWidth={2.5}>
                          {experienceDistribution.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={CHART_PALETTE[index % CHART_PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', fontWeight: 'bold' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-col gap-2 mt-3 max-h-[160px] overflow-y-auto pr-1">
                    {experienceDistribution.map((d, i) => (
                      <div key={d.name} className="flex items-center justify-between p-2 bg-white rounded-xl border border-slate-200/80 shadow-2xs hover:border-blue-400 transition-colors cursor-pointer group">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-2.5 h-2.5 rounded-full shadow-2xs group-hover:scale-110 transition-transform shrink-0" style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }}></div>
                          <span className="text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors truncate">{d.name}</span>
                        </div>
                        <span className="text-xs font-black text-slate-900 bg-slate-50 px-2.5 py-0.5 rounded-md border border-slate-200 shrink-0 ml-1.5">{d.value}% ({d.count || 0})</span>
                      </div>
                    ))}
                  </div>
                </Card>

              </div>
            </div>

            {/* Full-Width 12-Month Trajectory: Hiring vs Attrition Trends (Aligned with Page) */}
            <Card className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs w-full flex flex-col p-5 relative overflow-hidden min-h-[360px]">
              <div className="flex justify-between items-center mb-4 z-10 flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <TrendingUp size={16} className="text-blue-600" /> Hiring vs Attrition Trends
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Historical net headcount movements over trailing 12 months (Nov &apos;25 &ndash; Oct &apos;26).
                  </p>
                </div>
                <div className="flex gap-4 text-xs font-bold text-slate-600">
                  <span className="flex items-center gap-2 text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-2xs"></div> Hired ({hiringAttrition.reduce((acc, curr) => acc + (curr.hired || 0), 0)} Total)
                  </span>
                  <span className="flex items-center gap-2 text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-2xs"></div> Attrition ({hiringAttrition.reduce((acc, curr) => acc + (curr.attrition || 0), 0)} Total)
                  </span>
                </div>
              </div>
              <div className="flex-1 w-full z-10 min-h-[260px]">
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={hiringAttrition} margin={{ top: 10, right: 20, left: -15, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorHired" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorAttr" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#e11d48" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#e11d48" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }} dx={-10} />
                    <Tooltip contentStyle={{ borderRadius: "14px", border: "1px solid #e2e8f0", boxShadow: "0 10px 15px -3px rgba(0,0,0,0.07)", backgroundColor: "#ffffff", fontWeight: "bold" }} />
                    <Area type="monotone" dataKey="hired" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorHired)" />
                    <Area type="monotone" dataKey="attrition" stroke="#e11d48" strokeWidth={3} fillOpacity={1} fill="url(#colorAttr)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Section 2.8 Recommended Addition: Gap Heat Map by Org Unit against Skill Family */}
            {heatmapData && (
              <Card className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs p-5">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Layers size={16} className="text-blue-600" />
                      Capability Gap Heat Map
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Cross-departmental view of structural capability gaps against strategic skill families.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                    <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Low (&lt;20%)
                    </span>
                    <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Medium (20–35%)
                    </span>
                    <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Critical (&gt;35%)
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-xs">
                  <table className="w-full text-left border-collapse min-w-[1050px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/90 h-16 min-h-[64px]">
                        <th className="py-5 px-6 text-xs font-black text-slate-600 uppercase tracking-wider min-w-[280px] border-r border-slate-200/70 align-middle leading-normal">
                          Department / Org Unit
                        </th>
                        {heatmapData.skill_families.map((fam: string) => (
                          <th key={fam} className="py-5 px-5 text-xs font-black text-slate-600 uppercase tracking-wider text-center min-w-[165px] align-middle leading-normal">
                            {fam}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {heatmapData.matrix.map((row: any, rIdx: number) => (
                        <tr
                          key={row.dept}
                          className={`border-b border-slate-100 transition-colors hover:bg-slate-50/90 h-16 min-h-[60px] ${
                            rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
                          }`}
                        >
                          <td className="py-5 px-6 min-w-[280px] border-r border-slate-100/80 align-middle">
                            <div className="font-extrabold text-xs sm:text-sm text-slate-900 leading-snug">{row.dept}</div>
                            <div className="text-[10px] text-slate-400 font-semibold mt-0.5">{row.org_unit_id}</div>
                          </td>
                          {row.skills.map((s: any) => {
                            const isCrit = s.gap_score >= 0.35;
                            const isMed = s.gap_score >= 0.20 && !isCrit;
                            const cellBg = isCrit
                              ? 'bg-rose-50/90 text-rose-700 border-rose-200/90 hover:bg-rose-100/80'
                              : isMed
                              ? 'bg-amber-50/90 text-amber-700 border-amber-200/90 hover:bg-amber-100/80'
                              : 'bg-emerald-50/90 text-emerald-700 border-emerald-200/90 hover:bg-emerald-100/80';
                            const dotColor = isCrit ? 'bg-rose-500' : isMed ? 'bg-amber-500' : 'bg-emerald-500';

                            return (
                              <td key={s.family} className="py-5 px-5 text-center min-w-[165px] align-middle">
                                <div
                                  title={`${row.dept} • ${s.family}: ${(s.gap_score * 100).toFixed(0)}% gap (${s.status})`}
                                  className={`mx-auto inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-2xs min-w-[76px] ${cellBg}`}
                                >
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                                  <span className="tracking-tight">{(s.gap_score * 100).toFixed(0)}%</span>
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

          </div>
        )}

        {/* TAB 2: AT-RISK & CRITICAL ROLES RADAR - ULTRA SIMPLE & CLEAN */}
        {activeTab === 'radar' && (
          <div className="flex flex-col gap-4">

            {/* Top Sub-Switcher Pills */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs font-bold gap-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setRadarView('critical-roles')}
                  className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
                    radarView === 'critical-roles'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Critical Roles ({criticalRolesAtRisk.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRadarView('retention-watch')}
                  className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
                    radarView === 'retention-watch'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Retention Watch ({atRiskEmployees.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRadarView('actions')}
                  className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
                    radarView === 'actions'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Action Recommendations ({interventionEffectiveness.length})
                </button>
              </div>

              <div className="text-xs text-slate-500 font-medium">
                {radarView === 'critical-roles' && `${criticalRolesAtRisk.length} role${criticalRolesAtRisk.length === 1 ? '' : 's'} requiring recruitment or succession planning`}
                {radarView === 'retention-watch' && 'Team members monitored for workload and retention'}
                {radarView === 'actions' && 'HR retention strategies to mitigate attrition'}
              </div>
            </div>

            {/* SUB-VIEW 1: CRITICAL ROLES (Clean, Beautiful Table) */}
            {radarView === 'critical-roles' && (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/80 text-slate-500 uppercase text-[10px] font-extrabold tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3.5 px-5">Role & Department</th>
                        <th className="py-3.5 px-4">Shortage</th>
                        <th className="py-3.5 px-4">Succession Pipeline</th>
                        <th className="py-3.5 px-4">Key Skill Needed</th>
                        <th className="py-3.5 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {criticalRolesAtRisk.map((r) => {
                        const topSkill = r.skill_gaps && r.skill_gaps[0] ? r.skill_gaps[0].skill_name : 'Skill Assessment Pending';
                        const shortage = r.headcount_gap ? `-${r.headcount_gap} FTE Shortage` : 'Succession Gap';

                        return (
                          <tr key={r.role_id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-4 px-5">
                              <div className="font-extrabold text-slate-900 text-sm">{r.role_title}</div>
                              <div className="text-xs text-slate-500 font-medium">{r.dept}</div>
                            </td>
                            <td className="py-4 px-4">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200/80">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                {shortage}
                              </span>
                            </td>
                            <td className="py-4 px-4 font-semibold">
                              {r.ready_successors > 0 ? (
                                <span className="text-emerald-700 font-bold">{r.ready_successors} Ready</span>
                              ) : (
                                <span className="text-slate-400 font-medium">0 Ready</span>
                              )}
                            </td>
                            <td className="py-4 px-4">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-semibold">
                                {topSkill}
                              </span>
                            </td>
                            <td className="py-4 px-5 text-right">
                              <button
                                onClick={() => setSelectedCriticalRole(r)}
                                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-2xs"
                              >
                                View Details
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-VIEW 2: RETENTION WATCH (Clean Table) */}
            {radarView === 'retention-watch' && (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="p-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-xl border border-slate-200 w-72">
                    <Search size={14} className="text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={riskSearchQuery}
                      onChange={(e) => setRiskSearchQuery(e.target.value)}
                      placeholder="Filter employees..."
                      className="bg-transparent text-xs text-slate-800 font-medium focus:outline-none w-full"
                    />
                  </div>
                  <span className="text-xs text-slate-400">Showing {filteredRiskEmployees.length} employees</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/80 text-slate-500 uppercase text-[10px] font-extrabold tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-5">Employee</th>
                        <th className="py-3 px-4">Role & Department</th>
                        <th className="py-3 px-4">Retention Risk</th>
                        <th className="py-3 px-4">Primary Factor</th>
                        <th className="py-3 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRiskEmployees.map((emp) => {
                        const isHigh = emp.urgency === 'High' || emp.attritionRisk >= 70;
                        return (
                          <tr key={emp.employee_id || emp.name} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-5">
                              <div className="font-extrabold text-slate-900">{emp.name}</div>
                              <div className="text-[11px] text-slate-400 font-mono">{emp.employee_id}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-800">{emp.role}</div>
                              <div className="text-[11px] text-slate-500">{emp.dept}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                isHigh ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {emp.attritionRisk}% {isHigh ? 'High Risk' : 'Moderate'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              {emp.contributingFactors && emp.contributingFactors[0] ? emp.contributingFactors[0] : 'Workload factor'}
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <button
                                onClick={() => triggerToast(`Scheduled 1-on-1 retention review with ${emp.name}.`)}
                                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer mr-1.5"
                              >
                                Schedule 1:1
                              </button>
                              <button
                                onClick={() => setChattingEmployee({ name: emp.name, role: emp.role })}
                                className="px-3 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition-colors cursor-pointer"
                              >
                                Retention Plan
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-VIEW 3: RECOMMENDED ACTIONS */}
            {radarView === 'actions' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {interventionEffectiveness.map((item, index) => (
                  <div key={index} className="p-4 bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                          {item.role_group}
                        </span>
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          -{item.risk_reduction_percentage}% Turnover Risk
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">{item.intervention_name}</h4>
                      <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-700">Recommended HR Strategy</span>
                      <button
                        onClick={() => triggerToast(`Applied ${item.intervention_name} strategy.`)}
                        className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                      >
                        Apply Strategy
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* TAB 3: COMPLIANCE & CERTIFICATIONS (With 90-Day Window & Mandatory Skill Flags) */}
        {activeTab === 'certifications' && (
          <div className="flex flex-col gap-5">
            <Card className="p-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs relative overflow-hidden">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Award size={16} className="text-blue-600" /> Certification Expiry & Mandatory Skill Exposure
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Monitors certifications gating mandatory skills inside the 90-day notification window to avoid audit non-compliance.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-bold border border-amber-200">
                    {certificationsData.filter(c => c.renewal_flag).length} Action Required (Within 90 Days)
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-white">
                <table className="w-full text-left border-collapse min-w-[950px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 h-11">
                      <th className="py-3 px-5 text-[11px] font-bold text-slate-500 uppercase tracking-wider align-middle min-w-[240px]">Employee</th>
                      <th className="py-3 px-4 text-[11px] font-bold text-slate-500 uppercase tracking-wider align-middle min-w-[260px]">Certification & Authority</th>
                      <th className="py-3 px-4 text-[11px] font-bold text-slate-500 uppercase tracking-wider align-middle min-w-[140px]">Verification</th>
                      <th className="py-3 px-4 text-[11px] font-bold text-slate-500 uppercase tracking-wider align-middle min-w-[130px]">Expiry Date</th>
                      <th className="py-3 px-4 text-[11px] font-bold text-slate-500 uppercase tracking-wider align-middle min-w-[140px]">Days Remaining</th>
                      <th className="py-3 px-5 text-[11px] font-bold text-slate-500 uppercase tracking-wider align-middle min-w-[180px]">Renewal Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {certificationsData.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400 text-sm font-semibold">No certification records found.</td>
                      </tr>
                    ) : (
                      [...certificationsData].sort((a, b) => (a.days_to_expiry ?? 0) - (b.days_to_expiry ?? 0)).map((cert, idx) => (
                        <tr
                          key={cert.certification_id || cert.id || idx}
                          className="border-b border-slate-100 hover:bg-slate-50/90 transition-colors cursor-pointer group h-16 min-h-[60px]"
                          onClick={() => setSelectedWorkforceEmployee({ id: cert.employee_id, name: cert.display_name || cert.employee_id, role: "Certified Practitioner" })}
                        >
                          <td className="py-4.5 px-6 align-middle min-w-[240px]">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-50 to-blue-50 text-indigo-700 flex items-center justify-center font-black text-xs border border-indigo-100 shadow-2xs group-hover:scale-105 transition-transform">
                                {(cert.employee_id || 'CR').substring(0, 2).toUpperCase()}
                              </div>
                              <div className="flex flex-col">
                                <span className="font-extrabold text-slate-900 text-sm group-hover:text-blue-600 transition-colors leading-snug">
                                  {cert.display_name || cert.employee_id}
                                </span>
                                <span className="text-[11px] font-bold text-slate-400 group-hover:text-blue-400 mt-0.5">{cert.employee_id}</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-4.5 px-5 align-middle min-w-[280px]">
                            <div className="flex flex-col">
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors text-sm">
                                  {cert.certification_name || cert.name}
                                </span>
                                {cert.is_mandatory_for_role && (
                                  <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                                    Mandatory Role Gated
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-slate-500 font-semibold mt-0.5">
                                {cert.issuing_authority || cert.issuer}
                              </span>
                            </div>
                          </td>
                          <td className="py-4.5 px-5 align-middle min-w-[140px]">
                            {cert.verification_status === 'Verified' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                                <ShieldCheck size={14} className="text-emerald-600" /> Verified
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-200">
                                Unverified
                              </span>
                            )}
                          </td>
                          <td className="py-4.5 px-5 align-middle min-w-[130px] text-xs font-black text-slate-700">{cert.expiry_date}</td>
                          <td className="py-4.5 px-5 align-middle min-w-[140px]">
                            <div className="flex items-center gap-1.5">
                              <span className={`text-sm font-bold ${cert.days_to_expiry < 0 ? 'text-rose-600' : cert.days_to_expiry <= 30 ? 'text-rose-600' : cert.days_to_expiry <= 90 ? 'text-amber-500' : 'text-emerald-600'}`}>
                                {cert.days_to_expiry}
                              </span>
                              <span className="text-[10px] font-black text-slate-400 uppercase">Days</span>
                            </div>
                          </td>
                          <td className="py-4.5 px-6 align-middle min-w-[180px]">
                            {cert.renewal_flag ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-700 text-[10px] font-black border border-amber-200 shadow-2xs animate-pulse">
                                <ShieldAlert size={14} className="text-amber-600" /> RENEWAL DUE (&lt;90D)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-[10px] font-black border border-emerald-200 shadow-2xs">
                                <CheckCircle2 size={14} className="text-emerald-600" /> COMPLIANT
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

      </div>

      {/* Critical Role Drilldown Modal */}
      {selectedCriticalRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-black">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">{selectedCriticalRole.role_title}</h3>
                  <p className="text-xs font-semibold text-rose-600">Critical Role Details</p>
                </div>
              </div>
              <button onClick={() => setSelectedCriticalRole(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 text-rose-900">
                <strong>Current Status:</strong>
                <p className="mt-1">
                  This role is experiencing talent scarcity in the external market with 0 ready internal successors. Immediate succession pairing is recommended.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-400 uppercase font-bold text-[10px]">Headcount Shortage</span>
                  <div className="text-base font-bold text-slate-900 mt-1">{selectedCriticalRole.headcount_gap} FTE</div>
                  <div className="text-[11px] text-slate-500">Target: {selectedCriticalRole.demand_headcount_net} | Current: {selectedCriticalRole.current_headcount}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-slate-400 uppercase font-bold text-[10px]">Succession Pipeline</span>
                  <div className="text-base font-bold text-rose-600 mt-1">{selectedCriticalRole.ready_successors || 0} Ready</div>
                  <div className="text-[11px] text-slate-500">Requires cross-training</div>
                </div>
              </div>

              <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200 text-blue-900">
                <span className="text-blue-700 uppercase font-bold text-[10px]">Recommended Action</span>
                <p className="mt-1 text-xs">
                  Pair with mid-level engineers for rapid mentorship, and open internal sourcing through the Digital Talent Marketplace.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setSelectedCriticalRole(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setSelectedCriticalRole(null);
                  triggerToast(`Initiated Succession Pairing for ${selectedCriticalRole.role_title}.`);
                }}
                className="px-4 py-2 text-xs font-black bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs cursor-pointer"
              >
                Initiate Succession Pairing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Twin Chat Modal for AI Retention Insights */}
      {chattingEmployee && (
        <TwinChatModal
          isOpen={true}
          onClose={() => setChattingEmployee(null)}
          employeeName={chattingEmployee.name}
          employeeRole={chattingEmployee.role}
        />
      )}

      {/* Workforce Employee Profile Modal */}
      {selectedWorkforceEmployee && (
        <WorkforceProfileModal
          isOpen={true}
          onClose={() => setSelectedWorkforceEmployee(null)}
          employeeId={selectedWorkforceEmployee.id}
          employeeName={selectedWorkforceEmployee.name}
          role={selectedWorkforceEmployee.role}
        />
      )}

      <QuickAddDepartmentModal
        isOpen={showAddDeptModal}
        onClose={() => setShowAddDeptModal(false)}
        onCreated={(deptName) => {
          setScope(deptName);
          triggerToast(`Added department "${deptName}" to Organization Twin.`);
        }}
      />
    </div>
  );
};
