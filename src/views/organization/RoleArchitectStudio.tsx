import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2, Globe, Send, Plus, Trash2, Share2, RefreshCw,
  Layers, ChevronRight, ArrowLeft, Check, UserCheck, Briefcase,
  X, ShieldCheck, ListChecks, Cpu, HeartHandshake, Search, Building2, ChevronDown
} from 'lucide-react';
import { saveNotification } from '../../lib/roleNotificationsStore';
import api from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { useEmployee } from '../../contexts/EmployeeContext';
import { useSettings } from '../../context/SettingsContext';

interface RequirementItem {
  id: string;
  text: string;
  accepted: boolean;
}

interface SkillItem {
  id: string;
  name: string;
  level: string;
  marketTrend: string;
  accepted: boolean;
}

interface BehaviouralItem {
  id: string;
  name: string;
  accepted: boolean;
}

interface BestFitEmployee {
  id: string;
  name: string;
  currentRole: string;
  department: string;
  fitScore: number;
  topSkills: string[];
  readiness: string;
  notified?: boolean;
}

export interface FutureRoleItem {
  id: string;
  title: string;
  department: string;
  seniority: string;
  levelCode: string;
  status: 'Draft' | 'Approved' | 'Published';
  aiResearched: boolean;
  description: string;
  requirements: RequirementItem[];
  technicalSkills: SkillItem[];
  behaviouralSkills: BehaviouralItem[];
  publishChannels: { marketplace: boolean; linkedin: boolean };
  candidates: BestFitEmployee[];
}

interface RoleArchitectStudioProps {
  onRolePublished?: (newRole: any) => void;
}

const extractLevelCode = (seniority: string): string => {
  const match = seniority.match(/L\d/i);
  return match ? match[0].toUpperCase() : 'L4';
};

export const RoleArchitectStudio: React.FC<RoleArchitectStudioProps> = ({ onRolePublished }) => {
  const { user } = useAuth();
  const { currentEmployee } = useEmployee();
  const {
    departments: settingsDepartments,
    skills: catalogSkills,
    roles: adminRoleDefinitions,
  } = useSettings();
  const approver = currentEmployee || user;
  const approverName = approver?.full_name || approver?.email || 'HR Reviewer';

  const [roles, setRoles] = useState<FutureRoleItem[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);

  // null = landing "Future roles" grid view; string = editing existing role; 'new' = creating new role
  const [activeRoleId, setActiveRoleId] = useState<string | null>(null);
  const [workspaceStage, setWorkspaceStage] = useState<1 | 2 | 3>(1);

  // Active Role Editor State
  const [editingId, setEditingId] = useState<string>('NEW');
  const [roleTitle, setRoleTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [seniority, setSeniority] = useState('L4 - Senior Professional');
  const [roleDescription, setRoleDescription] = useState('');
  const [status, setStatus] = useState<'Draft' | 'Approved' | 'Published'>('Draft');
  const [aiResearched, setAiResearched] = useState(false);

  const [requirements, setRequirements] = useState<RequirementItem[]>([]);
  const [technicalSkills, setTechnicalSkills] = useState<SkillItem[]>([]);
  const [behaviouralSkills, setBehaviouralSkills] = useState<BehaviouralItem[]>([]);
  const [publishChannels, setPublishChannels] = useState({ marketplace: true, linkedin: false });
  const [candidates, setCandidates] = useState<BestFitEmployee[]>([]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [marketAnalysisStatus, setMarketAnalysisStatus] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!department && settingsDepartments.length > 0) {
      setDepartment(settingsDepartments[0].name);
    }
  }, [department, settingsDepartments]);

  const mapBackendRole = (br: any, idx: number): FutureRoleItem => {
    const rid = br.future_role_id || br.id || `ROLE-${2001 + idx}`;
    const level = extractLevelCode(br.career_level_id || 'L4');
    const rawStatus = (br.status || '').toLowerCase();
    const normalizedStatus: 'Draft' | 'Approved' | 'Published' =
      rawStatus === 'live' || rawStatus === 'published'
        ? 'Published'
        : rawStatus === 'approved'
          ? 'Approved'
          : 'Draft';

    const reqSkills = Array.isArray(br.role_skill_requirements) ? br.role_skill_requirements : [];
    const customReqs = Array.isArray(br.requirements) ? br.requirements : [];
    const respList = Array.isArray(br.key_responsibilities) ? br.key_responsibilities : [];
    const customBeh = Array.isArray(br.behavioural_skills) ? br.behavioural_skills : [];

    return {
      id: rid,
      title: br.role_title || 'Untitled Role',
      department: br.dept || '',
      seniority: br.career_level_id || 'L4 - Senior Professional',
      levelCode: level,
      status: normalizedStatus,
      aiResearched: Boolean(br.ai_researched ?? reqSkills.length > 0),
      description: br.role_purpose || (br.strategy_driver_name ? `Aligned with ${br.strategy_driver_name}.` : ''),
      requirements:
        customReqs.length > 0
          ? customReqs
          : respList.map((txt: string, rIdx: number) => ({
              id: `req-${rid}-${rIdx}`,
              text: txt,
              accepted: true,
            })),
      technicalSkills: reqSkills.map((s: any, sIdx: number) => {
        const lvlNum = Number(s.target_proficiency ?? s.required_proficiency_level ?? 4);
        const lvlLabel =
          lvlNum >= 5 ? 'Expert (L5)' : lvlNum >= 4 ? 'Advanced (L4)' : lvlNum >= 3 ? 'Proficient (L3)' : 'Foundational (L2)';
        return {
          id: s.role_skill_req_id || `ts-${rid}-${sIdx}`,
          name: s.skill_name || '',
          level: lvlLabel,
          marketTrend: s.acquisition_route || 'Required',
          accepted: true,
        };
      }),
      behaviouralSkills: customBeh,
      publishChannels: br.publish_channels || {
        marketplace: true,
        linkedin: normalizedStatus === 'Published',
      },
      candidates: [],
    };
  };

  useEffect(() => {
    setRolesLoading(true);
    api.organization
      .getFutureRoles()
      .then((backendRoles) => {
        if (Array.isArray(backendRoles)) {
          setRoles(backendRoles.map(mapBackendRole));
        }
      })
      .catch(() => setRoles([]))
      .finally(() => setRolesLoading(false));
  }, []);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const openCreateRole = () => {
    const nextNum = 2001 + roles.length;
    setEditingId(`ROLE-${nextNum}`);
    setRoleTitle('');
    setDepartment(settingsDepartments[0]?.name || '');
    setSeniority('L4 - Senior Professional');
    setRoleDescription('');
    setStatus('Draft');
    setAiResearched(false);
    setRequirements([]);
    setTechnicalSkills([]);
    setBehaviouralSkills([]);
    setPublishChannels({ marketplace: true, linkedin: false });
    setCandidates([]);
    setWorkspaceStage(1);
    setActiveRoleId('new');
  };

  const openExistingRole = (role: FutureRoleItem) => {
    setEditingId(role.id);
    setRoleTitle(role.title);
    setDepartment(role.department);
    setSeniority(role.seniority);
    setRoleDescription(role.description);
    setStatus(role.status);
    setAiResearched(role.aiResearched);
    setRequirements(role.requirements);
    setTechnicalSkills(role.technicalSkills);
    setBehaviouralSkills(role.behaviouralSkills);
    setPublishChannels(role.publishChannels);
    setCandidates(role.candidates);
    setWorkspaceStage(role.status === 'Published' ? 3 : role.aiResearched || role.technicalSkills.length > 0 ? 2 : 1);
    setActiveRoleId(role.id);

    // Fetch live matched internal candidates from backend ML matcher when inspecting an existing role
    if (role.candidates.length === 0) {
      api.organization
        .matchMarketplaceCandidates({
          opportunity: {
            title: role.title,
            department: role.department,
            required_skills: role.technicalSkills.map((s) => s.name).filter(Boolean),
          },
        })
        .then((res) => {
          if (Array.isArray(res?.matches)) {
            const mapped: BestFitEmployee[] = res.matches.slice(0, 6).map((m: any, idx: number) => ({
              id: m.employee_id || `cand-${idx}`,
              name: m.name || m.employee_id,
              currentRole: m.current_role || 'Specialist',
              department: m.department || role.department,
              fitScore: m.match_score ?? 0,
              topSkills: m.matched_skills || [],
              readiness: m.match_score >= 85 ? 'Ready Now' : m.match_score >= 70 ? 'Ready in 3-6 Months' : 'Requires Upskilling',
              notified: false,
            }));
            setCandidates(mapped);
          }
        })
        .catch(() => {});
    }
  };

  const upsertRoleState = (overrides?: Partial<FutureRoleItem>) => {
    const record: FutureRoleItem = {
      id: editingId,
      title: roleTitle.trim() || 'Untitled Future Role',
      department,
      seniority,
      levelCode: extractLevelCode(seniority),
      status,
      aiResearched,
      description: roleDescription,
      requirements,
      technicalSkills,
      behaviouralSkills,
      publishChannels,
      candidates,
      ...overrides,
    };

    setRoles((prev) => {
      const exists = prev.some((r) => r.id === record.id);
      if (exists) {
        return prev.map((r) => (r.id === record.id ? record : r));
      }
      return [record, ...prev];
    });
    setActiveRoleId(record.id);
    return record;
  };

  const loadTemplate = (title: string, dept: string, desc: string, reqSkills?: string[]) => {
    setRoleTitle(title);
    setDepartment(dept);
    setRoleDescription(desc);
    if (reqSkills && reqSkills.length > 0) {
      setTechnicalSkills(
        reqSkills.map((name, idx) => ({
          id: `ts-tpl-${idx}`,
          name,
          level: 'Advanced (L4)',
          marketTrend: 'Catalog Requirement',
          accepted: true,
        }))
      );
    }
    triggerToast(`Loaded role template "${title}".`);
  };

  // Step 1 -> Step 2: Backend ML Benchmarking & Talent Matching
  const handleGenerateRoleWithAI = async () => {
    if (!roleTitle.trim()) {
      triggerToast('Please provide a role title first.');
      return;
    }

    setIsGenerating(true);
    setMarketAnalysisStatus('Querying 5B Strategy predictor, skills taxonomy & TF-IDF talent matcher...');

    // Match skills dynamically from Admin Settings skills dictionary against role title/description
    const combinedQuery = `${roleTitle} ${roleDescription} ${department}`.toLowerCase();
    const matchedCatalogSkills = catalogSkills.filter((sk) =>
      combinedQuery.split(/\W+/).some((tok) => tok.length > 2 && sk.toLowerCase().includes(tok))
    );
    const chosenSkillNames = (matchedCatalogSkills.length > 0 ? matchedCatalogSkills : catalogSkills).slice(0, 5);

    const nextTechSkills: SkillItem[] =
      technicalSkills.length > 0
        ? technicalSkills
        : chosenSkillNames.map((sk, idx) => ({
            id: `ts-${Date.now()}-${idx}`,
            name: sk,
            level: idx < 2 ? 'Advanced (L4)' : 'Proficient (L3)',
            marketTrend: 'Taxonomy Match',
            accepted: true,
          }));

    const nextReqs: RequirementItem[] =
      requirements.length > 0
        ? requirements
        : [
            {
              id: `req-${Date.now()}-1`,
              text: roleDescription.trim() || `Own ${roleTitle} outcomes within ${department || 'Enterprise'}.`,
              accepted: true,
            },
          ];

    let nextCandidates: BestFitEmployee[] = [];

    try {
      const [predRes, matchRes] = await Promise.allSettled([
        api.organization.predictRole5B({
          role_title: roleTitle,
          dept: department,
          career_level_id: extractLevelCode(seniority),
          business_criticality_index: 0.85,
          role_evolution_class: 'Emerging',
        }),
        api.organization.matchMarketplaceCandidates({
          opportunity: {
            title: roleTitle,
            department,
            required_skills: nextTechSkills.map((s) => s.name),
          },
        }),
      ]);

      if (matchRes.status === 'fulfilled' && Array.isArray(matchRes.value?.matches)) {
        nextCandidates = matchRes.value.matches.slice(0, 6).map((m: any, idx: number) => ({
          id: m.employee_id || `ml-cand-${idx + 1}`,
          name: m.name || m.employee_id,
          currentRole: m.current_role || 'Specialist',
          department: m.department || department,
          fitScore: m.match_score ?? 0,
          topSkills: m.matched_skills || [],
          readiness:
            m.match_score >= 85
              ? 'Ready Now'
              : m.match_score >= 70
                ? 'Ready in 3-6 Months'
                : 'Requires Upskilling',
          notified: false,
        }));
      }

      const predSummary =
        predRes.status === 'fulfilled' && predRes.value?.prediction?.summary
          ? ` (${predRes.value.prediction.summary})`
          : '';
      triggerToast(`Backend benchmark complete${predSummary}`);
    } catch {
      triggerToast('Saved draft role with matched skills.');
    } finally {
      setRequirements(nextReqs);
      setTechnicalSkills(nextTechSkills);
      setCandidates(nextCandidates);
      setAiResearched(true);
      setStatus((prev) => (prev === 'Published' ? 'Published' : 'Draft'));
      upsertRoleState({
        aiResearched: true,
        status: status === 'Published' ? 'Published' : 'Draft',
        requirements: nextReqs,
        technicalSkills: nextTechSkills,
        behaviouralSkills,
        candidates: nextCandidates,
      });
      setIsGenerating(false);
      setMarketAnalysisStatus(null);
      setWorkspaceStage(2);
    }
  };

  // Requirement / Skill / Behavioural Accept-Reject & Add/Remove
  const toggleRequirement = (id: string) => {
    const next = requirements.map((r) => (r.id === id ? { ...r, accepted: !r.accepted } : r));
    setRequirements(next);
    upsertRoleState({ requirements: next });
  };

  const addRequirement = () => {
    const text = window.prompt('Enter role requirement:');
    if (!text?.trim()) return;
    const next = [...requirements, { id: `req-${Date.now()}`, text: text.trim(), accepted: true }];
    setRequirements(next);
    upsertRoleState({ requirements: next });
  };

  const toggleTechnicalSkill = (id: string) => {
    const next = technicalSkills.map((s) => (s.id === id ? { ...s, accepted: !s.accepted } : s));
    setTechnicalSkills(next);
    upsertRoleState({ technicalSkills: next });
  };

  const updateSkillLevel = (id: string, level: string) => {
    const next = technicalSkills.map((s) => (s.id === id ? { ...s, level } : s));
    setTechnicalSkills(next);
    upsertRoleState({ technicalSkills: next });
  };

  const addTechnicalSkill = () => {
    const name = window.prompt('Enter technical skill name:');
    if (!name?.trim()) return;
    const next = [
      ...technicalSkills,
      { id: `ts-${Date.now()}`, name: name.trim(), level: 'Advanced (L4)', marketTrend: '+25% YoY', accepted: true },
    ];
    setTechnicalSkills(next);
    upsertRoleState({ technicalSkills: next });
  };

  const removeTechnicalSkill = (id: string) => {
    const next = technicalSkills.filter((s) => s.id !== id);
    setTechnicalSkills(next);
    upsertRoleState({ technicalSkills: next });
  };

  const toggleBehavioural = (id: string) => {
    const next = behaviouralSkills.map((b) => (b.id === id ? { ...b, accepted: !b.accepted } : b));
    setBehaviouralSkills(next);
    upsertRoleState({ behaviouralSkills: next });
  };

  const addBehavioural = () => {
    const name = window.prompt('Enter behavioural competency:');
    if (!name?.trim()) return;
    const next = [...behaviouralSkills, { id: `bh-${Date.now()}`, name: name.trim(), accepted: true }];
    setBehaviouralSkills(next);
    upsertRoleState({ behaviouralSkills: next });
  };

  // Step 3: You decide (HR Approval)
  const handleApproveRole = () => {
    setStatus('Approved');
    upsertRoleState({ status: 'Approved' });
    api.organization.updateFutureRoleStatus(editingId, 'Approved', approverName).catch(() => {});
    triggerToast(`"${roleTitle || editingId}" approved by HR! Ready to publish.`);
  };

  // Step 4: Publish
  const handlePublishRole = () => {
    const channels: string[] = [];
    if (publishChannels.marketplace) channels.push('Digital Talent Marketplace');
    if (publishChannels.linkedin) channels.push('LinkedIn Jobs');

    if (channels.length === 0) {
      triggerToast('Please select at least one publishing channel.');
      return;
    }

    const acceptedSkills = technicalSkills.filter((s) => s.accepted);
    const newRoleObj = {
      future_role_id: editingId,
      role_title: roleTitle || 'Untitled Future Role',
      dept: department,
      career_level_id: seniority,
      status: 'Live',
      role_evolution_class: 'Emerging',
      criticality_tier: 'Tier 1',
      business_criticality_index: 0.92,
      strategy_driver_name: 'Strategic Workforce Transformation',
      role_skill_requirements: acceptedSkills.map((s) => ({
        skill_name: s.name,
        required_proficiency_level: 4,
        is_mandatory: true,
      })),
      five_b_strategy: {
        recommended_action: 'Build',
        summary: 'Build 60% internal upskilling + Buy 25% + Bot 15%',
      },
      current_headcount: 0,
      gap: '+4',
      build_cost_lkr: 1400000,
      buy_cost_lkr: 3200000,
    };

    api.organization.createFutureRole(newRoleObj).catch((err: any) => {
      console.warn('Backend createFutureRole sync notice:', err);
    });

    if (publishChannels.marketplace) {
      const marketplaceOpp = {
        opportunity_id: `OPP-ARCH-${editingId.replace('ROLE-', '')}`,
        opportunity_type: 'Role',
        linked_role_id: editingId,
        title: roleTitle || 'Untitled Future Role',
        org_unit_name: department,
        criticality_rating: 'Tier 1',
        estimated_effort: '100% Full-time (Permanent)',
        description: roleDescription || 'Strategic enterprise role architected via Role Architect.',
        required_competencies: acceptedSkills.map((s) => s.name),
        application_deadline: '2026-12-31',
        status: 'Live',
        syndication_channels: channels,
        source_system: 'Role Architect',
        created_at: new Date().toISOString(),
      };

      api.organization
        .publishMarketplaceOpportunity(marketplaceOpp)
        .then(() => {
          window.dispatchEvent(new Event('marketplace_opportunities_updated'));
        })
        .catch((err: any) => {
          console.warn('Backend publishMarketplaceOpportunity sync notice:', err);
        });
    }

    setStatus('Published');
    upsertRoleState({ status: 'Published', publishChannels });
    if (onRolePublished) onRolePublished(newRoleObj);
    triggerToast(`Published "${roleTitle}" to ${channels.join(' & ')}!`);
  };

  // Step 6: Notify
  const handleNotifyEmployee = (employee: BestFitEmployee) => {
    saveNotification({
      id: `notif-${Date.now()}-${employee.id}`,
      type: 'role_architect_match',
      roleTitle: roleTitle || 'Future Role',
      department,
      source: 'Role Architect',
      employeeId: employee.id,
      employeeName: employee.name,
      fitScore: employee.fitScore,
      matchedSkills: employee.topSkills,
      skillGaps: ['Advanced Domain Certifications'],
      timestamp: 'Just now',
      status: 'unread',
      description: `HR Role Architect matched you (${employee.fitScore}% fit) for "${roleTitle}".`,
      channels: ['Internal Talent Marketplace', 'Career Coach Portal'],
    });

    const nextCands = candidates.map((c) => (c.id === employee.id ? { ...c, notified: true } : c));
    setCandidates(nextCands);
    upsertRoleState({ candidates: nextCands });
    triggerToast(`Notification dispatched to ${employee.name}'s Career Coach!`);
  };

  const handleNotifyAllMatches = () => {
    candidates.forEach((c) => {
      saveNotification({
        id: `notif-${Date.now()}-${c.id}`,
        type: 'role_architect_match',
        roleTitle: roleTitle || 'Future Role',
        department,
        source: 'Role Architect',
        employeeId: c.id,
        employeeName: c.name,
        fitScore: c.fitScore,
        matchedSkills: c.topSkills,
        skillGaps: ['Advanced Domain Certifications'],
        timestamp: 'Just now',
        status: 'unread',
        description: `HR Role Architect matched you (${c.fitScore}% fit) for "${roleTitle}".`,
        channels: ['Internal Talent Marketplace', 'Career Coach Portal'],
      });
    });

    const nextCands = candidates.map((c) => ({ ...c, notified: true }));
    setCandidates(nextCands);
    upsertRoleState({ candidates: nextCands });
    triggerToast(`Notifications dispatched to all ${candidates.length} candidates via Career Coach!`);
  };

  const acceptedCounts = useMemo(() => ({
    req: requirements.filter((r) => r.accepted).length,
    tech: technicalSkills.filter((s) => s.accepted).length,
    beh: behaviouralSkills.filter((b) => b.accepted).length,
  }), [requirements, technicalSkills, behaviouralSkills]);

  const [roleSearch, setRoleSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Published' | 'Approved' | 'Draft'>('All');
  const [deptFilter, setDeptFilter] = useState<string>('All Departments');

  const roleDepartments = useMemo(() => {
    const names = new Set<string>();
    roles.forEach((r) => {
      if (r.department) names.add(r.department);
    });
    return Array.from(names).sort();
  }, [roles]);

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    return roles.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (deptFilter !== 'All Departments' && r.department !== deptFilter) return false;
      if (!q) return true;
      const skillMatch = r.technicalSkills.some((s) => s.name.toLowerCase().includes(q));
      return (
        r.title.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.levelCode.toLowerCase().includes(q) ||
        skillMatch
      );
    });
  }, [roles, roleSearch, statusFilter, deptFilter]);

  const roleStats = useMemo(() => {
    const total = roles.length;
    const published = roles.filter((r) => r.status === 'Published').length;
    const benchmarked = roles.filter((r) => r.aiResearched).length;
    const totalSkills = roles.reduce(
      (sum, r) => sum + r.technicalSkills.filter((s) => s.accepted).length,
      0
    );
    return { total, published, benchmarked, totalSkills };
  }, [roles]);

  const statusBadgeClass = (st: FutureRoleItem['status']) => {
    if (st === 'Published') return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
    if (st === 'Approved') return 'bg-blue-50 text-blue-700 border-blue-200/80';
    return 'bg-amber-50 text-amber-700 border-amber-200/80';
  };

  return (
    <div className="flex flex-col gap-4 text-left w-full pb-12">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-fade-in">
          <div className="bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2.5 border border-slate-700 text-xs font-semibold">
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* ================= UNIFIED ROLE ARCHITECT SECTION ================= */}
      {activeRoleId === null ? (
        <div className="flex flex-col gap-4 w-full">
          {/* Standard Top Search, Status & Create Control Bar */}
          <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-xl border border-slate-200/80">
                {(['All', 'Published', 'Approved', 'Draft'] as const).map((st) => {
                  const count =
                    st === 'All'
                      ? roles.length
                      : roles.filter((r) => r.status === st).length;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`h-8 px-3 rounded-lg text-xs transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                        statusFilter === st
                          ? 'bg-white text-blue-700 font-bold shadow-2xs border border-slate-200/80'
                          : 'text-slate-600 font-semibold hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      <span>{st === 'All' ? 'All Roles' : st}</span>
                      <span
                        className={`text-[10px] px-1.5 rounded-full font-bold ${
                          statusFilter === st
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-slate-200/70 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  {rolesLoading ? 'Syncing roles…' : 'Define · Benchmark · Publish'}
                </span>
                <button
                  type="button"
                  onClick={openCreateRole}
                  className="h-9 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 rounded-xl shadow-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Plus size={14} strokeWidth={2.5} />
                  <span>Create Role</span>
                </button>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-0">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={roleSearch}
                  onChange={(e) => setRoleSearch(e.target.value)}
                  placeholder="Search future roles, role codes, departments, or skills..."
                  className="w-full pl-10 pr-4 h-9 bg-white hover:border-slate-300 border border-slate-200/90 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-blue-400 transition-all shadow-2xs placeholder:text-slate-400"
                />
              </div>

              <div className="relative inline-flex items-center shrink-0">
                <Building2 size={13} className="text-slate-400 pointer-events-none absolute left-3" />
                <select
                  aria-label="Filter roles by department"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="h-9 pl-8.5 pr-8 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:border-blue-300 cursor-pointer appearance-none transition-colors"
                >
                  <option value="All Departments">All Departments ({roleDepartments.length})</option>
                  {roleDepartments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} className="text-slate-400 pointer-events-none absolute right-2.5" />
              </div>
            </div>
          </section>

          {/* Standardized 4-Column Executive KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
              <div>
                <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Future Roles</span>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums mt-1">{roleStats.total}</h3>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                <Layers size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
              <div>
                <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Published Live</span>
                <h3 className="text-2xl font-bold text-emerald-700 tracking-tight tabular-nums mt-1">{roleStats.published}</h3>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                <Globe size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
              <div>
                <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">AI Benchmarked</span>
                <h3 className="text-2xl font-bold text-blue-700 tracking-tight tabular-nums mt-1">{roleStats.benchmarked}</h3>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                <ShieldCheck size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
              <div>
                <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Mapped Skills</span>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums mt-1">{roleStats.totalSkills}</h3>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
                <Cpu size={18} />
              </div>
            </div>
          </div>

          {/* Clean 3-Column Future Role Cards Grid */}
          {filteredRoles.length === 0 ? (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center shadow-2xs">
              <p className="text-sm font-semibold text-slate-700">
                {rolesLoading ? 'Loading architected roles…' : 'No roles match the current filter.'}
              </p>
              {!rolesLoading && (
                <button
                  type="button"
                  onClick={openCreateRole}
                  className="mt-3 h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} /> Create First Role
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
              {filteredRoles.map((role) => {
                const acceptedReqs = role.requirements.filter((r) => r.accepted);
                const acceptedTech = role.technicalSkills.filter((s) => s.accepted);
                const visibleSkills = acceptedTech.slice(0, 3);
                const extraCount = Math.max(0, acceptedTech.length - 3);

                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => openExistingRole(role)}
                    className="bg-white border border-slate-200/90 hover:border-blue-300 hover:shadow-md rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer text-left group shadow-2xs"
                  >
                    <div className="space-y-3 min-w-0">
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                            <Briefcase size={16} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 leading-snug truncate group-hover:text-blue-700 transition-colors">
                              {role.title}
                            </h3>
                            <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                              {role.id} · {role.department || 'Enterprise'} · {role.levelCode}
                            </p>
                          </div>
                        </div>

                        <span className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border shrink-0 ${statusBadgeClass(role.status)}`}>
                          {role.status}
                        </span>
                      </div>

                      {/* Concise Role Description */}
                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 min-h-[34px]">
                        {role.description || 'Role architecture blueprint with mapped competencies and readiness benchmarks.'}
                      </p>

                      {/* Technical Skill Chips */}
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {visibleSkills.map((sk) => (
                          <span
                            key={sk.id}
                            className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/80 text-[11px] font-medium text-slate-700 truncate max-w-[160px]"
                          >
                            {sk.name}
                          </span>
                        ))}
                        {extraCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50/70 border border-blue-200/60 text-[11px] font-semibold text-blue-700">
                            +{extraCount} more
                          </span>
                        )}
                        {visibleSkills.length === 0 && (
                          <span className="text-[11px] text-slate-400 italic">No skills mapped yet</span>
                        )}
                      </div>
                    </div>

                    {/* Clean Footer */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 w-full">
                      <div className="flex items-center gap-2 min-w-0">
                        {role.aiResearched && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                            <CheckCircle2 size={10} /> Benchmarked
                          </span>
                        )}
                        <span className="text-[11px] font-medium text-slate-400 truncate">
                          {acceptedReqs.length} req · {acceptedTech.length} skills
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform shrink-0">
                        Open Studio <ChevronRight size={13} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ================= VIEW 2: ROLE WORKSPACE (6-STEP FLOW) ================= */
        <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
          {/* Workspace Top Bar */}
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/40">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveRoleId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
              >
                <ArrowLeft size={13} />
                <span>Future roles</span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">{editingId}</span>
                  <h2 className="text-sm font-bold text-slate-900 truncate">
                    {roleTitle || 'New Future Role'}
                  </h2>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusBadgeClass(status)}`}>
                    {status}
                  </span>
                  {aiResearched && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/80">
                      AI-researched
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Standard 3-Stage Segmented Stepper */}
            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/80 self-start">
              {[
                { id: 1 as const, label: 'Define Role' },
                { id: 2 as const, label: 'Benchmark & Approve' },
                { id: 3 as const, label: 'Publish & Notify' },
              ].map((stage) => {
                const isActive = workspaceStage === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setWorkspaceStage(stage.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all inline-flex items-center gap-2 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-white/60'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                        isActive ? 'bg-blue-600 text-white' : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {stage.id}
                    </span>
                    {stage.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* STAGE 1: 1 You define */}
          {workspaceStage === 1 && (
            <div className="p-6 flex flex-col gap-5">
              {/* Dynamic Role Templates from Admin Settings */}
              {adminRoleDefinitions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Role Templates:</span>
                  {adminRoleDefinitions.slice(0, 5).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        loadTemplate(
                          tpl.title,
                          tpl.dept,
                          `Strategic role definition for ${tpl.title} in ${tpl.dept}.`,
                          tpl.req
                        )
                      }
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
                    >
                      {tpl.title}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Role Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="e.g. Senior Data Scientist"
                    className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:border-blue-500 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Target Department</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:border-blue-500 transition-colors"
                  >
                    {Array.from(
                      new Set([
                        ...settingsDepartments.map((d) => d.name),
                        ...(department ? [department] : []),
                      ])
                    ).map((deptName) => (
                      <option key={deptName} value={deptName}>
                        {deptName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">Career Level</label>
                  <select
                    value={seniority}
                    onChange={(e) => setSeniority(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:border-blue-500 transition-colors"
                  >
                    <option>L3 - Mid-Level Specialist</option>
                    <option>L4 - Senior Professional</option>
                    <option>L5 - Principal / Staff</option>
                    <option>L6 - Director / Department Head</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Role Description & Business Context <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  placeholder="Describe what this role owns, expected outcomes, and business context..."
                  className="p-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 leading-relaxed focus:border-blue-500 transition-colors"
                />
              </div>

              {marketAnalysisStatus && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-blue-900 font-medium">
                  <RefreshCw size={14} className="animate-spin text-blue-600 shrink-0" />
                  <span>{marketAnalysisStatus}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 flex-wrap gap-3">
                <span className="text-[11px] text-slate-500">
                  Step 1 of 3 · AI will research market requirements & match internal talent
                </span>
                <button
                  type="button"
                  onClick={handleGenerateRoleWithAI}
                  disabled={isGenerating}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xs inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Researching Market...</span>
                    </>
                  ) : (
                    <>
                      <Search size={14} />
                      <span>AI Research &amp; Suggest</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STAGE 2: 2 AI suggests (accept/reject) & 3 You decide */}
          {workspaceStage === 2 && (
            <div className="p-6 flex flex-col gap-5">
              {/* Summary Strip + Decision Action */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50/80 border border-slate-200/80">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Review AI Market Suggestions</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Accept or reject suggested items below, then make your HR approval decision ({acceptedCounts.req} requirements · {acceptedCounts.tech} technical · {acceptedCounts.beh} behavioural).
                  </p>
                </div>

                {status === 'Draft' ? (
                  <button
                    type="button"
                    onClick={handleApproveRole}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ShieldCheck size={14} />
                    <span>Approve Role (You Decide)</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                    <Check size={14} />
                    <span>{status} by {approverName}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* 1. Requirements */}
                <div className="border border-slate-200/90 rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ListChecks size={15} className="text-blue-600" />
                      <h4 className="text-xs font-bold text-slate-900">Requirements ({acceptedCounts.req})</h4>
                    </div>
                    <button
                      type="button"
                      onClick={addRequirement}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} /> Add
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {requirements.map((req) => (
                      <div
                        key={req.id}
                        className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 transition-colors ${
                          req.accepted ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-50 border-slate-200/60 text-slate-400 line-through'
                        }`}
                      >
                        <span className="leading-relaxed">{req.text}</span>
                        <button
                          type="button"
                          onClick={() => toggleRequirement(req.id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 cursor-pointer border ${
                            req.accepted
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          {req.accepted ? 'Accepted' : 'Rejected'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Technical Skills */}
                <div className="border border-slate-200/90 rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cpu size={15} className="text-violet-600" />
                      <h4 className="text-xs font-bold text-slate-900">Technical ({acceptedCounts.tech})</h4>
                    </div>
                    <button
                      type="button"
                      onClick={addTechnicalSkill}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} /> Add
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {technicalSkills.map((skill) => (
                      <div
                        key={skill.id}
                        className={`p-2.5 rounded-xl border flex flex-col gap-2 transition-colors ${
                          skill.accepted ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200/60 opacity-65'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-semibold ${skill.accepted ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                            {skill.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleTechnicalSkill(skill.id)}
                              title={skill.accepted ? 'Reject suggestion' : 'Accept suggestion'}
                              className={`p-1 rounded-md border cursor-pointer ${
                                skill.accepted
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {skill.accepted ? <Check size={11} /> : <X size={11} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeTechnicalSkill(skill.id)}
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={skill.level}
                            onChange={(e) => updateSkillLevel(skill.id, e.target.value)}
                            className="text-[11px] font-medium bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5 text-slate-700"
                          >
                            <option>Foundational (L2)</option>
                            <option>Proficient (L3)</option>
                            <option>Advanced (L4)</option>
                            <option>Expert (L5)</option>
                          </select>
                          <span className="text-[10px] font-semibold text-emerald-600">{skill.marketTrend}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Behavioural Competencies */}
                <div className="border border-slate-200/90 rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <HeartHandshake size={15} className="text-emerald-600" />
                      <h4 className="text-xs font-bold text-slate-900">Behavioural ({acceptedCounts.beh})</h4>
                    </div>
                    <button
                      type="button"
                      onClick={addBehavioural}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} /> Add
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {behaviouralSkills.map((beh) => (
                      <div
                        key={beh.id}
                        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors ${
                          beh.accepted ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-50 border-slate-200/60 text-slate-400 line-through'
                        }`}
                      >
                        <span className="font-medium">{beh.name}</span>
                        <button
                          type="button"
                          onClick={() => toggleBehavioural(beh.id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 cursor-pointer border ${
                            beh.accepted
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {beh.accepted ? 'Accepted' : 'Rejected'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setWorkspaceStage(1)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Define</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceStage(3)}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Proceed to Publish & Best-fit</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* STAGE 3: 4 Publish · 5 Best-fit · 6 Notify */}
          {workspaceStage === 3 && (
            <div className="p-6 flex flex-col gap-6">
              {/* 4 Publish */}
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Share2 size={15} className="text-blue-600" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">4 Publish Role</h3>
                  </div>
                  <button
                    type="button"
                    onClick={handlePublishRole}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      status === 'Published' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    <Share2 size={13} />
                    <span>{status === 'Published' ? 'Published to Selected Channels' : 'Publish Role'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                    publishChannels.marketplace ? 'bg-white border-blue-300 shadow-2xs' : 'bg-white/60 border-slate-200'
                  }`}>
                    <input
                      type="checkbox"
                      checked={publishChannels.marketplace}
                      onChange={(e) => setPublishChannels({ ...publishChannels, marketplace: e.target.checked })}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Briefcase size={13} className="text-blue-600" />
                        <span>Internal Digital Talent Marketplace</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Visible to internal employees with skill-fit scoring and 1-click apply.
                      </p>
                    </div>
                  </label>

                  <label className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                    publishChannels.linkedin ? 'bg-white border-blue-300 shadow-2xs' : 'bg-white/60 border-slate-200'
                  }`}>
                    <input
                      type="checkbox"
                      checked={publishChannels.linkedin}
                      onChange={(e) => setPublishChannels({ ...publishChannels, linkedin: e.target.checked })}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Globe size={13} className="text-sky-600" />
                        <span>LinkedIn Jobs & Public Aggregators</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Public requisition syndicated to external candidate search channels.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* 5 Best-fit & 6 Notify */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <UserCheck size={16} className="text-blue-600" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      5 Best-fit Candidates & 6 Notify via Career Coach
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleNotifyAllMatches}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Send size={12} />
                    <span>Notify All Top Matches</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {candidates.map((employee) => (
                    <div key={employee.id} className="p-4 rounded-2xl border border-slate-200/90 bg-white flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {employee.name.split(' ').map((n) => n[0]).join('')}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 truncate">{employee.name}</h4>
                            <p className="text-[11px] text-slate-500 truncate">{employee.currentRole} • {employee.department}</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0 tabular-nums">
                          {employee.fitScore}% Fit
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {employee.topSkills.map((s, i) => (
                          <span key={i} className="text-[10px] font-semibold bg-slate-50 border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md">
                            ✓ {s}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                        <span className="text-[11px] font-semibold text-slate-400">{employee.readiness}</span>
                        {employee.notified ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                            <CheckCircle2 size={12} />
                            <span>Sent to Career Coach</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleNotifyEmployee(employee)}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Send size={11} />
                            <span>Notify</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setWorkspaceStage(2)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Review & Decide</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRoleId(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers size={14} />
                  <span>Done · View Future Roles</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
