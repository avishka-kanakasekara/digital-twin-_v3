import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  adminSettingsAPI,
  departmentsAPI,
  employeeAPI,
  type PlanningHorizonItem,
} from '../lib/api';
import { Briefcase, Layers, Server, RefreshCw, AlertTriangle, type LucideIcon } from 'lucide-react';

export interface RoleDef {
  id: string;
  title: string;
  dept: string;
  req: string[];
  icon: LucideIcon;
  color: string;
}

export interface ApiIntegration {
  id: string;
  name: string;
  type: string;
  status: 'connected' | 'disconnected';
  sync: string;
  icon: LucideIcon;
  color: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  dept: string;
  status: 'Active' | 'Suspended';
}

export interface Department {
  id: string;
  name: string;
  head: string;
  memberCount: number;
  code?: string;
  performanceScore?: number;
}

export type PlanningHorizon = PlanningHorizonItem;

interface SettingsContextType {
  loading: boolean;
  skills: string[];
  addSkill: (skill: string) => Promise<void>;
  removeSkill: (skill: string) => Promise<void>;

  projectTypes: string[];
  addProjectType: (type: string) => Promise<void>;
  removeProjectType: (type: string) => Promise<void>;

  roles: RoleDef[];
  addRole: (role: Omit<RoleDef, 'id'>) => Promise<void>;
  updateRole: (role: RoleDef) => Promise<void>;
  deleteRole: (id: string) => Promise<void>;

  integrations: ApiIntegration[];
  addIntegration: (integration: { name: string; type: string; status?: 'connected' | 'disconnected' }) => Promise<void>;
  toggleIntegration: (id: string) => Promise<void>;
  deleteIntegration: (id: string) => Promise<void>;

  horizons: PlanningHorizon[];
  addHorizon: (horizon: { label: string; start_fy: string; end_fy: string; years: number }) => Promise<void>;
  deleteHorizon: (id: string) => Promise<void>;

  users: User[];
  addUser: (user: Omit<User, 'id'>) => void;
  toggleUserStatus: (id: string) => void;

  departments: Department[];
  addDepartment: (dept: Omit<Department, 'id'>) => Promise<Department | undefined>;
  updateDepartment: (dept: Department) => Promise<void>;
  deleteDepartment: (id: string) => Promise<void>;
  refreshSettings: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

function pickRoleIcon(dept: string): LucideIcon {
  const lower = dept.toLowerCase();
  if (lower.includes('data') || lower.includes('ai')) return Server;
  if (lower.includes('product') || lower.includes('cloud')) return Layers;
  return Briefcase;
}

function pickIntegrationIcon(status: string): LucideIcon {
  return status === 'connected' ? RefreshCw : AlertTriangle;
}

export const SettingsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [skills, setSkills] = useState<string[]>([]);
  const [projectTypes, setProjectTypes] = useState<string[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [integrations, setIntegrations] = useState<ApiIntegration[]>([]);
  const [horizons, setHorizons] = useState<PlanningHorizon[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const refreshSettings = useCallback(async () => {
    setLoading(true);
    const [settingsRes, deptRes, empRes] = await Promise.allSettled([
      adminSettingsAPI.get(),
      departmentsAPI.list({ limit: 100 }),
      employeeAPI.list({ limit: 200 }),
    ]);

    if (settingsRes.status === 'fulfilled' && settingsRes.value) {
      const cfg = settingsRes.value;
      setSkills(Array.isArray(cfg.skills) ? cfg.skills : []);
      setProjectTypes(Array.isArray(cfg.project_types) ? cfg.project_types : []);
      setRoles(
        (cfg.roles || []).map((r) => ({
          id: r.id,
          title: r.title,
          dept: r.dept,
          req: Array.isArray(r.req) ? r.req : [],
          icon: pickRoleIcon(r.dept || ''),
          color: r.color || '#3b82f6',
        }))
      );
      setIntegrations(
        (cfg.integrations || []).map((i) => ({
          id: i.id,
          name: i.name,
          type: i.type,
          status: i.status === 'connected' ? 'connected' : 'disconnected',
          sync: i.sync || 'Never',
          icon: pickIntegrationIcon(i.status),
          color: i.color || '#3b82f6',
        }))
      );
      setHorizons(Array.isArray(cfg.planning_horizons) ? cfg.planning_horizons : []);
    }

    if (deptRes.status === 'fulfilled' && Array.isArray(deptRes.value)) {
      setDepartments(
        deptRes.value.map((rd, idx) => ({
          id: rd.id,
          code: `OU-${String(idx + 1).padStart(3, '0')}`,
          name: rd.name,
          head: rd.function ? `${rd.function} Lead` : 'Department Head',
          memberCount: rd.headcount ?? 0,
          performanceScore: rd.performance_score ?? 0,
        }))
      );
    }

    if (empRes.status === 'fulfilled' && Array.isArray(empRes.value?.employees)) {
      setUsers(
        empRes.value.employees.map((e) => ({
          id: e.id,
          name: e.full_name,
          email: e.email,
          role: e.role || 'Specialist',
          dept: e.department || 'General',
          status: e.employment_status === 'Suspended' ? 'Suspended' : 'Active',
        }))
      );
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const addSkill = async (skill: string) => {
    const trimmed = skill.trim();
    if (!trimmed) return;
    const res = await adminSettingsAPI.addSkill(trimmed);
    if (Array.isArray(res?.skills)) {
      setSkills(res.skills);
    }
  };

  const removeSkill = async (skill: string) => {
    const res = await adminSettingsAPI.deleteSkill(skill);
    if (Array.isArray(res?.skills)) {
      setSkills(res.skills);
    } else {
      setSkills((prev) => prev.filter((s) => s.toLowerCase() !== skill.toLowerCase()));
    }
  };

  const addProjectType = async (type: string) => {
    const trimmed = type.trim();
    if (!trimmed) return;
    const res = await adminSettingsAPI.addProjectType(trimmed);
    if (Array.isArray(res?.project_types)) {
      setProjectTypes(res.project_types);
    }
  };

  const removeProjectType = async (type: string) => {
    const res = await adminSettingsAPI.deleteProjectType(type);
    if (Array.isArray(res?.project_types)) {
      setProjectTypes(res.project_types);
    } else {
      setProjectTypes((prev) => prev.filter((t) => t !== type));
    }
  };

  const addRole = async (role: Omit<RoleDef, 'id'>) => {
    const saved = await adminSettingsAPI.createRole({
      title: role.title,
      dept: role.dept,
      req: role.req,
      color: role.color,
    });
    setRoles((prev) => [
      ...prev,
      {
        id: saved.id,
        title: saved.title,
        dept: saved.dept,
        req: saved.req || [],
        icon: pickRoleIcon(saved.dept),
        color: saved.color || '#3b82f6',
      },
    ]);
  };

  const updateRole = async (updatedRole: RoleDef) => {
    const saved = await adminSettingsAPI.updateRole(updatedRole.id, {
      title: updatedRole.title,
      dept: updatedRole.dept,
      req: updatedRole.req,
      color: updatedRole.color,
    });
    setRoles((prev) =>
      prev.map((r) =>
        r.id === updatedRole.id
          ? {
              ...r,
              title: saved.title,
              dept: saved.dept,
              req: saved.req || [],
              color: saved.color || r.color,
            }
          : r
      )
    );
  };

  const deleteRole = async (id: string) => {
    await adminSettingsAPI.deleteRole(id);
    setRoles((prev) => prev.filter((r) => r.id !== id));
  };

  const addIntegration = async (integration: {
    name: string;
    type: string;
    status?: 'connected' | 'disconnected';
  }) => {
    const saved = await adminSettingsAPI.addIntegration(integration);
    setIntegrations((prev) => [
      ...prev,
      {
        id: saved.id,
        name: saved.name,
        type: saved.type,
        status: saved.status,
        sync: saved.sync,
        icon: pickIntegrationIcon(saved.status),
        color: saved.color || '#3b82f6',
      },
    ]);
  };

  const toggleIntegration = async (id: string) => {
    const saved = await adminSettingsAPI.toggleIntegration(id);
    setIntegrations((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: saved.status,
              sync: saved.sync,
              icon: pickIntegrationIcon(saved.status),
            }
          : item
      )
    );
  };

  const deleteIntegration = async (id: string) => {
    await adminSettingsAPI.deleteIntegration(id);
    setIntegrations((prev) => prev.filter((item) => item.id !== id));
  };

  const addHorizon = async (horizon: {
    label: string;
    start_fy: string;
    end_fy: string;
    years: number;
  }) => {
    const saved = await adminSettingsAPI.addHorizon(horizon);
    setHorizons((prev) =>
      prev.some((h) => h.id === saved.id) ? prev : [...prev, saved]
    );
  };

  const deleteHorizon = async (id: string) => {
    await adminSettingsAPI.deleteHorizon(id);
    setHorizons((prev) => prev.filter((h) => h.id !== id));
  };

  const addUser = (user: Omit<User, 'id'>) => {
    setUsers((prev) => [...prev, { ...user, id: Date.now().toString() }]);
  };

  const toggleUserStatus = (id: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === 'Active' ? 'Suspended' : 'Active' } : u
      )
    );
  };

  const addDepartment = async (dept: Omit<Department, 'id'>): Promise<Department | undefined> => {
    const trimmedName = dept.name.trim();
    if (!trimmedName) return undefined;

    const existing = departments.find((d) => d.name.toLowerCase() === trimmedName.toLowerCase());
    if (existing) return existing;

    const saved = await departmentsAPI.create({
      name: trimmedName,
      region: 'GLOBAL',
      function: trimmedName,
      headcount: Number.isFinite(dept.memberCount) ? dept.memberCount : 0,
      open_positions: 0,
      allocated_budget: 0,
      actual_spend: 0,
      performance_score: dept.performanceScore ?? 85,
      target_score: 90,
      enps: 50,
      attrition_rate: 5.0,
      risk_level: 'Low',
    });

    const createdItem: Department = {
      id: saved.id,
      name: saved.name,
      head: dept.head.trim() || `${saved.function || saved.name} Lead`,
      memberCount: saved.headcount ?? 0,
      code: dept.code?.trim() || `OU-${String(departments.length + 1).padStart(3, '0')}`,
      performanceScore: saved.performance_score ?? 85,
    };

    setDepartments((prev) => [...prev, createdItem]);
    return createdItem;
  };

  const updateDepartment = async (updatedDept: Department) => {
    const saved = await departmentsAPI.update(updatedDept.id, {
      name: updatedDept.name,
      headcount: updatedDept.memberCount,
      performance_score: updatedDept.performanceScore,
    });
    setDepartments((prev) =>
      prev.map((d) =>
        d.id === updatedDept.id
          ? {
              ...updatedDept,
              name: saved.name,
              memberCount: saved.headcount,
              performanceScore: saved.performance_score,
            }
          : d
      )
    );
  };

  const deleteDepartment = async (id: string) => {
    await departmentsAPI.delete(id);
    setDepartments((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <SettingsContext.Provider
      value={{
        loading,
        skills,
        addSkill,
        removeSkill,
        projectTypes,
        addProjectType,
        removeProjectType,
        roles,
        addRole,
        updateRole,
        deleteRole,
        integrations,
        addIntegration,
        toggleIntegration,
        deleteIntegration,
        horizons,
        addHorizon,
        deleteHorizon,
        users,
        addUser,
        toggleUserStatus,
        departments,
        addDepartment,
        updateDepartment,
        deleteDepartment,
        refreshSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
