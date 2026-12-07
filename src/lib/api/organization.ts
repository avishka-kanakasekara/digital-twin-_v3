import { fetchAPI, buildQueryString } from './client';

// ==================== ORGANIZATION ====================

export interface OrganizationMetric {
  id: string;
  month: string;
  date: string;
  total_headcount: number;
  voluntary_attrition_rate: number;
  involuntary_attrition_rate: number;
  new_hires: number;
  open_positions: number;
  enps: number;
  training_hours_per_employee: number;
  absenteeism_rate: number;
  revenue: number;
  operating_cost: number;
  ebitda: number;
  net_profit: number;
  marketing_spend: number;
  rd_spend: number;
  overall_productivity_score: number;
  csat: number;
  nps: number;
  market_share_percentage: number;
  project_completion_rate: number;
  carbon_footprint_tons: number;
  energy_consumption_kwh: number;
  compliance_score: number;
  security_incidents: number;
  anomaly_flag: string;
  created_at: string;
}

export interface OrganizationScenario {
  id: string;
  scenario_name: string;
  target_metric: string;
  confidence_level: number;
  predicted_impact_percentage: number;
  predicted_roi: number;
  time_to_impact_months: number;
  ai_recommendation: string;
  created_at: string;
}

export interface InnovationIdea {
  id: string;
  title: string;
  author_initials: string;
  author_bg: string;
  description: string;
  full_description: string;
  roi: string;
  timeline: string;
  budget: string;
  risks: string;
  team_required: string;
  impact_score: number;
  feasibility: string;
  status: string;
  patent_pending: boolean;
  created_at: string;
}

export interface InnovationCommunity {
  id: string;
  name: string;
  members: number;
  joined: boolean;
  icon: string;
  bg_class: string;
}

export interface RiskProfile {
  id: string;
  employee_id: string;
  risk_level: string; // 'High', 'Medium', 'Low'
  risk_score: number;
  primary_factor: string;
  burnout_probability: number;
  compensation_satisfaction: number;
  career_stagnation_score: number;
  last_1_on_1: string;
  ai_retention_suggestion: string;
}

export interface TalentMatch {
  id: string;
  role_title: string;
  department: string;
  required_skills: string[];
  matched_employees: {
    employee_id: string;
    match_score: number;
    skill_gap: string[];
  }[];
  urgency: string; // 'High', 'Normal'
}

export const organizationAPI = {
  getHistory: (params?: { limit?: number }) =>
    fetchAPI<OrganizationMetric[]>(`/api/organization/history${buildQueryString(params)}`),

  getScenarios: (params?: { limit?: number }) =>
    fetchAPI<OrganizationScenario[]>(`/api/organization/scenarios${buildQueryString(params)}`),

  getAnomalies: () =>
    fetchAPI<any[]>('/api/organization/anomalies'),

  // Innovation Hub Endpoints
  getIdeas: () => fetchAPI<InnovationIdea[]>('/api/organization/innovation/ideas'),
  scoreIdea: (data: { title: string, description: string }) => fetchAPI<{ impact: string, impact_score: number, feasibility: string, similar: number }>('/api/organization/innovation/score', { method: 'POST', body: JSON.stringify(data) }),
  submitIdea: (data: Partial<InnovationIdea>) => fetchAPI<InnovationIdea>('/api/organization/innovation/ideas', { method: 'POST', body: JSON.stringify(data) }),
  approveIdea: (id: string) => fetchAPI<InnovationIdea>(`/api/organization/innovation/ideas/${id}`, { method: 'PUT', body: JSON.stringify({ status: 'Approved' }) }),
  getCommunities: () => fetchAPI<InnovationCommunity[]>('/api/organization/innovation/communities'),

  // Risk & Talent Endpoints
  getSkillShortages: () => fetchAPI<any[]>('/api/organization/talent/skill-shortages'),
  getRiskProfiles: () => fetchAPI<RiskProfile[]>('/api/organization/talent/risks'),
  getInterventionEffectiveness: () => fetchAPI<any[]>('/api/organization/interventions/effectiveness'),
  runSimulation: (data: any) => fetchAPI<any>('/api/organization/simulation/run', { method: 'POST', body: JSON.stringify(data) }),
  getGigs: () => fetchAPI<any[]>('/api/organization/talent/gigs'),
  getMentors: () => fetchAPI<any[]>('/api/organization/talent/mentors'),
  getTeamBuilderOptions: () => fetchAPI<any[]>('/api/organization/talent/team-builder'),

  getStrategyOverview: (department?: string) =>
    fetchAPI<any>(`/api/organization/strategy/overview${buildQueryString({ department })}`),

  getStrategyRoleSpecs: (department?: string) =>
    fetchAPI<any[]>(`/api/organization/strategy/role-specs${buildQueryString({ department })}`),

  translateStrategy: (department?: string) =>
    fetchAPI<any>('/api/organization/strategy/translate', {
      method: 'POST',
      body: JSON.stringify({ department }),
    }),

  searchKnowledgeGraph: (q: string) =>
    fetchAPI<{ results: any[]; total: number }>(`/api/organization/strategy/knowledge-search${buildQueryString({ q })}`),

  getApplications: (params?: { opportunity_type?: string; employee_id?: string }) =>
    fetchAPI<any[]>(`/api/organization/talent/applications?${new URLSearchParams(
      Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))
    ).toString()}`),

  submitApplication: (data: { opportunity_id: string; opportunity_type: string; opportunity_title: string; applicant_employee_id?: string }) =>
    fetchAPI<any>('/api/organization/talent/applications', {
      method: 'POST',
      body: JSON.stringify({ status: 'Under Review', ...data }),
    }),

  updateApplicationStatus: (id: string, status: string) =>
    fetchAPI<any>(`/api/organization/talent/applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

export interface TbSkillRequirement {
  name: string;
  priority: 'mandatory' | 'important' | 'optional';
}

export interface TbMetric {
  mandatory_coverage: number | null;
  mandatory_met: boolean;
  weighted_coverage: number | null;
  proficiency_coverage: number | null;
  role_coverage: number | null;
  capacity_fit: number | null;
  department_count: number;
  departments: string[];
  data_completeness: number;
  requested_headcount: number;
  actual_headcount: number;
  recommendation_score: number | null;
  score_meaning: string;
}

export interface TbMember {
  employee_id: string;
  full_name: string | null;
  role: string | null;
  department: string | null;
  requirement_score: number;
  capacity_status: string;
  explanation: string;
  warnings: string[];
  matched: { requirement: string; skill: string; match: string; proficiency: number | null; verified: boolean; priority: string }[];
}

export interface TbOption {
  id: string;
  name: string;
  strategy: string;
  option_status: string;
  feasibility: string;
  rationale: string;
  score_basis: string;
  metrics: TbMetric | null;
  warnings: string[];
  uncovered: { skill: string; priority: string }[];
  roles: { role: string; employee_id: string | null; employee_name?: string | null; how: string | null }[];
  members: TbMember[];
  assignments: { id: string; employee_id: string; project_name: string; allocation_pct: number; status: string }[];
  actual_headcount: number | null;
  requested_headcount: number | null;
  prediction?: TbPrediction | null;
  skill_model?: TbSkillModel | null;
  source?: 'generated' | 'existing';
  team_id?: string;
  registration_status?: string;
}

export interface TbSkillModel {
  status: string;
  score: number | null;
  label: string;
  meaning: string;
  warning: string | null;
  skills_used: string[];
  model_version: string | null;
  training_data_type: string | null;
  production_validated: boolean;
}

export interface TbPrediction {
  id: string;
  status: string;
  probability: number | null;
  display_label: string;
  model_version: string | null;
  model_type: string | null;
  training_data_type: string | null;
  warning: string | null;
  strengths: string[];
  risks: string[];
  missing: string[];
  stale: boolean;
  production_validated: boolean;
}

export interface TbTeamMember {
  employee_id: string;
  full_name: string | null;
  role: string | null;
  department: string | null;
  member_role: string;
  membership_status: string;
  source: string;
}

export interface TbInvitation {
  id: string;
  team_id: string;
  employee_id: string;
  full_name: string | null;
  role: string | null;
  department: string | null;
  status: string;
  team_name?: string;
}

export interface TbTeam {
  id: string;
  name: string;
  description: string | null;
  objective: string | null;
  team_type: string | null;
  project_type: string | null;
  origin: string;
  creator_id: string;
  project_name: string | null;
  headcount: number;
  allocation_pct: number;
  registration_status: string;
  operational_status: string;
  decision_note: string | null;
  decided_by: string | null;
  can_decide: boolean;
  context: string | null;
  skills: TbSkillRequirement[];
  members: TbTeamMember[];
  invitations: TbInvitation[];
  prediction: TbPrediction | null;
  evaluation?: {
    feasibility: string;
    metrics: TbMetric;
    warnings: string[];
    uncovered: { skill: string; priority: string }[];
  };
}

export interface TbWorkspace {
  teams: TbTeam[];
  incoming: TbInvitation[];
  outgoing?: TbInvitation[];
  review: TbTeam[];
  team_types: string[];
  registration_policy: string;
  can_review: boolean;
  model: { available: boolean; warning?: string; training_data_type?: string; production_validated: boolean; version?: string };
  join_requests?: TbJoinRequest[];
  join_reviews?: TbJoinRequest[];
}

export interface TbJoinRequest {
  id: string;
  team_id: string;
  team_name: string | null;
  option_id: string | null;
  employee_id: string;
  full_name: string | null;
  status: string;
  note: string | null;
  can_decide: boolean;
}

export interface TbRun {
  run_id: string;
  request_id: string;
  status: string;
  algorithm_version: string;
  created_at: string;
  eligible_count: number;
  requested_headcount: number;
  warnings: string[];
  context_skills: string[];
  request: {
    project_name: string;
    project_type: string | null;
    objective: string | null;
    start_date: string | null;
    end_date: string | null;
    headcount: number;
    allocation_pct: number;
    context: string | null;
    allow_smaller: boolean;
    skills: TbSkillRequirement[];
    roles: string[];
  };
  options: TbOption[];
  existing_teams?: TbOption[];
}

export interface TbCatalogue {
  skills: { name: string; employees: number }[];
  aliases: { canonical_name: string; alias: string }[];
  projects: { id: string; name: string }[];
  employees: { id: string; full_name: string; role: string | null; department: string | null }[];
  workforce: { active: number; with_capacity: number; without_capacity: number };
}

export const teamBuilderAPI = {
  catalogue: () => fetchAPI<TbCatalogue>('/api/organization/talent/team-builder/catalogue', { timeoutMs: 60000 }),
  runs: () => fetchAPI<{ runs: { run_id: string; project_name: string | null; created_at: string; status: string }[] }>('/api/organization/talent/team-builder/runs?limit=5'),
  run: (runId: string) => fetchAPI<TbRun>(`/api/organization/talent/team-builder/runs/${runId}`),
  optimize: (body: Record<string, unknown>) =>
    fetchAPI<TbRun>('/api/organization/talent/team-builder/optimize', { method: 'POST', body: JSON.stringify(body), timeoutMs: 60000 }),
  assemble: (optionId: string, acceptSmaller: boolean) =>
    fetchAPI<TbOption>(`/api/organization/talent/team-builder/options/${optionId}/assemble`, {
      method: 'POST',
      body: JSON.stringify({ accept_smaller: acceptSmaller }),
    }),
  reject: (optionId: string, note: string) =>
    fetchAPI<TbOption>(`/api/organization/talent/team-builder/options/${optionId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),
  saveCapacity: (body: { employee_id: string; allocatable_pct: number; start_date?: string; end_date?: string; notes?: string }) =>
    fetchAPI<{ id: string }>('/api/organization/talent/team-builder/capacity', { method: 'POST', body: JSON.stringify(body) }),
  workspace: () => fetchAPI<TbWorkspace>('/api/organization/talent/teams/workspace'),
  createTeam: (body: Record<string, unknown>) => fetchAPI<TbTeam>('/api/organization/talent/teams', { method: 'POST', body: JSON.stringify(body) }),
  invite: (teamId: string, employeeIds: string[]) =>
    fetchAPI<TbTeam>(`/api/organization/talent/teams/${teamId}/invitations`, { method: 'POST', body: JSON.stringify({ employee_ids: employeeIds }) }),
  accept: (invitationId: string) => fetchAPI<TbTeam>(`/api/organization/talent/invitations/${invitationId}/accept`, { method: 'POST', body: '{}' }),
  decline: (invitationId: string) => fetchAPI<TbTeam>(`/api/organization/talent/invitations/${invitationId}/decline`, { method: 'POST', body: '{}' }),
  submitTeam: (teamId: string) => fetchAPI<TbTeam>(`/api/organization/talent/teams/${teamId}/submit`, { method: 'POST', body: '{}' }),
  evaluateTeam: (teamId: string) => fetchAPI<TbTeam>(`/api/organization/talent/teams/${teamId}/evaluate`, { method: 'POST', timeoutMs: 60000 }),
  approveTeam: (teamId: string, note: string) =>
    fetchAPI<TbTeam>(`/api/organization/talent/teams/${teamId}/approve`, { method: 'POST', body: JSON.stringify({ note }) }),
  rejectTeam: (teamId: string, note: string) =>
    fetchAPI<TbTeam>(`/api/organization/talent/teams/${teamId}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
  assignTeam: (teamId: string) => fetchAPI<TbTeam>(`/api/organization/talent/teams/${teamId}/assign`, { method: 'POST', body: '{}' }),
  askToJoin: (optionId: string) =>
    fetchAPI<TbJoinRequest>(`/api/organization/talent/team-builder/options/${optionId}/join`, { method: 'POST', body: JSON.stringify({ note: '' }) }),
  askToJoinTeam: (teamId: string) =>
    fetchAPI<TbJoinRequest>(`/api/organization/talent/teams/${teamId}/join`, { method: 'POST', body: JSON.stringify({ note: '' }) }),
  joinRequests: () => fetchAPI<{ mine: TbJoinRequest[]; review: TbJoinRequest[] }>('/api/organization/talent/team-builder/join-requests'),
  acceptJoin: (requestId: string) => fetchAPI<TbJoinRequest>(`/api/organization/talent/join-requests/${requestId}/accept`, { method: 'POST' }),
  declineJoin: (requestId: string) => fetchAPI<TbJoinRequest>(`/api/organization/talent/join-requests/${requestId}/decline`, { method: 'POST' }),
  cancelJoin: (requestId: string) => fetchAPI<TbJoinRequest>(`/api/organization/talent/join-requests/${requestId}/cancel`, { method: 'POST' }),
};

// ==================== DEPARTMENTS ====================

export interface Department {
  id: string;
  name: string;
  region: string;
  function: string;
  headcount: number;
  open_positions: number;
  allocated_budget: number;
  actual_spend: number;
  performance_score: number;
  target_score: number;
  enps: number;
  attrition_rate: number;
  risk_level: string;
}

export const departmentsAPI = {
  list: (params?: { region?: string; function?: string; risk_level?: string; limit?: number }) =>
    fetchAPI<Department[]>(`/api/departments?${new URLSearchParams(
      Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))
    ).toString()}`),

  get: (id: string) => fetchAPI<Department>(`/api/departments/${id}`),

  getSummary: () => fetchAPI<any>('/api/departments/summary'),
};




// ==================== WORKFORCE INTELLIGENCE (MODULE 2) ====================

export const workforceAPI = {
  getCapabilityGaps: () =>
    fetchAPI<any>(`/api/workforce/capability-gaps`),

  getCriticalRolesAtRisk: () =>
    fetchAPI<any>(`/api/workforce/critical-roles-at-risk`),

  getThresholds: () =>
    fetchAPI<any>(`/api/workforce/thresholds`),

  updateThresholds: (data: any) =>
    fetchAPI<any>(`/api/workforce/thresholds`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  recordCertification: (data: any) =>
    fetchAPI<any>(`/api/workforce/certifications/record`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getCertificationExpiry: (employeeId?: string) =>
    fetchAPI<any[]>(`/api/workforce/certifications/expiry${buildQueryString({ employee_id: employeeId })}`),

  getEmployees: () =>
    fetchAPI<any[]>(`/api/workforce/employees`),

  createEmployee: (data: any) =>
    fetchAPI<any>(`/api/workforce/employees`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getSkills: (employeeId?: string) =>
    fetchAPI<any[]>(`/api/workforce/skills${buildQueryString({ employee_id: employeeId })}`),

  createSkill: (data: any) =>
    fetchAPI<any>(`/api/workforce/skills`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

