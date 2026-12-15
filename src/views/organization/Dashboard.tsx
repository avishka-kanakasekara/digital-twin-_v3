import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Modal } from '../../components/Modal';
import {
  Users, Target, TrendingUp, TrendingDown, Activity, ExternalLink, HeartPulse,
  Layers, ShieldCheck, Clock, Building2, ChevronDown, AlertTriangle, RefreshCw,
  DollarSign, Briefcase, ArrowRight, Sparkles
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, ComposedChart, Line, PieChart, Pie
} from 'recharts';
import { Link, useNavigate } from 'react-router-dom';
import { useOrganizationMetrics } from '../../hooks/useOrganization';
import { useEmployee } from '../../contexts/EmployeeContext';
import { QuickAddDepartmentModal } from '../../components/QuickAddDepartmentModal';
import api, { successionAPI, type Department } from '../../lib/api';

type PeriodKey = 'Current Quarter (FY26)' | 'Year to Date (FY26)' | 'Trailing 12 Months';

interface CapabilityGapItem {
  role_id: string;
  role_title: string;
  dept: string;
  capability_gap_score: number;
  headcount_gap: number;
  workforce_readiness_score: number;
  readiness_band: string;
  time_to_close_build_months: number;
  critical_risk_flag?: boolean;
}

const RISK_COLORS: Record<string, string> = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#ef4444',
};

const READINESS_BADGE: Record<string, string> = {
  Green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Amber: 'bg-amber-50 text-amber-700 border-amber-200',
  Red: 'bg-rose-50 text-rose-700 border-rose-200',
};

function shortLabel(name: string, max = 20): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function formatCompactCurrency(value: number): string {
  if (!Number.isFinite(value)) return '$0';
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
}

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { employees, setCurrentEmployee } = useEmployee();
  const { metrics, loading: metricsLoading } = useOrganizationMetrics();

  const [drillDownInfo, setDrillDownInfo] = useState<{ isOpen: boolean; title: string; category: string } | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [deptSummary, setDeptSummary] = useState<any>(null);
  const [capabilityGaps, setCapabilityGaps] = useState<CapabilityGapItem[]>([]);
  const [criticalRoles, setCriticalRoles] = useState<any>(null);
  const [distributions, setDistributions] = useState<any>(null);
  const [anomalies, setAnomalies] = useState<any[]>([]);
  const [riskProfiles, setRiskProfiles] = useState<any[]>([]);
  const [successionOverview, setSuccessionOverview] = useState<any>(null);

  // Per-section independent loading flags so slow endpoints never stall fast ones
  const [deptLoading, setDeptLoading] = useState(true);
  const [gapLoading, setGapLoading] = useState(true);
  const [watchlistLoading, setWatchlistLoading] = useState(true);

  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodKey>('Trailing 12 Months');
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);

  const loadDashboardData = useCallback(() => {
    setDeptLoading(true);
    setGapLoading(true);
    setWatchlistLoading(true);

    let deptPending = 3;
    const doneDept = () => {
      deptPending -= 1;
      if (deptPending <= 0) setDeptLoading(false);
    };

    api.departments
      .list({ limit: 100 })
      .then((res) => {
        if (Array.isArray(res)) setDepartments(res);
      })
      .catch(() => {})
      .finally(doneDept);

    api.departments
      .getSummary()
      .then((res) => {
        if (res) setDeptSummary(res);
      })
      .catch(() => {})
      .finally(doneDept);

    api.workforce
      .getWorkforceDistributions()
      .then((res) => {
        if (res) setDistributions(res);
      })
      .catch(() => {})
      .finally(doneDept);

    api.workforce
      .getCapabilityGaps()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data ?? res?.roles ?? res?.gaps ?? []);
        setCapabilityGaps(Array.isArray(list) ? list : []);
      })
      .catch(() => setCapabilityGaps([]))
      .finally(() => setGapLoading(false));

    let watchPending = 4;
    const doneWatch = () => {
      watchPending -= 1;
      if (watchPending <= 0) setWatchlistLoading(false);
    };

    api.workforce
      .getCriticalRolesAtRisk()
      .then((res) => {
        if (res) setCriticalRoles(res);
      })
      .catch(() => {})
      .finally(doneWatch);

    api.organization
      .getAnomalies()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.anomalies ?? []);
        setAnomalies(Array.isArray(list) ? list : []);
      })
      .catch(() => setAnomalies([]))
      .finally(doneWatch);

    api.organization
      .getRiskProfiles()
      .then((res) => {
        if (Array.isArray(res)) setRiskProfiles(res);
      })
      .catch(() => {})
      .finally(doneWatch);

    successionAPI
      .overview()
      .then((res) => {
        if (res) setSuccessionOverview(res);
      })
      .catch(() => {})
      .finally(doneWatch);
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const anyRefreshing = deptLoading || gapLoading || watchlistLoading;

  // Chronological metrics normalized from live /api/organization/history
  const historySeries = useMemo(() => {
    return (metrics || []).map((item: any) => {
      const voluntary = Number(item.voluntaryAttritionRate ?? 0);
      const involuntary = Number(item.involuntaryAttritionRate ?? 0);
      const totalAttritionRate = Number((voluntary + involuntary).toFixed(2));
      const headcount = Number(item.totalHeadcount ?? 0);
      return {
        ...item,
        totalHeadcount: headcount,
        newHires: Number(item.newHires ?? 0),
        openPositions: Number(item.openPositions ?? 0),
        totalAttritionRate,
        retentionRate: Number((100 - totalAttritionRate).toFixed(1)),
        revenueM: Number((Number(item.revenue ?? 0) / 1_000_000).toFixed(2)),
        operatingCostM: Number((Number(item.operatingCost ?? 0) / 1_000_000).toFixed(2)),
        ebitdaM: Number((Number(item.ebitda ?? 0) / 1_000_000).toFixed(2)),
      };
    });
  }, [metrics]);

  const filteredHistoryData = useMemo(() => {
    if (selectedPeriod === 'Current Quarter (FY26)') return historySeries.slice(-3);
    if (selectedPeriod === 'Year to Date (FY26)') return historySeries.slice(-6);
    return historySeries.slice(-12);
  }, [historySeries, selectedPeriod]);

  const latestMetric = historySeries[historySeries.length - 1];
  const prevMetric = historySeries.length > 1 ? historySeries[historySeries.length - 2] : undefined;
  const firstVisibleMetric = filteredHistoryData[0];

  const netGrowth =
    latestMetric && firstVisibleMetric
      ? latestMetric.totalHeadcount - firstVisibleMetric.totalHeadcount
      : 0;

  const selectedDeptObj = useMemo(
    () => departments.find((d) => d.name.toLowerCase() === selectedDept.toLowerCase()),
    [departments, selectedDept]
  );

  // Live KPI values reflecting selectedDept or org-wide metrics
  const kpi = useMemo(() => {
    if (selectedDeptObj) {
      const retention = Number((100 - (selectedDeptObj.attrition_rate ?? 0)).toFixed(1));
      const perf = Number(selectedDeptObj.performance_score ?? 0);
      const target = Number(selectedDeptObj.target_score ?? 0);
      const perfGap = target ? Number((perf - target).toFixed(1)) : 0;
      return {
        orgHealth: selectedDeptObj.enps ?? 0,
        healthDeltaLabel: `${selectedDeptObj.risk_level} Risk`,
        healthPositive: selectedDeptObj.risk_level === 'Low',
        workforce: selectedDeptObj.headcount ?? 0,
        workforceDeltaLabel: `${selectedDeptObj.open_positions ?? 0} open`,
        productivity: perf,
        productivityLabel: target ? `${perfGap >= 0 ? '+' : ''}${perfGap}% vs target` : perf >= 90 ? 'Optimal' : 'Active',
        retention,
        retentionDeltaLabel: `${selectedDeptObj.attrition_rate ?? 0}% attr.`,
      };
    }

    const totalDeptHeadcount = departments.reduce((sum, d) => sum + (d.headcount ?? 0), 0);
    const totalDeptOpen = departments.reduce((sum, d) => sum + (d.open_positions ?? 0), 0);

    const orgHealth = latestMetric?.enps ?? deptSummary?.avg_enps ?? 0;
    const healthDelta =
      latestMetric && prevMetric ? Number((latestMetric.enps - prevMetric.enps).toFixed(1)) : null;

    const workforce = latestMetric?.totalHeadcount ?? (totalDeptHeadcount || 0);
    const wfPct =
      latestMetric && prevMetric && prevMetric.totalHeadcount
        ? (((latestMetric.totalHeadcount - prevMetric.totalHeadcount) / prevMetric.totalHeadcount) * 100).toFixed(1)
        : null;

    const productivity = latestMetric?.overallProductivityScore ?? deptSummary?.avg_performance_score ?? 0;
    const prodStatus = productivity >= 90 ? 'Optimal' : productivity >= 75 ? 'Healthy' : 'Needs Focus';

    const retention =
      latestMetric?.retentionRate ??
      (deptSummary?.avg_attrition_rate !== undefined
        ? Number((100 - Number(deptSummary.avg_attrition_rate)).toFixed(1))
        : 0);
    const retDelta =
      latestMetric && prevMetric
        ? Number((latestMetric.retentionRate - prevMetric.retentionRate).toFixed(1))
        : null;

    return {
      orgHealth,
      healthDeltaLabel:
        healthDelta !== null ? `${healthDelta >= 0 ? '+' : ''}${healthDelta}` : `${departments.length} units`,
      healthPositive: healthDelta === null || healthDelta >= 0,
      workforce,
      workforceDeltaLabel: wfPct !== null ? `${Number(wfPct) >= 0 ? '+' : ''}${wfPct}%` : `${totalDeptOpen} open`,
      productivity,
      productivityLabel: prodStatus,
      retention,
      retentionDeltaLabel: retDelta !== null ? `${retDelta >= 0 ? '+' : ''}${retDelta}%` : 'Live',
    };
  }, [selectedDeptObj, latestMetric, prevMetric, departments, deptSummary]);

  // Department chart data sorted highest performance first for clean horizontal readability
  const departmentChartData = useMemo(() => {
    return [...departments]
      .sort((a, b) => Number(b.performance_score ?? 0) - Number(a.performance_score ?? 0))
      .map((d) => ({
        id: d.id,
        name: shortLabel(d.name, 22),
        fullName: d.name,
        performanceScore: Number(d.performance_score ?? 0),
        targetScore: Number(d.target_score ?? 0),
        headcount: Number(d.headcount ?? 0),
        enps: Number(d.enps ?? 0),
        attritionRate: Number(d.attrition_rate ?? 0),
        riskLevel: d.risk_level || 'Low',
      }));
  }, [departments]);

  const riskBreakdownData = useMemo(() => {
    const counts =
      deptSummary?.risk_breakdown ||
      departments.reduce((acc: Record<string, number>, d) => {
        const lvl = d.risk_level || 'Low';
        acc[lvl] = (acc[lvl] || 0) + 1;
        return acc;
      }, {});
    return ['Low', 'Medium', 'High']
      .map((level) => ({ name: `${level} Risk`, level, value: Number(counts[level] || 0) }))
      .filter((item) => item.value > 0);
  }, [deptSummary, departments]);

  const filteredGaps = useMemo(() => {
    const list =
      selectedDept === 'All Departments'
        ? capabilityGaps
        : capabilityGaps.filter((g) =>
            (g.dept || '').toLowerCase().includes(selectedDept.toLowerCase().split(' ')[0])
          );
    return [...list]
      .sort((a, b) => (b.capability_gap_score ?? 0) - (a.capability_gap_score ?? 0))
      .slice(0, 5);
  }, [capabilityGaps, selectedDept]);

  const seniorityLevels = useMemo(() => {
    const exp = distributions?.experience;
    return Array.isArray(exp) ? exp.slice(0, 4) : [];
  }, [distributions]);

  const criticalRoleList = useMemo(() => {
    if (!criticalRoles) return [];
    const items =
      criticalRoles.at_risk_roles ??
      criticalRoles.critical_roles ??
      criticalRoles.roles ??
      criticalRoles.flagged_roles ??
      [];
    return Array.isArray(items) ? items : [];
  }, [criticalRoles]);

  const budgetUtilizationPct = useMemo(() => {
    const alloc = Number(deptSummary?.total_allocated_budget ?? 0);
    const spend = Number(deptSummary?.total_actual_spend ?? 0);
    if (!alloc) return 0;
    return Math.min(100, Math.round((spend / alloc) * 100));
  }, [deptSummary]);

  const talentFlowTotals = useMemo(() => {
    const totalHires = filteredHistoryData.reduce((s, d) => s + (d.newHires || 0), 0);
    const avgAttr = filteredHistoryData.length
      ? (filteredHistoryData.reduce((s, d) => s + (d.totalAttritionRate || 0), 0) / filteredHistoryData.length).toFixed(1)
      : '0.0';
    return { totalHires, avgAttr };
  }, [filteredHistoryData]);

  const drillDownRows = useMemo(() => {
    if (!drillDownInfo) return { depts: [], people: [] };
    const filteredDepts = selectedDeptObj ? [selectedDeptObj] : departments;
    const sortedDepts = [...filteredDepts].sort((a, b) => {
      if (drillDownInfo.category === 'Health') return (b.enps ?? 0) - (a.enps ?? 0);
      if (drillDownInfo.category === 'Workforce') return (b.headcount ?? 0) - (a.headcount ?? 0);
      if (drillDownInfo.category === 'Productivity') return (b.performance_score ?? 0) - (a.performance_score ?? 0);
      return (a.attrition_rate ?? 0) - (b.attrition_rate ?? 0);
    });

    const filteredPeople =
      selectedDept === 'All Departments'
        ? employees
        : employees.filter((e) =>
            (e.department || '').toLowerCase().includes(selectedDept.toLowerCase().split(' ')[0])
          );

    return {
      depts: sortedDepts.slice(0, 6),
      people: filteredPeople.slice(0, 6),
    };
  }, [drillDownInfo, departments, selectedDeptObj, selectedDept, employees]);

  const initialKpiLoading = metricsLoading && deptLoading;

  return (
    <div className="flex flex-col gap-4 text-left w-full pb-10">
      {/* Unified Filter Bar */}
      <section className="bg-white border border-slate-200/90 rounded-2xl px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 w-full">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative inline-flex items-center">
            <Building2 size={14} className="text-slate-400 pointer-events-none absolute left-3" />
            <select
              aria-label="Filter by department"
              value={selectedDept}
              onChange={(e) => {
                if (e.target.value === '__add__') {
                  setShowAddDeptModal(true);
                  return;
                }
                setSelectedDept(e.target.value);
              }}
              className="h-9 pl-8.5 pr-8 bg-slate-50/80 hover:bg-slate-100 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none transition-colors max-w-[240px] truncate"
            >
              <option value="All Departments">All Departments ({departments.length})</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.name}>
                  {dept.name}
                </option>
              ))}
              <option value="__add__">+ Add New Department...</option>
            </select>
            <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
          </div>

          <div className="relative inline-flex items-center">
            <Clock size={14} className="text-slate-400 pointer-events-none absolute left-3" />
            <select
              aria-label="Select time period"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value as PeriodKey)}
              className="h-9 pl-8.5 pr-8 bg-slate-50/80 hover:bg-slate-100 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none transition-colors"
            >
              <option value="Trailing 12 Months">Trailing 12 Months</option>
              <option value="Year to Date (FY26)">Year to Date (FY26)</option>
              <option value="Current Quarter (FY26)">Current Quarter (FY26)</option>
            </select>
            <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
          </div>

          {selectedDept !== 'All Departments' && (
            <button
              type="button"
              onClick={() => setSelectedDept('All Departments')}
              className="h-9 px-3 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 transition-colors cursor-pointer"
            >
              Clear Filter
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={loadDashboardData}
          disabled={anyRefreshing}
          className="h-9 px-3.5 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-50/80 hover:bg-slate-100 border border-slate-200/90 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={13} className={anyRefreshing ? 'animate-spin text-blue-600' : 'text-slate-500'} />
          <span>Refresh Live Data</span>
        </button>
      </section>

      {/* ROW 1: 4 Polished Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
        <button
          type="button"
          onClick={() => setDrillDownInfo({ isOpen: true, title: 'Org Health Index Breakdown', category: 'Health' })}
          className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-emerald-300/80 transition-all cursor-pointer flex items-center justify-between gap-3 text-left group"
        >
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block truncate">
              {selectedDeptObj ? 'Unit eNPS' : 'Org Health Index'}
            </span>
            <div className="flex items-baseline gap-1.5 mt-1.5 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {initialKpiLoading ? '—' : kpi.orgHealth}
              </h3>
              <span className="text-xs font-medium text-slate-400">/100</span>
              <span className={`ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md border inline-flex items-center gap-0.5 ${
                kpi.healthPositive
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200/70'
                  : 'text-amber-700 bg-amber-50 border-amber-200/70'
              }`}>
                {kpi.healthPositive ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                {kpi.healthDeltaLabel}
              </span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <HeartPulse size={18} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDrillDownInfo({ isOpen: true, title: 'Active Workforce Distribution', category: 'Workforce' })}
          className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-blue-300/80 transition-all cursor-pointer flex items-center justify-between gap-3 text-left group"
        >
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block truncate">Total Workforce</span>
            <div className="flex items-baseline gap-1.5 mt-1.5 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {initialKpiLoading ? '—' : kpi.workforce.toLocaleString()}
              </h3>
              <span className="text-xs font-medium text-slate-400">Staff</span>
              <span className="ml-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200/70 px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5">
                <TrendingUp size={10} /> {kpi.workforceDeltaLabel}
              </span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Users size={18} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDrillDownInfo({ isOpen: true, title: 'Departmental Productivity Index', category: 'Productivity' })}
          className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-purple-300/80 transition-all cursor-pointer flex items-center justify-between gap-3 text-left group"
        >
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block truncate">Productivity Score</span>
            <div className="flex items-baseline gap-1.5 mt-1.5 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {initialKpiLoading ? '—' : kpi.productivity}
              </h3>
              <span className="text-xs font-medium text-slate-400">%</span>
              <span className="ml-1 text-[10px] font-bold text-purple-700 bg-purple-50 border border-purple-200/70 px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5">
                <Activity size={10} /> {kpi.productivityLabel}
              </span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Target size={18} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDrillDownInfo({ isOpen: true, title: 'Workforce Retention Stability Index', category: 'Retention' })}
          className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-sky-300/80 transition-all cursor-pointer flex items-center justify-between gap-3 text-left group"
        >
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block truncate">Retention Rate</span>
            <div className="flex items-baseline gap-1.5 mt-1.5 flex-wrap">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-none">
                {initialKpiLoading ? '—' : kpi.retention}
              </h3>
              <span className="text-xs font-medium text-slate-400">%</span>
              <span className="ml-1 text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200/70 px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5">
                <TrendingUp size={10} /> {kpi.retentionDeltaLabel}
              </span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <ShieldCheck size={18} />
          </div>
        </button>
      </div>

      {/* ROW 2: Primary Analytics (Headcount Trajectory + Clean Readable Horizontal Dept Performance) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 w-full items-stretch">
        <div className="xl:col-span-6 bg-white border border-slate-200/90 shadow-2xs rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Workforce Headcount Trajectory</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Active staffing evolution across {selectedPeriod.toLowerCase()}</p>
            </div>
            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0 ${
              netGrowth >= 0
                ? 'text-emerald-700 bg-emerald-50 border-emerald-200/80'
                : 'text-rose-700 bg-rose-50 border-rose-200/80'
            }`}>
              {netGrowth >= 0 ? `+${netGrowth.toLocaleString()}` : netGrowth.toLocaleString()} Net Change
            </span>
          </div>
          <div className="h-[260px] w-full">
            {filteredHistoryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {metricsLoading ? 'Loading organization trajectory…' : 'No organization history records found.'}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredHistoryData} margin={{ top: 10, right: 14, left: -6, bottom: 4 }}>
                  <defs>
                    <linearGradient id="headcountGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={6} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} domain={['dataMin - 80', 'dataMax + 80']} />
                  <Tooltip
                    formatter={(val: any) => [`${Number(val).toLocaleString()} Staff`, 'Active Headcount']}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px', boxShadow: '0 8px 20px -6px rgba(15,23,42,0.12)' }}
                  />
                  <Area type="monotone" dataKey="totalHeadcount" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#headcountGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="xl:col-span-6 bg-white border border-slate-200/90 shadow-2xs rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Department Performance Velocity</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Live unit delivery scores (click a bar to filter dashboard)</p>
            </div>
            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200/80 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
              {departmentChartData.length} Units
            </span>
          </div>
          <div className="h-[260px] w-full overflow-y-auto pr-1" style={{ scrollbarWidth: 'thin' }}>
            {departmentChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {deptLoading ? 'Loading departments…' : 'No departments available.'}
              </div>
            ) : (
              <div style={{ height: `${Math.max(248, departmentChartData.length * 29)}px`, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={departmentChartData}
                    margin={{ top: 2, right: 18, left: 4, bottom: 2 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 10.5, fill: '#94a3b8' }} unit="%" />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                    />
                    <Tooltip
                      formatter={(val: any, _name: any, props: any) => [
                        `${val}% (Target ${props?.payload?.targetScore ?? 0}% · ${props?.payload?.headcount ?? 0} staff)`,
                        props?.payload?.fullName || 'Performance',
                      ]}
                      contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    />
                    <Bar
                      dataKey="performanceScore"
                      radius={[0, 6, 6, 0]}
                      barSize={16}
                      cursor="pointer"
                      onClick={(entry: any) => {
                        if (entry?.fullName) {
                          setSelectedDept((prev) => (prev === entry.fullName ? 'All Departments' : entry.fullName));
                        }
                      }}
                    >
                      {departmentChartData.map((entry) => {
                        const isAll = selectedDept === 'All Departments';
                        const isMatch = entry.fullName.toLowerCase() === selectedDept.toLowerCase();
                        return <Cell key={entry.id} fill={isAll || isMatch ? '#3b82f6' : '#cbd5e1'} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ROW 3: Talent Flow + Financial & Delivery Telemetry (Equal Heights & Clean Footers) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 w-full items-stretch">
        <div className="bg-white border border-slate-200/90 shadow-2xs rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Hiring, Open Positions &amp; Attrition</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Monthly hiring inflow, demand backlog &amp; attrition trend</p>
            </div>
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold shrink-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" /> Hires
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200/70">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Attrition %
              </span>
            </div>
          </div>

          <div className="h-[210px] w-full">
            {filteredHistoryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {metricsLoading ? 'Loading talent flow…' : 'No hiring metrics recorded.'}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={filteredHistoryData} margin={{ top: 8, right: 6, left: -14, bottom: 2 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={4} />
                  <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#f43f5e' }} unit="%" />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                  <Bar yAxisId="left" dataKey="newHires" name="New Hires" fill="#6366f1" radius={[5, 5, 0, 0]} maxBarSize={22} />
                  <Bar yAxisId="left" dataKey="openPositions" name="Open Positions" fill="#cbd5e1" radius={[5, 5, 0, 0]} maxBarSize={22} />
                  <Line yAxisId="right" type="monotone" dataKey="totalAttritionRate" name="Attrition %" stroke="#f43f5e" strokeWidth={2.25} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 mt-3 border-t border-slate-100">
            <div className="px-3 py-1.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Period Hires</span>
              <span className="text-xs font-bold text-slate-900 tabular-nums">{talentFlowTotals.totalHires.toLocaleString()}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Open Roles</span>
              <span className="text-xs font-bold text-slate-900 tabular-nums">{latestMetric?.openPositions ?? 0}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Avg Attrition</span>
              <span className="text-xs font-bold text-rose-600 tabular-nums">{talentFlowTotals.avgAttr}%</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 shadow-2xs rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Revenue, Operating Cost &amp; Delivery Pulse</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Financial performance ($M) alongside quality telemetry</p>
            </div>
            {latestMetric && (
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                Completion {Number(latestMetric.projectCompletionRate ?? 0).toFixed(0)}%
              </span>
            )}
          </div>

          <div className="h-[210px] w-full">
            {filteredHistoryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {metricsLoading ? 'Loading financial metrics…' : 'No financial telemetry recorded.'}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredHistoryData} margin={{ top: 8, right: 12, left: -12, bottom: 2 }}>
                  <defs>
                    <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={4} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} unit="M" />
                  <Tooltip
                    formatter={(val: any, name: any) => [`$${val}M`, name]}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Area type="monotone" dataKey="revenueM" name="Revenue" stroke="#3b82f6" strokeWidth={2.25} fill="url(#revenueGradient)" />
                  <Area type="monotone" dataKey="operatingCostM" name="Operating Cost" stroke="#8b5cf6" strokeWidth={2} fillOpacity={0} />
                  <Area type="monotone" dataKey="ebitdaM" name="EBITDA" stroke="#10b981" strokeWidth={2} fillOpacity={0} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 mt-3 border-t border-slate-100">
            <div className="px-3 py-1.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">CSAT Score</span>
              <span className="text-xs font-bold text-slate-900 tabular-nums">
                {latestMetric ? Number(latestMetric.csat ?? 0).toFixed(1) : '—'}
              </span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Training / Emp</span>
              <span className="text-xs font-bold text-slate-900 tabular-nums">
                {latestMetric ? `${Number(latestMetric.trainingHoursPerEmployee ?? 0).toFixed(1)} hrs` : '—'}
              </span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Compliance</span>
              <span className="text-xs font-bold text-emerald-700 tabular-nums">
                {latestMetric ? `${latestMetric.complianceScore ?? 0}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 4: 3 Live Intelligence Cards (Fast Incremental Hydration) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 w-full items-stretch">
        {/* Card 1: Department Risk Mix + Budget + Seniority */}
        <div className="bg-white border border-slate-200/90 shadow-2xs rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Org Risk &amp; Budget Health</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Unit risk distribution &amp; workforce seniority</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
              <DollarSign size={15} />
            </div>
          </div>

          {riskBreakdownData.length === 0 ? (
            <div className="py-10 flex items-center justify-center text-xs text-slate-400">
              {deptLoading ? 'Loading risk breakdown…' : 'No department risk data.'}
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="w-[140px] h-[140px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={riskBreakdownData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={60}
                      paddingAngle={3}
                    >
                      {riskBreakdownData.map((entry) => (
                        <Cell key={entry.level} fill={RISK_COLORS[entry.level] || '#94a3b8'} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 space-y-2 min-w-0">
                {riskBreakdownData.map((entry) => (
                  <div key={entry.level} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-700 font-medium truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: RISK_COLORS[entry.level] || '#94a3b8' }} />
                      {entry.name}
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">{entry.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3 pt-3 border-t border-slate-100 mt-3">
            {deptSummary?.total_allocated_budget > 0 && (
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1.5">
                  <span>Budget Utilization</span>
                  <span className="tabular-nums text-slate-900 font-bold">
                    {formatCompactCurrency(deptSummary.total_actual_spend)} / {formatCompactCurrency(deptSummary.total_allocated_budget)} ({budgetUtilizationPct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${budgetUtilizationPct}%` }} />
                </div>
              </div>
            )}

            {seniorityLevels.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Seniority Mix</span>
                {seniorityLevels.map((lvl: any) => (
                  <div key={lvl.name} className="flex items-center justify-between text-[11px] gap-2">
                    <span className="text-slate-600 truncate">{lvl.name}</span>
                    <span className="font-bold text-slate-800 tabular-nums shrink-0">{lvl.value}% ({lvl.count})</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Top Capability Gaps (from /api/workforce/capability-gaps -> res.data) */}
        <div className="bg-white border border-slate-200/90 shadow-2xs rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Critical Capability Gaps</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Live readiness &amp; shortage across target roles</p>
            </div>
            <Link
              to="/workforce"
              className="text-[11px] font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0 mt-0.5"
            >
              Details <ArrowRight size={12} />
            </Link>
          </div>

          <div className="flex-1 flex flex-col gap-2">
            {filteredGaps.length === 0 ? (
              <div className="flex-1 py-8 flex items-center justify-center text-xs text-slate-400">
                {gapLoading ? 'Loading capability gaps…' : 'No capability gaps for this filter.'}
              </div>
            ) : (
              filteredGaps.map((gap) => {
                const gapPct = Math.min(100, Math.round((gap.capability_gap_score ?? 0) * 100));
                const badgeClass = READINESS_BADGE[gap.readiness_band] || 'bg-slate-50 text-slate-700 border-slate-200';
                return (
                  <div key={gap.role_id} className="p-2.5 rounded-xl bg-slate-50/75 border border-slate-100 hover:border-blue-200 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">{gap.role_title}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${badgeClass}`}>
                        {gap.readiness_band}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500 mt-1">
                      <span className="truncate">{gap.dept}</span>
                      <span className="tabular-nums shrink-0 font-medium">
                        Gap {gapPct}% · {gap.headcount_gap > 0 ? `+${gap.headcount_gap} FTE` : 'Balanced'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200/70 overflow-hidden mt-1.5">
                      <div
                        className={`h-full rounded-full ${gap.readiness_band === 'Red' ? 'bg-rose-500' : gap.readiness_band === 'Amber' ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${gapPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Card 3: Live Executive Watchlist */}
        <div className="bg-white border border-slate-200/90 shadow-2xs rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Executive Watchlist</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Live anomalies, succession &amp; critical roles</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-violet-50 text-violet-600 border border-violet-100 flex items-center justify-center shrink-0">
              <Sparkles size={15} />
            </div>
          </div>

          <div className="flex-1 flex flex-col gap-2">
            {successionOverview?.totals && (
              <Link
                to="/succession"
                className="p-2.5 rounded-xl bg-blue-50/70 hover:bg-blue-50 border border-blue-200/70 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                    <Briefcase size={13} className="text-blue-600" />
                    Succession Readiness
                  </span>
                  <span className="text-[11px] font-bold text-blue-700 tabular-nums">
                    {successionOverview.totals.business_critical ?? 0} Critical
                  </span>
                </div>
                <p className="text-[11px] text-blue-700/90 mt-1">
                  {successionOverview.totals.critical_without_ready_successor ?? 0} without ready successor · Avg KT {successionOverview.totals.avg_kt_progress_pct ?? 0}%
                </p>
              </Link>
            )}

            {criticalRoleList.slice(0, 2).map((role: any) => (
              <Link
                key={role.role_id || role.role_title}
                to="/workforce"
                className="p-2.5 rounded-xl bg-amber-50/70 hover:bg-amber-50 border border-amber-200/70 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5 truncate">
                    <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                    <span className="truncate">{role.role_title}</span>
                  </span>
                  <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded shrink-0">
                    {role.ready_successors ?? 0} Ready
                  </span>
                </div>
                <p className="text-[11px] text-amber-800/90 mt-1 truncate">
                  {role.contributing_factors?.[0] || `${role.dept} · Scarcity ${Math.round((role.skill_scarcity_index ?? 0) * 100)}%`}
                </p>
              </Link>
            ))}

            {anomalies.slice(0, 2).map((anom: any, idx: number) => (
              <Link
                key={anom.id || anom.entity || idx}
                to="/workforce"
                className="p-2.5 rounded-xl bg-rose-50/70 hover:bg-rose-50 border border-rose-200/70 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-rose-950 truncate">
                    {anom.entity || anom.metric || anom.type || 'Organizational Signal'}
                  </span>
                  <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded uppercase shrink-0">
                    {anom.severity || 'Alert'}
                  </span>
                </div>
                <p className="text-[11px] text-rose-800/90 mt-1 line-clamp-2">
                  {anom.reason || anom.description || 'Anomaly detected in unit metrics.'}
                </p>
              </Link>
            ))}

            {riskProfiles.slice(0, 1).map((rp: any) => (
              <div
                key={rp.id || rp.employee_id}
                className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{rp.employee_name || rp.full_name || rp.employee_id}</p>
                  <p className="text-[10.5px] text-slate-500 truncate">{rp.primary_factor || rp.department || 'Retention signal'}</p>
                </div>
                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded shrink-0">
                  {Math.round(Number(rp.risk_score ?? 0))}% Risk
                </span>
              </div>
            ))}

            {watchlistLoading && !successionOverview?.totals && criticalRoleList.length === 0 && anomalies.length === 0 && (
              <div className="flex-1 py-8 flex items-center justify-center text-xs text-slate-400">
                Loading live watchlist…
              </div>
            )}

            {!watchlistLoading && !successionOverview?.totals && criticalRoleList.length === 0 && anomalies.length === 0 && riskProfiles.length === 0 && (
              <div className="flex-1 py-8 flex items-center justify-center text-xs text-slate-400">
                All live risk &amp; anomaly signals are clear.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Drill-down Interactive Modal */}
      <Modal
        isOpen={!!drillDownInfo?.isOpen}
        onClose={() => setDrillDownInfo(null)}
        title={drillDownInfo?.title || 'Drill-down Inspection'}
      >
        <div className="flex flex-col gap-4 p-1">
          <div className="flex items-center gap-3 p-3 bg-blue-50/80 border border-blue-200/80 rounded-xl text-xs font-bold text-blue-900">
            <div className="p-1.5 rounded-lg bg-blue-600 text-white shrink-0">
              <Layers size={15} />
            </div>
            <div>
              <p>Live breakdown for <span className="font-black text-blue-700">{drillDownInfo?.title}</span>.</p>
              <p className="text-[10px] text-blue-600/80 font-medium mt-0.5">Real database records from departments and active employees.</p>
            </div>
          </div>

          {drillDownRows.depts.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Operating Units</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {drillDownRows.depts.map((dept) => (
                  <button
                    key={dept.id}
                    type="button"
                    onClick={() => {
                      setSelectedDept(dept.name);
                      setDrillDownInfo(null);
                    }}
                    className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-xl flex items-center justify-between hover:border-blue-300 hover:bg-white transition-all text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{dept.name}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {dept.headcount} staff · Perf {dept.performance_score}% · eNPS {dept.enps}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 shrink-0">
                      {dept.risk_level}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {drillDownRows.people.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Employees</span>
              <div className="flex flex-col gap-2">
                {drillDownRows.people.map((emp) => (
                  <div
                    key={emp.id}
                    onClick={() => {
                      setCurrentEmployee(emp);
                      setDrillDownInfo(null);
                      navigate('/employee');
                    }}
                    className="p-3 bg-white border border-slate-200/90 rounded-xl flex justify-between items-center cursor-pointer hover:border-blue-300 transition-all group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {emp.initials || emp.full_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-xs text-slate-900 group-hover:text-blue-600 truncate">{emp.full_name}</h4>
                        <span className="text-[10px] text-slate-500 block truncate">{emp.role || 'Specialist'} · {emp.department || 'General'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                        Profile {Math.round(emp.profile_completeness ?? 0)}%
                      </span>
                      <ExternalLink size={13} className="text-slate-300 group-hover:text-blue-600 transition-colors" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {drillDownRows.depts.length === 0 && drillDownRows.people.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-6">No matching records found for this filter.</p>
          )}
        </div>
      </Modal>

      <QuickAddDepartmentModal
        isOpen={showAddDeptModal}
        onClose={() => setShowAddDeptModal(false)}
        onCreated={(deptName) => {
          setSelectedDept(deptName);
          loadDashboardData();
        }}
      />
    </div>
  );
};
