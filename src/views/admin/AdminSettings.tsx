import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSettings } from '../../context/SettingsContext';
import { Modal } from '../../components/Modal';
import api, { authAPI, type Department, type Employee, type ScenarioRecord } from '../../lib/api';
import {
  Shield, Plus, X, Server, Key, Users, Briefcase, Link2, Unplug,
  Clock, Layers, Target, Pencil, Search, RefreshCw, Activity
} from 'lucide-react';

type AdminTab = 'competencies' | 'projectTypes' | 'users' | 'roles' | 'departments' | 'scenarios' | 'api';

const TABS: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
  { id: 'competencies', label: 'Competencies', icon: <Server size={14} /> },
  { id: 'projectTypes', label: 'Project Types', icon: <Target size={14} /> },
  { id: 'users', label: 'Users', icon: <Users size={14} /> },
  { id: 'roles', label: 'Roles', icon: <Briefcase size={14} /> },
  { id: 'departments', label: 'Departments', icon: <Layers size={14} /> },
  { id: 'scenarios', label: 'Scenarios', icon: <Activity size={14} /> },
  { id: 'api', label: 'Integrations', icon: <Key size={14} /> },
];

const ROLE_BADGE: Record<string, string> = {
  admin: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  hr: 'bg-violet-50 text-violet-700 border-violet-200',
  employee: 'bg-slate-100 text-slate-700 border-slate-200',
};

const RISK_BADGE: Record<string, string> = {
  Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  High: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const AdminSettings: React.FC = () => {
  const {
    skills, addSkill, removeSkill,
    projectTypes, addProjectType, removeProjectType,
    roles, addRole, updateRole, deleteRole,
    integrations, addIntegration, toggleIntegration, deleteIntegration,
    horizons, addHorizon, deleteHorizon,
    refreshSettings,
  } = useSettings();

  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    const tab = searchParams.get('tab') as AdminTab | null;
    return tab && TABS.some((t) => t.id === tab) ? tab : 'competencies';
  });

  useEffect(() => {
    const tab = searchParams.get('tab') as AdminTab | null;
    if (tab && TABS.some((t) => t.id === tab)) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  // Live DB state for Users, Departments & Scenarios
  const [liveUsers, setLiveUsers] = useState<Employee[]>([]);
  const [liveDepts, setLiveDepts] = useState<Department[]>([]);
  const [liveScenarios, setLiveScenarios] = useState<ScenarioRecord[]>([]);
  const [orgUnits, setOrgUnits] = useState<Array<{ org_unit_id: string; org_unit_name: string }>>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [newSkill, setNewSkill] = useState('');
  const [newProjectType, setNewProjectType] = useState('');
  const [newHorizon, setNewHorizon] = useState({ label: '', start_fy: 'FY26', end_fy: 'FY30', years: 5 });
  const [newIntegration, setNewIntegration] = useState({ name: '', type: '' });
  const [newScenario, setNewScenario] = useState({
    scenario_name: '',
    scenario_type: 'Automation',
    org_unit_id: 'OU-004',
    horizon_start_fy: 'FY26',
    horizon_end_fy: 'FY28',
    automation_share: 25,
    reskilling_rate: 10,
  });

  // Role modal
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [newRole, setNewRole] = useState({ id: '', title: '', dept: '', req: [] as string[] });

  // User modal (creates real account via /api/auth/register without replacing admin token)
  const [showUserModal, setShowUserModal] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: '',
    dept: '',
    access_role: 'employee' as 'employee' | 'hr' | 'admin',
  });
  const [userFormError, setUserFormError] = useState<string | null>(null);

  // Department modal (persists to /api/departments)
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [newDept, setNewDept] = useState({
    id: '',
    name: '',
    region: 'GLOBAL',
    function: '',
    headcount: 0,
    open_positions: 0,
    performance_score: 85,
    target_score: 90,
    risk_level: 'Low',
  });

  const loadLiveMasterData = useCallback(async () => {
    setLoadingData(true);
    const [empRes, deptRes, scenRes, ouRes] = await Promise.allSettled([
      api.employee.list({ limit: 200 }),
      api.departments.list({ limit: 100 }),
      api.scenario.getScenarios(),
      api.scenario.getOrgUnits(),
      refreshSettings(),
    ]);

    if (empRes.status === 'fulfilled' && Array.isArray(empRes.value?.employees)) {
      setLiveUsers(empRes.value.employees);
    }
    if (deptRes.status === 'fulfilled' && Array.isArray(deptRes.value)) {
      setLiveDepts(deptRes.value);
    }
    if (scenRes.status === 'fulfilled' && Array.isArray(scenRes.value)) {
      setLiveScenarios(scenRes.value);
    }
    if (ouRes.status === 'fulfilled' && Array.isArray(ouRes.value)) {
      setOrgUnits(ouRes.value);
      if (ouRes.value.length > 0 && !ouRes.value.some((u) => u.org_unit_id === newScenario.org_unit_id)) {
        setNewScenario((prev) => ({ ...prev, org_unit_id: ouRes.value[0].org_unit_id }));
      }
    }
    setLoadingData(false);
  }, [refreshSettings]);

  useEffect(() => {
    loadLiveMasterData();
  }, [loadLiveMasterData]);

  const combinedSkills = skills;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return liveUsers;
    return liveUsers.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q) ||
        (u.access_role || '').toLowerCase().includes(q)
    );
  }, [liveUsers, userSearch]);

  const notify = (msg: string) => {
    setStatusNote(msg);
    setTimeout(() => setStatusNote(null), 3500);
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    try {
      await addSkill(trimmed);
      setNewSkill('');
      notify(`Added skill "${trimmed}".`);
    } catch {
      notify('Unable to add skill.');
    }
  };

  const handleRemoveSkill = async (skill: string) => {
    try {
      await removeSkill(skill);
      notify(`Removed skill "${skill}".`);
    } catch {
      notify('Unable to remove skill.');
    }
  };

  const handleAddProjectType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectType.trim()) return;
    try {
      await addProjectType(newProjectType.trim());
      setNewProjectType('');
      notify('Project type saved.');
    } catch {
      notify('Unable to add project type.');
    }
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRole.title.trim() || !newRole.dept.trim()) return;
    try {
      if (newRole.id) {
        const existing = roles.find((r) => r.id === newRole.id);
        await updateRole({
          id: newRole.id,
          title: newRole.title.trim(),
          dept: newRole.dept.trim(),
          req: newRole.req,
          icon: existing?.icon || Briefcase,
          color: existing?.color || '#3b82f6',
        });
        notify('Role updated.');
      } else {
        await addRole({
          title: newRole.title.trim(),
          dept: newRole.dept.trim(),
          req: newRole.req,
          icon: Briefcase,
          color: '#3b82f6',
        });
        notify('Role created.');
      }
      setShowRoleModal(false);
      setNewRole({ id: '', title: '', dept: '', req: [] });
    } catch {
      notify('Unable to save role.');
    }
  };

  const handleAddHorizon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHorizon.label.trim()) return;
    try {
      await addHorizon(newHorizon);
      setNewHorizon({ label: '', start_fy: 'FY26', end_fy: 'FY30', years: 5 });
      notify('Planning horizon saved.');
    } catch {
      notify('Unable to save horizon.');
    }
  };

  const handleCreateScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScenario.scenario_name.trim()) return;
    try {
      const created = await api.scenario.createScenario({
        scenario_name: newScenario.scenario_name.trim(),
        scenario_type: newScenario.scenario_type,
        org_unit_id: newScenario.org_unit_id,
        horizon_start_fy: newScenario.horizon_start_fy,
        horizon_end_fy: newScenario.horizon_end_fy,
        automation_share: newScenario.automation_share / 100,
        reskilling_rate: newScenario.reskilling_rate / 100,
      });
      setLiveScenarios((prev) => [...prev, created]);
      setNewScenario((prev) => ({ ...prev, scenario_name: '' }));
      notify(`Created scenario "${created.scenario_name}".`);
    } catch {
      notify('Unable to create scenario.');
    }
  };

  const handleDeleteScenario = async (scen: ScenarioRecord) => {
    try {
      await api.scenario.deleteScenario(scen.scenario_id);
      setLiveScenarios((prev) => prev.filter((s) => s.scenario_id !== scen.scenario_id));
      notify(`Removed ${scen.scenario_id}.`);
    } catch {
      notify('Unable to delete scenario.');
    }
  };

  const handleAddIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIntegration.name.trim() || !newIntegration.type.trim()) return;
    try {
      await addIntegration({
        name: newIntegration.name.trim(),
        type: newIntegration.type.trim(),
        status: 'connected',
      });
      setNewIntegration({ name: '', type: '' });
      notify('Integration added.');
    } catch {
      notify('Unable to add integration.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError(null);
    if (newUser.password.length < 8) {
      setUserFormError('Password must be at least 8 characters.');
      return;
    }
    try {
      await authAPI.register({
        full_name: newUser.name.trim(),
        email: newUser.email.trim(),
        password: newUser.password,
        role: newUser.role.trim() || undefined,
        department: newUser.dept.trim() || undefined,
        access_role: newUser.access_role,
      });
      setShowUserModal(false);
      setNewUser({ name: '', email: '', password: '', role: '', dept: '', access_role: 'employee' });
      await loadLiveMasterData();
      notify('User account created.');
    } catch (err) {
      setUserFormError(err instanceof Error ? err.message : 'Failed to create user.');
    }
  };

  const handleChangeAccessRole = async (emp: Employee, nextRole: string) => {
    try {
      const updated = await api.employee.update(emp.id, { access_role: nextRole });
      setLiveUsers((prev) => prev.map((u) => (u.id === emp.id ? { ...u, ...updated } : u)));
      notify(`Updated ${emp.full_name} to ${nextRole.toUpperCase()}.`);
    } catch {
      notify('Unable to update user role.');
    }
  };

  const handleToggleUserStatus = async (emp: Employee) => {
    const nextStatus = emp.employment_status === 'Active' ? 'Suspended' : 'Active';
    try {
      const updated = await api.employee.update(emp.id, { employment_status: nextStatus });
      setLiveUsers((prev) => prev.map((u) => (u.id === emp.id ? { ...u, ...updated } : u)));
      notify(`${emp.full_name} marked ${nextStatus}.`);
    } catch {
      notify('Unable to update user status.');
    }
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDept.name.trim()) return;
    try {
      if (newDept.id) {
        await api.departments.update(newDept.id, {
          name: newDept.name.trim(),
          region: newDept.region.trim() || 'GLOBAL',
          function: newDept.function.trim() || newDept.name.trim(),
          headcount: Number(newDept.headcount) || 0,
          open_positions: Number(newDept.open_positions) || 0,
          performance_score: Number(newDept.performance_score) || 0,
          target_score: Number(newDept.target_score) || 0,
          risk_level: newDept.risk_level,
        });
        notify('Department updated.');
      } else {
        await api.departments.create({
          name: newDept.name.trim(),
          region: newDept.region.trim() || 'GLOBAL',
          function: newDept.function.trim() || newDept.name.trim(),
          headcount: Number(newDept.headcount) || 0,
          open_positions: Number(newDept.open_positions) || 0,
          allocated_budget: 0,
          actual_spend: 0,
          performance_score: Number(newDept.performance_score) || 0,
          target_score: Number(newDept.target_score) || 0,
          enps: 0,
          attrition_rate: 0,
          risk_level: newDept.risk_level,
        });
        notify('Department created.');
      }
      setShowDeptModal(false);
      await loadLiveMasterData();
    } catch {
      notify('Unable to save department.');
    }
  };

  const handleDeleteDepartment = async (dept: Department) => {
    try {
      await api.departments.delete(dept.id);
      setLiveDepts((prev) => prev.filter((d) => d.id !== dept.id));
      notify(`Deleted ${dept.name}.`);
    } catch {
      notify('Unable to delete department.');
    }
  };

  return (
    <div className="flex flex-col gap-5 text-left w-full pb-12">
      {/* Top Toolbar: Tabs + System Admin Status */}
      <section className="bg-white border border-slate-200/90 rounded-2xl px-3.5 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 w-full">
        <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label="Admin settings sections">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {statusNote && (
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-lg">
              {statusNote}
            </span>
          )}
          <button
            type="button"
            onClick={loadLiveMasterData}
            disabled={loadingData}
            className="h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-50/70 hover:bg-slate-100 border border-slate-200/90 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loadingData ? 'animate-spin' : ''} />
            <span>Sync</span>
          </button>
          <span className="h-9 px-3 rounded-xl text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 inline-flex items-center gap-1.5">
            <Shield size={13} />
            System Admin
          </span>
        </div>
      </section>

      {/* Main Settings Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col gap-5 w-full">
        {/* COMPETENCIES TAB */}
        {activeTab === 'competencies' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Core Competencies Dictionary</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Master list of technical and soft skills used across Team Assembly and Strategy Architect.
                </p>
              </div>
              <span className="text-[11px] font-bold text-slate-600 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-lg">
                {combinedSkills.length} Skills
              </span>
            </div>

            <form onSubmit={handleAddSkill} className="flex flex-wrap sm:flex-nowrap gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Plus size={14} className="text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  placeholder="Add a new skill (e.g. GraphQL, React Native)..."
                  className="w-full h-9 pl-8.5 pr-3 rounded-xl border border-slate-200/90 bg-slate-50/60 focus:bg-white focus:border-blue-300 outline-none text-xs font-medium text-slate-800 placeholder:text-slate-400 transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={!newSkill.trim()}
                className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                Add Skill
              </button>
            </form>

            <div className="flex flex-wrap gap-2 p-4 rounded-xl bg-slate-50/70 border border-slate-200/70">
              {combinedSkills.map((skill) => (
                <div
                  key={skill}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200/90 text-xs font-semibold text-slate-700 shadow-2xs"
                >
                  <span>{skill}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill)}
                    title={`Remove ${skill}`}
                    className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {combinedSkills.length === 0 && (
                <p className="text-xs text-slate-400 py-6 w-full text-center">No skills configured yet.</p>
              )}
            </div>
          </div>
        )}

        {/* PROJECT TYPES TAB */}
        {activeTab === 'projectTypes' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Project Types</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Categories used when assembling project squads in Team Assembly Studio.
                </p>
              </div>
              <span className="text-[11px] font-bold text-slate-600 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-lg">
                {projectTypes.length} Types
              </span>
            </div>

            <form onSubmit={handleAddProjectType} className="flex flex-wrap sm:flex-nowrap gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Plus size={14} className="text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={newProjectType}
                  onChange={(e) => setNewProjectType(e.target.value)}
                  placeholder="Add a project type (e.g. R&D Exploration)..."
                  className="w-full h-9 pl-8.5 pr-3 rounded-xl border border-slate-200/90 bg-slate-50/60 focus:bg-white focus:border-blue-300 outline-none text-xs font-medium text-slate-800 placeholder:text-slate-400 transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={!newProjectType.trim()}
                className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                Add Type
              </button>
            </form>

            <div className="flex flex-col gap-2">
              {projectTypes.map((type) => (
                <div
                  key={type}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200/80"
                >
                  <div className="flex items-center gap-2.5">
                    <Target size={14} className="text-blue-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800">{type}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeProjectType(type)}
                    title={`Remove ${type}`}
                    className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* USER MANAGEMENT TAB (Live from /api/employees) */}
        {activeTab === 'users' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">User Management</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Manage active employee accounts, access roles, and status directly from the database.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search size={13} className="text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search users..."
                    className="h-9 pl-8 pr-3 rounded-xl border border-slate-200/90 bg-slate-50/70 focus:bg-white focus:border-blue-300 outline-none text-xs font-medium text-slate-800 w-48"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => { setUserFormError(null); setShowUserModal(true); }}
                  className="h-9 px-3.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={14} /> Create User
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {filteredUsers.map((emp) => {
                const access = (emp.access_role || 'employee').toLowerCase();
                const isActive = emp.employment_status === 'Active';
                return (
                  <div
                    key={emp.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {emp.initials || emp.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 truncate">{emp.full_name}</span>
                          <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${ROLE_BADGE[access] || ROLE_BADGE.employee}`}>
                            {access}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {emp.email}{emp.role ? ` · ${emp.role}` : ''}{emp.department ? ` · ${emp.department}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Access role for ${emp.full_name}`}
                        value={access}
                        onChange={(e) => handleChangeAccessRole(emp, e.target.value)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200/90 bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        <option value="employee">Employee</option>
                        <option value="hr">HR</option>
                        <option value="admin">Admin</option>
                      </select>

                      <span className={`text-[10px] font-bold px-2 py-1 rounded-md border ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {emp.employment_status || 'Active'}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleToggleUserStatus(emp)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200/90 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
                      >
                        {isActive ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredUsers.length === 0 && (
                <p className="text-xs text-slate-400 py-8 text-center">
                  {loadingData ? 'Loading users…' : 'No matching user accounts found.'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* ROLE DEFINITIONS TAB */}
        {activeTab === 'roles' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Role Definitions</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Standardize job titles and default competency requirements.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setNewRole({ id: '', title: '', dept: '', req: [] }); setShowRoleModal(true); }}
                className="h-9 px-3.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} /> Create Role
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {roles.map((role) => {
                const Icon = role.icon || Briefcase;
                return (
                  <div key={role.id} className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/40 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
                          style={{ backgroundColor: `${role.color}15`, color: role.color, borderColor: `${role.color}30` }}
                        >
                          <Icon size={16} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-xs font-bold text-slate-900 truncate">{role.title}</h3>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mt-0.5">
                            {role.dept}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setNewRole({ id: role.id, title: role.title, dept: role.dept, req: role.req });
                            setShowRoleModal(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title="Edit Role"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRole(role.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete Role"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/70">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                        Required Competencies
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {role.req.map((reqSkill) => (
                          <span
                            key={reqSkill}
                            className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-white border border-slate-200/90 text-slate-700"
                          >
                            {reqSkill}
                          </span>
                        ))}
                        {role.req.length === 0 && (
                          <span className="text-[11px] text-slate-400">No specific requirements</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* DEPARTMENTS TAB (Live from /api/departments) */}
        {activeTab === 'departments' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Organizational Departments</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Operating units synced with the Dashboard and Workforce Intelligence ({liveDepts.length} units).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewDept({
                    id: '',
                    name: '',
                    region: 'GLOBAL',
                    function: '',
                    headcount: 0,
                    open_positions: 0,
                    performance_score: 85,
                    target_score: 90,
                    risk_level: 'Low',
                  });
                  setShowDeptModal(true);
                }}
                className="h-9 px-3.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} /> Add Department
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {liveDepts.map((dept) => (
                <div key={dept.id} className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/40 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                        <Layers size={16} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-slate-900 truncate">{dept.name}</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {dept.function} · {dept.region}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${RISK_BADGE[dept.risk_level] || RISK_BADGE.Low}`}>
                        {dept.risk_level}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setNewDept({
                            id: dept.id,
                            name: dept.name,
                            region: dept.region,
                            function: dept.function,
                            headcount: dept.headcount,
                            open_positions: dept.open_positions,
                            performance_score: dept.performance_score,
                            target_score: dept.target_score,
                            risk_level: dept.risk_level,
                          });
                          setShowDeptModal(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                        title="Edit Department"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDepartment(dept)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete Department"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/70">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Staff</span>
                      <span className="text-xs font-bold text-slate-800 tabular-nums">{dept.headcount}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Open Roles</span>
                      <span className="text-xs font-bold text-slate-800 tabular-nums">{dept.open_positions}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">KPI Score</span>
                      <span className="text-xs font-bold text-slate-800 tabular-nums">{dept.performance_score}%</span>
                    </div>
                  </div>
                </div>
              ))}
              {liveDepts.length === 0 && (
                <p className="text-xs text-slate-400 py-8 col-span-2 text-center">
                  {loadingData ? 'Loading departments…' : 'No departments found in the database.'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* SCENARIOS & PLANNING HORIZONS TAB */}
        {activeTab === 'scenarios' && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Workforce Scenarios</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Create or remove scenarios shown inside Scenario Simulator ({liveScenarios.length} active).
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateScenario} className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
                <input
                  type="text"
                  required
                  value={newScenario.scenario_name}
                  onChange={(e) => setNewScenario({ ...newScenario, scenario_name: e.target.value })}
                  placeholder="Scenario name (e.g. Cloud Ops Shift FY27)"
                  className="md:col-span-2 h-9 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 focus:bg-white focus:border-blue-300 outline-none text-xs font-medium text-slate-800"
                />
                <select
                  value={newScenario.scenario_type}
                  onChange={(e) => setNewScenario({ ...newScenario, scenario_type: e.target.value })}
                  className="h-9 px-2.5 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-semibold text-slate-700"
                >
                  <option value="Automation">Automation</option>
                  <option value="Expansion">Expansion</option>
                  <option value="Restructure">Restructure</option>
                  <option value="Contraction">Contraction</option>
                  <option value="Outsourcing">Outsourcing</option>
                </select>
                <select
                  value={newScenario.org_unit_id}
                  onChange={(e) => setNewScenario({ ...newScenario, org_unit_id: e.target.value })}
                  className="h-9 px-2.5 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-semibold text-slate-700"
                >
                  {orgUnits.map((ou) => (
                    <option key={ou.org_unit_id} value={ou.org_unit_id}>
                      {ou.org_unit_name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={newScenario.automation_share}
                  onChange={(e) => setNewScenario({ ...newScenario, automation_share: Number(e.target.value) })}
                  title="Automation share %"
                  className="h-9 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-medium text-slate-800"
                  placeholder="Auto %"
                />
                <button
                  type="submit"
                  disabled={!newScenario.scenario_name.trim()}
                  className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Add Scenario
                </button>
              </form>

              <div className="flex flex-col gap-2">
                {liveScenarios.map((scen) => (
                  <div
                    key={scen.scenario_id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200/80"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold text-slate-400">{scen.scenario_id}</span>
                        <span className="text-xs font-bold text-slate-900">{scen.scenario_name}</span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                          {scen.scenario_type}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700">
                          {scen.promotion_status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {scen.org_unit_name || scen.org_unit_id} · {scen.horizon_start_fy} – {scen.horizon_end_fy}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteScenario(scen)}
                      title={`Remove ${scen.scenario_name}`}
                      className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {liveScenarios.length === 0 && (
                  <p className="text-xs text-slate-400 py-6 text-center">No scenarios found.</p>
                )}
              </div>
            </div>

            {/* Planning Horizons sub-section */}
            <div className="flex flex-col gap-3 pt-4 border-t border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Planning Horizons</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Configurable multi-year horizons selectable in Scenario Simulator &amp; Workforce Planning.
                </p>
              </div>
              <form onSubmit={handleAddHorizon} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  required
                  value={newHorizon.label}
                  onChange={(e) => setNewHorizon({ ...newHorizon, label: e.target.value })}
                  placeholder="Label (e.g. FY27 – FY31 (5 Years))"
                  className="sm:col-span-2 h-9 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-medium text-slate-800"
                />
                <input
                  type="text"
                  value={newHorizon.start_fy}
                  onChange={(e) => setNewHorizon({ ...newHorizon, start_fy: e.target.value })}
                  placeholder="FY26"
                  className="h-9 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-medium text-slate-800"
                />
                <input
                  type="text"
                  value={newHorizon.end_fy}
                  onChange={(e) => setNewHorizon({ ...newHorizon, end_fy: e.target.value })}
                  placeholder="FY30"
                  className="h-9 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-medium text-slate-800"
                />
                <button
                  type="submit"
                  disabled={!newHorizon.label.trim()}
                  className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  Add Horizon
                </button>
              </form>
              <div className="flex flex-wrap gap-2">
                {horizons.map((h) => (
                  <div
                    key={h.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/90 text-xs font-semibold text-slate-700"
                  >
                    <Clock size={12} className="text-blue-600" />
                    <span>{h.label}</span>
                    <button
                      type="button"
                      onClick={() => deleteHorizon(h.id)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      title={`Remove ${h.label}`}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* API INTEGRATIONS TAB */}
        {activeTab === 'api' && (
          <div className="flex flex-col gap-4">
            <div className="pb-3.5 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">API &amp; Data Integrations</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Connect HRIS, communication, and performance management providers.
              </p>
            </div>

            <form onSubmit={handleAddIntegration} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={newIntegration.name}
                onChange={(e) => setNewIntegration({ ...newIntegration, name: e.target.value })}
                placeholder="Provider name (e.g. Jira)"
                className="h-9 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-medium text-slate-800"
              />
              <input
                type="text"
                required
                value={newIntegration.type}
                onChange={(e) => setNewIntegration({ ...newIntegration, type: e.target.value })}
                placeholder="Data feed type (e.g. Project Delivery)"
                className="h-9 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs font-medium text-slate-800"
              />
              <button
                type="submit"
                disabled={!newIntegration.name.trim() || !newIntegration.type.trim()}
                className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                Add Integration
              </button>
            </form>

            <div className="flex flex-col gap-2.5">
              {integrations.map((item) => {
                const Icon = item.icon;
                const connected = item.status === 'connected';
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200/90 bg-white"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
                        style={{ backgroundColor: `${item.color}15`, color: item.color, borderColor: `${item.color}30` }}
                      >
                        <Icon size={16} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-slate-900">{item.name}</h3>
                        <p className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>{item.type}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Clock size={11} /> Last sync: {item.sync}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md border inline-flex items-center gap-1 ${
                        connected
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        {connected ? <Link2 size={11} /> : <Unplug size={11} />}
                        {connected ? 'Connected' : 'Disconnected'}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleIntegration(item.id)}
                        className="h-8 px-3 rounded-lg border border-slate-200/90 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer transition-colors"
                      >
                        {connected ? 'Disconnect' : 'Connect'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteIntegration(item.id)}
                        title={`Remove ${item.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Role Modal */}
      <Modal
        isOpen={showRoleModal}
        onClose={() => setShowRoleModal(false)}
        title={newRole.id ? 'Edit Role Definition' : 'Create Role Definition'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddRole} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Role Title
            <input
              type="text"
              required
              value={newRole.title}
              onChange={(e) => setNewRole({ ...newRole, title: e.target.value })}
              placeholder="e.g. Lead Designer"
              className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Department
            <input
              type="text"
              required
              value={newRole.dept}
              onChange={(e) => setNewRole({ ...newRole, dept: e.target.value })}
              placeholder="e.g. Design"
              className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-700">Required Competencies</span>
            <div className="flex flex-wrap gap-1.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 max-h-36 overflow-y-auto">
              {combinedSkills.map((skill) => {
                const selected = newRole.req.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() =>
                      setNewRole({
                        ...newRole,
                        req: selected ? newRole.req.filter((s) => s !== skill) : [...newRole.req, skill],
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                      selected
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowRoleModal(false)}
              className="h-9 px-4 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
            >
              Save Role
            </button>
          </div>
        </form>
      </Modal>

      {/* Create User Modal */}
      <Modal
        isOpen={showUserModal}
        onClose={() => setShowUserModal(false)}
        title="Create User Account"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateUser} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Full Name
            <input
              type="text"
              required
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              placeholder="e.g. Alex Johnson"
              className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Email Address
            <input
              type="email"
              required
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              placeholder="user@company.com"
              className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Temporary Password
            <input
              type="password"
              required
              minLength={8}
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              placeholder="At least 8 characters"
              className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              Account Type
              <select
                value={newUser.access_role}
                onChange={(e) => setNewUser({ ...newUser, access_role: e.target.value as 'employee' | 'hr' | 'admin' })}
                className="h-9 px-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 bg-white outline-none focus:border-blue-300"
              >
                <option value="employee">Employee</option>
                <option value="hr">HR</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              Job Role
              <input
                type="text"
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                placeholder="e.g. Engineer"
                className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Department
            <input
              type="text"
              value={newUser.dept}
              onChange={(e) => setNewUser({ ...newUser, dept: e.target.value })}
              placeholder="e.g. Engineering"
              className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
            />
          </label>
          {userFormError && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              {userFormError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowUserModal(false)}
              className="h-9 px-4 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </form>
      </Modal>

      {/* Department Modal */}
      <Modal
        isOpen={showDeptModal}
        onClose={() => setShowDeptModal(false)}
        title={newDept.id ? 'Edit Department' : 'Add Department'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveDepartment} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Department Name
            <input
              type="text"
              required
              value={newDept.name}
              onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
              placeholder="e.g. Product Engineering"
              className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              Function
              <input
                type="text"
                value={newDept.function}
                onChange={(e) => setNewDept({ ...newDept, function: e.target.value })}
                placeholder="e.g. Engineering"
                className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              Region
              <input
                type="text"
                value={newDept.region}
                onChange={(e) => setNewDept({ ...newDept, region: e.target.value })}
                placeholder="GLOBAL"
                className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              Headcount
              <input
                type="number"
                min={0}
                value={newDept.headcount}
                onChange={(e) => setNewDept({ ...newDept, headcount: Number(e.target.value) })}
                className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              KPI Score %
              <input
                type="number"
                min={0}
                max={100}
                value={newDept.performance_score}
                onChange={(e) => setNewDept({ ...newDept, performance_score: Number(e.target.value) })}
                className="h-9 px-3 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 outline-none focus:border-blue-300"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              Risk Level
              <select
                value={newDept.risk_level}
                onChange={(e) => setNewDept({ ...newDept, risk_level: e.target.value })}
                className="h-9 px-2 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-900 bg-white outline-none focus:border-blue-300"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowDeptModal(false)}
              className="h-9 px-4 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
            >
              {newDept.id ? 'Save Changes' : 'Add Department'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
