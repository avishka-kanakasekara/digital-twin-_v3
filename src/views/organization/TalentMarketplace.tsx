import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Sparkles,
  Plus,
  X,
  ChevronRight,
  Briefcase,
  Target,
  Compass,
  Building2,
  Users
} from 'lucide-react';
import api from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import type {
  MarketplaceOpportunity,
  MarketplaceApplication
} from './talentMarketplaceData';

// Circular Score Gauge Component
const CircularScoreGauge: React.FC<{ score: number }> = ({ score }) => {
  const radius = 19;
  const stroke = 3;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const isHigh = score >= 84;
  const strokeColor = isHigh ? '#10b981' : '#f59e0b';

  return (
    <div className="relative flex items-center justify-center shrink-0 w-12 h-12">
      <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 48 48">
        <circle
          cx="24"
          cy="24"
          r={radius}
          stroke="#f1f5f9"
          strokeWidth={stroke}
          fill="transparent"
        />
        <circle
          cx="24"
          cy="24"
          r={radius}
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="transparent"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <span className="absolute text-xs font-bold text-slate-800 tracking-tight tabular-nums">
        {score}
      </span>
    </div>
  );
};

export const TalentMarketplace: React.FC = () => {
  const { departments: settingsDepartments } = useSettings();
  // Admin / HR vs Hiring Manager perspective
  const [perspective, setPerspective] = useState<'HR' | 'Manager'>('HR');

  // Helper to map live backend items to full MarketplaceOpportunity
  const mapToMarketplaceOpportunity = (item: any): MarketplaceOpportunity => {
    const reqSkills = Array.isArray(item.required_skills) && item.required_skills.length > 0
      ? item.required_skills
      : (item.required_competencies || []).map((c: string, idx: number) => ({
          skill_id: `SKILL-DYN-${idx}`,
          skill_name: c,
          target_proficiency: 4,
          category: 'Technical',
        }));

    return {
      opportunity_id: item.opportunity_id || `OPP-${Date.now()}`,
      opportunity_type: item.opportunity_type || 'Role',
      linked_role_id: item.linked_role_id || '',
      linked_project_id: item.linked_project_id || '',
      org_unit_id: item.org_unit_id || '',
      org_unit_name: item.org_unit_name || item.dept || 'Enterprise',
      hiring_manager_id: item.hiring_manager_id || '',
      hiring_manager_name: item.hiring_manager_name || item.source_system || 'Talent Lead',
      title: item.title || item.role_title || 'Opportunity',
      description: item.description || '',
      required_skills: reqSkills,
      preferred_skills: [],
      min_years_experience: item.min_years_experience || 3,
      qualifications_required: item.qualifications_required || 'Relevant Experience',
      criticality_rating: item.criticality_rating || 'Tier 1',
      published_at: item.published_at || item.created_at || new Date().toISOString(),
      application_deadline: item.application_deadline || '2026-12-31',
      positions_available: item.positions_available || 1,
      duration_months: item.duration_months || null,
      capacity_required_pct: item.capacity_required_pct || 100,
      employment_type_eligible: item.employment_type_eligible || 'Internal & External',
      location: item.location || 'Hybrid',
      work_model: item.work_model || 'Hybrid',
      publication_status: 'Published',
      linked_gap_id: item.linked_gap_id || '',
    };
  };

  const [opportunities, setOpportunities] = useState<MarketplaceOpportunity[]>([]);
  const [applications, setApplications] = useState<MarketplaceApplication[]>([]);
  const [loadingMarketplace, setLoadingMarketplace] = useState(true);

  useEffect(() => {
    const loadMarketplaceData = async () => {
      setLoadingMarketplace(true);
      const [oppRes, appRes] = await Promise.allSettled([
        api.organization.getMarketplaceOpportunities(),
        api.organization.getApplications(),
      ]);
      if (oppRes.status === 'fulfilled' && Array.isArray(oppRes.value)) {
        setOpportunities(oppRes.value.map(mapToMarketplaceOpportunity));
      }
      if (appRes.status === 'fulfilled' && Array.isArray(appRes.value)) {
        setApplications(
          appRes.value.map((a: any): MarketplaceApplication => ({
            application_id: a.application_id,
            opportunity_id: a.opportunity_id,
            opportunity_title: a.opportunity_title,
            opportunity_type: a.opportunity_type || 'Role',
            org_unit_name: a.org_unit_name || 'Enterprise',
            employee_id: a.applicant_employee_id || a.employee_id || '',
            employee_name: a.applicant_name || a.employee_name || a.applicant_employee_id || 'Candidate',
            current_role_title: a.current_role_title || 'Specialist',
            current_org_unit_id: a.current_org_unit_id || '',
            current_org_unit_name: a.current_org_unit_name || a.org_unit_name || 'Enterprise',
            employee_location: a.employee_location || 'Colombo',
            tenure_years: Number(a.tenure_years ?? 1),
            application_date: a.application_date || a.created_at || '',
            current_stage: (a.status || a.current_stage || 'Applied') as MarketplaceApplication['current_stage'],
            stage_entered_at: a.stage_entered_at || a.created_at || '',
            stage_history: a.stage_history || '',
            override_reason: a.override_reason ?? null,
            manager_release_status: (a.manager_release_status || 'Not requested') as MarketplaceApplication['manager_release_status'],
            outcome_reason: a.outcome_reason ?? null,
            closed_gap_id: a.closed_gap_id ?? null,
            scores: {
              overall_match_pct: Number(a.scores?.overall_match_pct ?? a.fit_score ?? 0),
              skill_match_pct: Number(a.scores?.skill_match_pct ?? a.fit_score ?? 0),
              experience_match_pct: Number(a.scores?.experience_match_pct ?? 0),
              qualification_match_pct: Number(a.scores?.qualification_match_pct ?? 0),
              career_fit_pct: Number(a.scores?.career_fit_pct ?? 0),
              location_fit_pct: Number(a.scores?.location_fit_pct ?? 100),
              readiness_score: Number(a.scores?.readiness_score ?? a.scores?.readiness_pct ?? 0),
            },
            skill_gaps: Array.isArray(a.skill_gaps) ? a.skill_gaps : [],
            time_to_ready_months: Number(a.time_to_ready_months ?? 0),
            backfill_impact: a.backfill_impact || 'Standard',
          }))
        );
      }
      setLoadingMarketplace(false);
    };

    loadMarketplaceData();
    window.addEventListener('marketplace_opportunities_updated', loadMarketplaceData);
    return () => {
      window.removeEventListener('marketplace_opportunities_updated', loadMarketplaceData);
    };
  }, []);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'All' | 'Role' | 'Gig' | 'Project'>('All');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals & Panels
  const [showDetailModal, setShowDetailModal] = useState<MarketplaceOpportunity | null>(null);
  const [mlMatches, setMlMatches] = useState<any[]>([]);
  const [showTrackingModal, setShowTrackingModal] = useState(false);

  // Fetch candidate matches when inspecting an opportunity
  useEffect(() => {
    if (!showDetailModal) {
      setMlMatches([]);
      return;
    }
    api.organization
      .matchMarketplaceCandidates({
        opportunity: {
          title: showDetailModal.title,
          department: showDetailModal.org_unit_name,
          required_skills: showDetailModal.required_skills.map(s => s.skill_name),
        },
      })
      .then(res => setMlMatches(res?.matches?.slice(0, 4) || []))
      .catch(() => setMlMatches([]));
  }, [showDetailModal]);
  const [showPostModal, setShowPostModal] = useState(false);
  const [showAnnotationsModal, setShowAnnotationsModal] = useState(false);

  // Post Opportunity Form
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<'Role' | 'Gig' | 'Project' | 'Secondment'>('Role');
  const [newDept, setNewDept] = useState('');
  const [newSkills, setNewSkills] = useState('');
  const [newWorkModel, setNewWorkModel] = useState('Hybrid');
  const [newDescription, setNewDescription] = useState('');

  useEffect(() => {
    if (!newDept && settingsDepartments.length > 0) {
      setNewDept(settingsDepartments[0].name);
    }
  }, [newDept, settingsDepartments]);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  // Distinct Departments (live from Settings + opportunities)
  const departments = useMemo(() => {
    const set = new Set<string>(settingsDepartments.map((d) => d.name));
    opportunities.forEach((o) => {
      if (o.org_unit_name) set.add(o.org_unit_name);
    });
    return Array.from(set);
  }, [opportunities, settingsDepartments]);

  // Filtered Opportunities
  const filteredOpportunities = useMemo(() => {
    return opportunities.filter(opp => {
      const matchSearch =
        searchQuery === '' ||
        opp.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        opp.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        opp.org_unit_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        opp.required_skills.some(s => s.skill_name.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchType =
        activeFilter === 'All' ||
        opp.opportunity_type.toLowerCase() === activeFilter.toLowerCase();

      return matchSearch && matchType;
    });
  }, [opportunities, searchQuery, activeFilter]);

  // Department Demand Breakdown for Admin/HR Sidebar
  const deptDemand = useMemo(() => {
    const counts = new Map<string, number>();
    opportunities.forEach(o => {
      const unit = o.org_unit_name || 'Enterprise';
      counts.set(unit, (counts.get(unit) || 0) + (o.positions_available || 1));
    });
    return Array.from(counts.entries())
      .map(([name, positions]) => ({ name, positions }))
      .sort((a, b) => b.positions - a.positions)
      .slice(0, 5);
  }, [opportunities]);

  // Create New Opportunity (persisted directly to backend)
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const competencies = newSkills
      ? newSkills.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    try {
      const res = await api.organization.publishMarketplaceOpportunity({
        opportunity_type: newType,
        title: newTitle.trim(),
        org_unit_name: newDept || 'Enterprise',
        work_model: newWorkModel,
        description: newDescription.trim() || `${newType} opportunity in ${newDept || 'Enterprise'}.`,
        required_competencies: competencies,
        required_skills: competencies.map((name, idx) => ({
          skill_id: `SKL-${idx}`,
          skill_name: name,
          target_proficiency: 3,
          category: 'Core',
        })),
        status: 'Live',
        source_system: 'Talent Marketplace',
      });
      if (res?.opportunity) {
        setOpportunities((prev) => [mapToMarketplaceOpportunity(res.opportunity), ...prev]);
      }
      setShowPostModal(false);
      setNewTitle('');
      setNewSkills('');
      setNewDescription('');
      triggerToast(`Opportunity '${newTitle.trim()}' published to backend!`);
    } catch {
      triggerToast('Failed to publish opportunity.');
    }
  };

  return (
    <div className="flex flex-col gap-4 w-full pb-14 text-slate-800">
      {/* Toast Notification */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex items-center gap-2.5 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold animate-in slide-in-from-bottom-2 border border-slate-700">
          <span>{toastMessage}</span>
        </div>,
        document.body
      )}

      {/* Unified Marketplace Search & Filter Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          {/* Admin/HR vs Hiring Manager View */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-xl border border-slate-200/80 self-start xl:self-center">
            {([
              { id: 'HR', label: 'HR & Admin' },
              { id: 'Manager', label: 'Hiring Manager' },
            ] as const).map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPerspective(p.id)}
                className={`px-3 h-8 rounded-lg text-xs transition-all cursor-pointer ${
                  perspective === p.id
                    ? 'bg-white text-blue-700 font-bold shadow-2xs border border-slate-200/80'
                    : 'text-slate-600 font-semibold hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">

            <button
              type="button"
              onClick={() => setShowAnnotationsModal(true)}
              className="h-9 px-3 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <Compass size={13} className="text-slate-500" />
              <span>System Info</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} />
              <span>Post Opportunity</span>
            </button>
          </div>
        </div>

        {/* Integrated Search & Type Filters */}
        <div className="px-5 py-3 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search roles, projects, gigs, skills or people..."
              className="w-full pl-10 pr-4 h-9 bg-white hover:border-slate-300 border border-slate-200/90 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-blue-400 transition-all shadow-2xs placeholder:text-slate-400"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-white rounded-xl border border-slate-200/90 shrink-0 self-start lg:self-auto">
            {(['All', 'Role', 'Gig', 'Project'] as const).map(type => {
              const count = type === 'All'
                ? opportunities.length
                : opportunities.filter(o => o.opportunity_type.toLowerCase() === type.toLowerCase()).length;

              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setActiveFilter(type)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                    activeFilter === type
                      ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200/70'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{type === 'All' ? 'All Types' : `${type}s`}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    activeFilter === type ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {count}
                  </span>
                </button>
                );
              })}
            </div>
        </div>
      </section>

      {/* MAIN TWO-COLUMN WORKSPACE */}
      <div className="flex flex-col xl:flex-row items-start gap-4 w-full">
        {/* LEFT / MAIN COLUMN: Opportunities & Filters */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-3.5">

          {/* Header Row */}
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-900">
              Open Mobility Opportunities ({filteredOpportunities.length})
            </h2>
            <button
              onClick={() => {
                setActiveFilter('All');
                setSearchQuery('');
              }}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-0.5 cursor-pointer"
            >
              <span>All opportunities</span>
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Opportunity Cards Grid (2 per row on desktop/tablet) */}
          {filteredOpportunities.length === 0 ? (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-10 text-center text-xs text-slate-400">
              {loadingMarketplace ? 'Loading marketplace opportunities…' : 'No opportunities match the current filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              {filteredOpportunities.map((opp, idx) => {
                const reqSkillCount = opp.required_skills.length;
                const score = opp.criticality_rating === 'Tier 1' ? Math.min(96, 78 + reqSkillCount * 3) : Math.min(90, 72 + reqSkillCount * 3);
                const priority = opp.criticality_rating || (idx % 2 === 0 ? 'Tier 1' : 'Tier 2');
                const deadline = opp.application_deadline
                  ? `Closes ${new Date(opp.application_deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
                  : 'Open';
                const sourceCode = opp.opportunity_type === 'Role' ? 'RS' : opp.opportunity_type === 'Project' ? 'IA' : 'PS';
                const sourceName = opp.opportunity_type === 'Role' ? 'Recruitment' : opp.opportunity_type === 'Project' ? 'Team Assembly' : 'Project System';

                const metaSubtitle = `${opp.org_unit_name}${opp.org_unit_id ? ` · ${opp.org_unit_id}` : ''} · ${opp.work_model || 'Hybrid'} · ${opp.opportunity_type}`;

                const skillPills = opp.required_skills.slice(0, 4).map((s) => ({
                  name: s.skill_name,
                  target: Number(s.target_proficiency ?? (s as any).required_proficiency_level ?? 4),
                }));

                const typeBadgeLabel = opp.opportunity_type === 'Role' ? 'Internal Role' : opp.opportunity_type === 'Gig' ? 'Gig' : 'Project';
                const openPositions = opp.positions_available || 1;

                return (
                <div
                  key={opp.opportunity_id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-md hover:border-blue-300/80 transition-all flex flex-col justify-between gap-3 h-full"
                >
                  <div className="flex flex-col gap-2.5">
                    {/* Top Row: Pool Readiness Gauge + Title & Meta + Deadline */}
                    <div className="flex items-start gap-3">
                      <CircularScoreGauge score={score} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-medium text-slate-400">{deadline}</span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                            {openPositions} {openPositions === 1 ? 'Position' : 'Positions'}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 tracking-tight leading-snug mt-0.5 line-clamp-1">
                          {opp.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                          {metaSubtitle}
                        </p>
                      </div>
                    </div>

                    {/* Metadata Badges Row */}
                    <div className="flex items-center gap-1.5 flex-wrap text-[10.5px]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold border border-slate-200/70">
                        {opp.opportunity_type === 'Role' ? <Briefcase size={10} className="text-slate-500" /> : opp.opportunity_type === 'Gig' ? <Sparkles size={10} className="text-amber-500" /> : <Target size={10} className="text-indigo-500" />}
                        <span>{typeBadgeLabel}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 font-semibold border border-purple-200/80">
                        <span>{priority}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-semibold border border-blue-200/80">
                        <span className="w-3.5 h-3.5 rounded bg-blue-700 text-white text-[8.5px] font-bold flex items-center justify-center leading-none">
                          {sourceCode}
                        </span>
                        <span>{sourceName}</span>
                      </span>
                    </div>

                    {/* Description */}
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {opp.description}
                    </p>

                    {/* Required Skill Targets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {skillPills.map((sk, skIdx) => (
                        <span
                          key={skIdx}
                          className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md border bg-slate-50 text-slate-700 border-slate-200/90"
                        >
                          {sk.name} · Target L{sk.target}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Aligned Admin/HR Card Footer */}
                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 mt-auto">
                    <span className="text-[11px] text-slate-500 font-medium truncate">
                      Lead: <strong className="text-slate-700">{opp.hiring_manager_name}</strong>
                    </span>

                    <button
                      type="button"
                      onClick={() => setShowDetailModal(opp)}
                      className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Users size={12} />
                      <span>Inspect & Match</span>
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Admin & HR Pipeline Sidebar */}
        <div className="w-full xl:w-76 shrink-0 flex flex-col gap-4">
          {/* CARD 1: Candidate Pipeline */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
                Candidate Pipeline ({applications.length})
              </h3>
              <button
                onClick={() => setShowTrackingModal(true)}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-0.5 cursor-pointer"
              >
                <span>Track All</span>
                <ChevronRight size={13} />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {applications.slice(0, 3).map((app, i) => (
                <div key={app.application_id} className={`flex items-start justify-between gap-2 text-xs ${i > 0 ? 'pt-2.5 border-t border-slate-100' : ''}`}>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 leading-snug truncate">
                      {app.employee_name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {app.opportunity_title}
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    {app.current_stage}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* CARD 2: Mobility Demand by Department */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
                <Building2 size={14} className="text-blue-600" />
                <span>Demand by Department</span>
              </h3>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">Openings</span>
            </div>

            <div className="flex flex-col gap-2.5">
              {deptDemand.map((d) => (
                <div key={d.name} className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-slate-700 truncate">{d.name}</span>
                  <span className="text-[11px] font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/80 shrink-0 tabular-nums">
                    {d.positions} {d.positions === 1 ? 'role' : 'roles'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* TRACKING PIPELINE MODAL */}
      {showTrackingModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-4xl w-full max-h-[85vh] shadow-2xl flex flex-col gap-4 overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Application & Interest Tracker</h3>
                <p className="text-xs text-slate-500">Track real-time candidate progression and mobility stage transitions ({applications.length} Active Records)</p>
              </div>
              <button
                onClick={() => setShowTrackingModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3">Candidate</th>
                    <th className="py-2.5 px-3">Opportunity</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Fit</th>
                    <th className="py-2.5 px-3">Stage</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {applications.slice(0, 15).map(app => (
                    <tr key={app.application_id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {app.employee_name}
                        <span className="block text-[10px] font-normal text-slate-400">{app.application_id}</span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {app.opportunity_title}
                        <span className="block text-[10px] font-normal text-slate-400">{app.opportunity_type}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{app.org_unit_name}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 text-[10px]">
                          {app.scores.overall_match_pct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          {app.current_stage}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="text-[10px] font-semibold text-slate-600">
                          {app.manager_release_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowTrackingModal(false)}
                className="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-800"
              >
                Close Tracker
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* VIEW DETAILS MODAL */}
      {showDetailModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full shadow-2xl flex flex-col gap-4 border border-slate-200">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold text-[10px] border border-teal-200 uppercase tracking-wider">
                  {showDetailModal.opportunity_type}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{showDetailModal.title}</h3>
                <p className="text-xs text-slate-500">{showDetailModal.org_unit_name} · {showDetailModal.location}</p>
              </div>
              <button
                onClick={() => setShowDetailModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div>
                <h4 className="font-bold text-slate-800 mb-1">Opportunity Scope & Impact</h4>
                <p className="text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {showDetailModal.description}
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-1.5">Required Competencies & Proficiency Targets</h4>
                <div className="flex flex-wrap gap-1.5">
                  {showDetailModal.required_skills.map((s, idx) => (
                    <span key={idx} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold border border-slate-200">
                      {s.skill_name} (Target L{s.target_proficiency})
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-[11px]">
                <div>
                  <span className="text-slate-400 block font-medium">Hiring Manager</span>
                  <span className="font-bold text-slate-800">{showDetailModal.hiring_manager_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Work Arrangement</span>
                  <span className="font-bold text-slate-800">{showDetailModal.work_model}</span>
                </div>
              </div>

              {mlMatches.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <h4 className="font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                    <Users size={13} className="text-blue-600" />
                    <span>Top Matched Internal Candidates</span>
                  </h4>
                  <div className="flex flex-col gap-1.5">
                    {mlMatches.map((m, i) => (
                      <div key={m.employee_id || i} className="flex items-center justify-between bg-emerald-50/60 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                        <div>
                          <span className="font-bold text-slate-800">{m.name}</span>
                          <span className="text-slate-500 ml-1.5">· {m.current_role || m.department}</span>
                        </div>
                        <span className="font-bold text-emerald-700">{m.match_score}% Match</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowDetailModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setShowDetailModal(null);
                  setShowTrackingModal(true);
                }}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
              >
                Open Pipeline Tracker
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* POST OPPORTUNITY MODAL */}
      {showPostModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl flex flex-col gap-4 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
                  <Plus size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Post Opportunity</h3>
                  <p className="text-[11px] text-slate-500">Publish internal gig, project, or full-time role</p>
                </div>
              </div>
              <button
                onClick={() => setShowPostModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleCreatePost} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="e.g. Senior Machine Learning Engineer"
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-teal-600 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Type</label>
                  <select
                    value={newType}
                    onChange={e => setNewType(e.target.value as any)}
                    className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs"
                  >
                    <option value="Role">Internal Job</option>
                    <option value="Gig">Gig / Stretch</option>
                    <option value="Project">Project Assignment</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Department</label>
                  <select
                    value={newDept}
                    onChange={e => setNewDept(e.target.value)}
                    className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs"
                  >
                    {departments.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Work Model</label>
                  <select
                    value={newWorkModel}
                    onChange={e => setNewWorkModel(e.target.value)}
                    className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs"
                  >
                    <option value="Hybrid">Hybrid</option>
                    <option value="Remote">Remote</option>
                    <option value="On-site">On-site</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Required Skills (comma separated)</label>
                <input
                  type="text"
                  value={newSkills}
                  onChange={e => setNewSkills(e.target.value)}
                  placeholder="Python, MLOps, SQL"
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newDescription}
                  onChange={e => setNewDescription(e.target.value)}
                  placeholder="Key responsibilities and goals..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPostModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  Publish
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ANNOTATIONS MODAL */}
      {showAnnotationsModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl flex flex-col gap-3 border border-slate-200">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Compass size={16} className="text-teal-600" />
                <span>Marketplace Annotations</span>
              </h3>
              <button
                onClick={() => setShowAnnotationsModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <X size={14} />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Active telemetry connects 5 enterprise systems including Human Capital ERP, Learning Experience Platform, GitHub Commit Graph, and Project Jira boards.
            </p>
            <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              Recommendation matching engine: Cosine similarity on verified skill embedding vectors with tenure weighting.
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowAnnotationsModal(false)}
                className="px-4 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};
