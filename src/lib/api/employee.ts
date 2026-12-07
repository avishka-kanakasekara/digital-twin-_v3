import { fetchAPI, buildQueryString, CAREER_AI_TIMEOUT_MS } from './client';

// ==================== EMPLOYEES ====================

export interface Employee {
  id: string;
  employee_code: string;
  full_name: string;
  initials: string;
  email: string;
  department: string;
  role: string;
  team: string;
  manager_name?: string;
  location: string;
  timezone_str?: string;
  phone?: string;
  education?: any;
  languages?: any;
  biography?: string;
  headline?: string;
  avatar_url?: string;
  years_experience?: number;
  years_in_company?: number;
  employment_type?: string;
  employment_status: string;
  availability?: string;
  access_role?: string;
  profile_completeness: number;
  ai_confidence: number;
  created_at: string;
  updated_at: string;
}

export interface Skill {
  id: string;
  employee_id: string;
  name: string;
  category: string;
  sub_category?: string;
  proficiency: number;
  target_level?: number;
  years_experience?: number;
  trend: string;
  ai_confidence?: number;
  verified: boolean;
  manager_validated?: boolean;
  evidence_id?: string;
  source: string;
  last_updated?: string;
  ai_recommendation?: string;
}

export interface TwinSummary {
  ai_confidence: number;
  profile_completeness: number;
  knowledge_freshness: string;
  twin_health: number;
  representation_quality: string;
  summary_text: string;
}

export interface TwinFocusItem {
  id: string;
  hub: string;
  href: string;
  title: string;
  detail: string;
  cta: string;
  priority: string;
  done: boolean;
  action?: string;
  meta?: string;
}

export interface TwinCommandCenter {
  employee_id: string;
  employee_name?: string;
  role?: string;
  department?: string;
  generated_at: string;
  checked_in_today: boolean;
  twin: {
    health: number;
    completeness: number;
    ai_confidence: number;
    knowledge_freshness: string;
    knowledge_sources: number;
    skills: number;
    projects_total: number;
    projects_active: number;
    missing: string[];
    quality: string;
  };
  career: {
    has_goal: boolean;
    target_role?: string | null;
    timeline?: string | null;
    readiness_score: number;
    next_action?: { title?: string; description?: string; kind?: string; xp_reward?: number; estimated_hours?: number } | null;
    top_gap?: { skill?: string; gap?: number; current_level?: number; target_level?: number; priority?: string } | null;
    open_steps: number;
  };
  learning: {
    courses_completed: number;
    courses_in_progress: number;
    active_course?: string | null;
    active_path?: { id?: string; title?: string; progress?: number } | null;
    paths: number;
  };
  gamification: {
    level: number;
    xp: number;
    next_level_xp: number;
    title: string;
    streak_days: number;
    company_rank?: number | null;
    rank_pct?: number | null;
    next_mission?: { id?: string; title?: string; xp?: number; progress?: number } | null;
    checked_in_today: boolean;
  };
  social: {
    received: number;
    given: number;
    latest_from?: string | null;
  };
  weekly_focus: TwinFocusItem[];
  activity: Array<{ amount: number; reason: string; category: string; emoji?: string; created_at?: string }>;
}

export interface PeerRecommendation {
  id: string;
  from_employee_id: string;
  to_employee_id: string;
  category: string;
  skill?: string | null;
  message: string;
  rating?: number | null;
  created_at?: string | null;
  from_employee_name?: string | null;
  from_employee_role?: string | null;
  from_employee_initials?: string | null;
  from_employee_department?: string | null;
  to_employee_name?: string | null;
  to_employee_role?: string | null;
  to_employee_initials?: string | null;
  to_employee_department?: string | null;
  xp_awarded?: number | null;
}

export interface PeerRecommendationSummary {
  received_count: number;
  given_count: number;
  average_rating?: number | null;
  top_categories: string[];
}

export const employeeAPI = {
  list: (params?: { skip?: number; limit?: number; department?: string }) =>
    fetchAPI<{ employees: Employee[]; total: number }>(
      `/api/employees${buildQueryString(params)}`
    ),

  get: (id: string) =>
    fetchAPI<Employee>(`/api/employees/${id}`),

  update: (id: string, data: Partial<Employee>) =>
    fetchAPI<Employee>(`/api/employees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getTwinSummary: (id: string) =>
    fetchAPI<TwinSummary>(`/api/employees/${id}/twin-summary`),

  getCommandCenter: (id: string) =>
    fetchAPI<TwinCommandCenter>(`/api/employees/${id}/command-center`),

  dailyCheckin: (id: string) =>
    fetchAPI<{ already: boolean; xp_awarded: number; command_center: TwinCommandCenter }>(
      `/api/employees/${id}/daily-checkin`,
      { method: 'POST' },
    ),

  getSkills: (id: string) =>
    fetchAPI<Skill[]>(`/api/employees/${id}/skills`),

  addSkill: (id: string, data: Omit<Skill, 'id' | 'employee_id' | 'last_updated'>) =>
    fetchAPI<Skill>(`/api/employees/${id}/skills`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateSkill: (employeeId: string, skillId: string, data: Partial<Skill>) =>
    fetchAPI<Skill>(`/api/employees/${employeeId}/skills/${skillId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteSkill: (employeeId: string, skillId: string) =>
    fetchAPI<void>(`/api/employees/${employeeId}/skills/${skillId}`, {
      method: 'DELETE',
    }),

  getProjects: (id: string) =>
    fetchAPI<{ current: any[]; completed: any[] }>(`/api/employees/${id}/projects`),

  createProject: (id: string, data: any) =>
    fetchAPI<any>(`/api/employees/${id}/projects`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProject: (id: string, projectId: string, data: any) =>
    fetchAPI<any>(`/api/employees/${id}/projects/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteProject: (id: string, projectId: string) =>
    fetchAPI<{ message: string }>(`/api/employees/${id}/projects/${projectId}`, {
      method: 'DELETE',
    }),

  getTasks: (id: string, projectId: string) =>
    fetchAPI<any[]>(`/api/employees/${id}/projects/${projectId}/tasks`),

  createTask: (id: string, projectId: string, data: any) =>
    fetchAPI<any>(`/api/employees/${id}/projects/${projectId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateTask: (id: string, projectId: string, taskId: string, data: any) =>
    fetchAPI<any>(`/api/employees/${id}/projects/${projectId}/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteTask: (id: string, projectId: string, taskId: string) =>
    fetchAPI<{ message: string }>(`/api/employees/${id}/projects/${projectId}/tasks/${taskId}`, {
      method: 'DELETE',
    }),

  getAIReadiness: (id: string) =>
    fetchAPI<{
      overallScore: number;
      breakdown: Array<{ category: string; score: number }>;
      recommendation: { action: string; message: string; impact: string };
      analysisSummary: string;
    }>(`/api/employees/${id}/ai-readiness`),

  sendAIChatMessage: (id: string, message: string, history: Array<{ role: string; content: string }>) =>
    fetchAPI<{ response: string; sources: string[] }>(`/api/employees/${id}/ai-chat`, {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    }),

  getPersonalAnalytics: (id: string) =>
    fetchAPI<{
      insights: Array<{ category: string; title: string; description: string; impact: string; actionable: boolean }>;
      productivity_trends: Array<{ period: string; score: number; key_achievements: string[] }>;
      skill_growth: Array<{ skill_name: string; current_level: number; target_level: number; growth_rate: number; trajectory: string; category: string; recent_projects: string[] }>;
      recommendations: string[];
      overall_score: number;
    }>(`/api/employees/${id}/personal-analytics`, { timeoutMs: CAREER_AI_TIMEOUT_MS }),

  getKnowledgeSources: (id: string) =>
    fetchAPI<any[]>(`/api/employees/${id}/knowledge-sources`),

  getRecognitions: (id: string) =>
    fetchAPI<any[]>(`/api/employees/${id}/recognitions`),

  getPeerRecommendations: (id: string) =>
    fetchAPI<PeerRecommendation[]>(`/api/employees/${id}/peer-recommendations`),

  getPeerRecommendationsSent: (id: string) =>
    fetchAPI<PeerRecommendation[]>(`/api/employees/${id}/peer-recommendations/sent`),

  getPeerRecommendationsSummary: (id: string) =>
    fetchAPI<PeerRecommendationSummary>(`/api/employees/${id}/peer-recommendations/summary`),

  createPeerRecommendation: (
    fromEmployeeId: string,
    data: {
      to_employee_id: string;
      message: string;
      category?: string;
      skill?: string;
      rating?: number;
    },
  ) =>
    fetchAPI<PeerRecommendation>(`/api/employees/${fromEmployeeId}/peer-recommendations`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deletePeerRecommendation: (fromEmployeeId: string, recommendationId: string) =>
    fetchAPI<void>(`/api/employees/${fromEmployeeId}/peer-recommendations/${recommendationId}`, {
      method: 'DELETE',
    }),

  getCertifications: (id: string) =>
    fetchAPI<any[]>(`/api/employees/${id}/certifications`),

  getAnalytics: (id: string) =>
    fetchAPI<any>(`/api/employees/${id}/analytics`),

  getSkillsGrouped: (id: string) =>
    fetchAPI<any>(`/api/employees/${id}/skills-grouped`),

  getTwinMemory: (id: string) =>
    fetchAPI<any[]>(`/api/employees/${id}/twin-memory`),

  getCollaboration: (id: string) =>
    fetchAPI<any>(`/api/employees/${id}/collaboration`),

  getProjectPrediction: (id: string) =>
    fetchAPI<any>(`/api/employees/${id}/project-prediction`),

  getAIRecommendations: (id: string) =>
    fetchAPI<any[]>(`/api/employees/${id}/ai-recommendations`),
};

