import { fetchAPI, buildQueryString, CAREER_AI_TIMEOUT_MS } from './client';

// ==================== CAREER ====================

export interface CareerGoal {
  id: string;
  employee_id: string;
  target_role: string;
  timeline?: string;
  focus_area?: string;
  target_industry?: string;
  readiness_score: number;
  visible_to_manager: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  roadmap_steps: CareerRoadmapStep[];
}

export interface CareerRoadmapStep {
  id: string;
  career_goal_id: string;
  step_order: number;
  title: string;
  status: string;
  description?: string;
  step_type: string;
  related_skill_gap_id?: string | null;
  skill?: string | null;
  requires_evidence: boolean;
  evidence_type?: string | null;
  estimated_hours: number;
  xp_reward: number;
  due_window?: string | null;
  evidence_submitted: boolean;
  completed_at?: string | null;
}

export interface ReadinessComponent {
  id: string;
  goal_id: string;
  name: string;
  score: number;
  weight: number;
  explanation: string;
}

export interface CareerSkillGap {
  id: string;
  goal_id: string;
  skill: string;
  current_level: number;
  target_level: number;
  gap: number;
  recommended_path: string;
  estimated_hours: number;
  status: string;
  path_type: string;
  priority: string;
  category?: string | null;
  evidence_count: number;
}

export interface CareerInternalRole {
  role_id: string;
  title: string;
  department?: string | null;
  is_open: boolean;
  overall_fit_pct: number;
  missing_requirements: string[];
  matched_skills: string[];
  eligibility_summary: string;
}

export interface CareerMentorMatch {
  id: string;
  employee_id: string;
  mentor_employee_id: string;
  mentor_name: string;
  mentor_role?: string | null;
  mentor_department?: string | null;
  shared_target_role?: string | null;
  shared_skill?: string | null;
  match_reason: string;
  intro_requested: boolean;
}

export interface CareerMarketTrend {
  skill: string;
  category: string;
  trend: string;
  implication: string;
}

export interface CareerNextAction {
  title: string;
  description: string;
  action_type: string;
  target_id?: string | null;
  estimated_hours: number;
  xp_reward: number;
}

export interface CareerStallFlag {
  id: string;
  employee_id: string;
  goal_id: string;
  last_progress_at: string;
  flagged_at: string;
  resolved: boolean;
  message: string;
}

export interface CareerEvidenceSubmission {
  id: string;
  employee_id: string;
  skill_gap_id?: string | null;
  roadmap_step_id?: string | null;
  evidence_type: string;
  description?: string | null;
  file_ref?: string | null;
  status: string;
  verified_by?: string | null;
  verified_at?: string | null;
  xp_awarded: number;
  created_at?: string | null;
}

export interface CareerRoadmapOption {
  id: string;
  title: string;
  summary: string;
  readiness_pct: number;
  months: number;
  step_count: number;
  steps: CareerRoadmapStep[];
}

export interface CareerAnalysis {
  goal?: CareerGoal | null;
  readiness_score: number;
  readiness_band: string;
  readiness_explanation: string;
  readiness_components: ReadinessComponent[];
  skill_gaps: CareerSkillGap[];
  roadmap_steps: CareerRoadmapStep[];
  roadmap_options?: CareerRoadmapOption[];
  selected_roadmap_id?: string | null;
  internal_roles: CareerInternalRole[];
  mentors: CareerMentorMatch[];
  market_trends: CareerMarketTrend[];
  next_action?: CareerNextAction | null;
  stall_flag?: CareerStallFlag | null;
  summary: string;
  strengths: string[];
  blockers: string[];
  timeline_note?: string;
  manager_brief?: string;
  evidence_items?: { title: string; detail: string }[];
  steps_completed?: number;
  steps_total?: number;
  xp_total: number;
}

export const careerAPI = {
  getGoal: (employeeId: string) =>
    fetchAPI<CareerGoal>(`/api/career/${employeeId}/goal`, { timeoutMs: CAREER_AI_TIMEOUT_MS }),

  setGoal: (employeeId: string, data: {
    target_role: string;
    timeline?: string;
    focus_area?: string;
    target_industry?: string;
    visible_to_manager?: boolean;
  }) =>
    fetchAPI<CareerGoal>(`/api/career/${employeeId}/goal`, {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: CAREER_AI_TIMEOUT_MS,
    }),

  getAnalysis: (employeeId: string, refresh = false) =>
    fetchAPI<CareerAnalysis>(`/api/career/${employeeId}/analysis${refresh ? '?refresh=true' : ''}`, { timeoutMs: CAREER_AI_TIMEOUT_MS }),

  chat: (employeeId: string, message: string, history: any[] = []) =>
    fetchAPI<{ response: string; grounding_points: string[] }>(`/api/career/${employeeId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ message, history }),
      timeoutMs: CAREER_AI_TIMEOUT_MS,
    }),

  updateRoadmapStep: (stepId: string, status: string, evidenceId?: string) =>
    fetchAPI<{ id: string; status: string; analysis: CareerAnalysis }>(`/api/career/roadmap/${stepId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, evidence_id: evidenceId || null }),
      timeoutMs: CAREER_AI_TIMEOUT_MS,
    }),

  submitEvidence: (
    employeeId: string,
    data: {
      skill_gap_id?: string;
      roadmap_step_id?: string;
      evidence_type: string;
      description?: string;
      file?: File | null;
    }
  ) => {
    const form = new FormData();
    if (data.skill_gap_id) form.append('skill_gap_id', data.skill_gap_id);
    if (data.roadmap_step_id) form.append('roadmap_step_id', data.roadmap_step_id);
    form.append('evidence_type', data.evidence_type);
    if (data.description) form.append('description', data.description);
    if (data.file) form.append('file', data.file);
    return fetchAPI<CareerEvidenceSubmission>(`/api/career/${employeeId}/evidence`, {
      method: 'POST',
      body: form,
      timeoutMs: 60000,
    });
  },

  getInternalRoles: (employeeId: string) =>
    fetchAPI<CareerInternalRole[]>(`/api/career/${employeeId}/internal-roles`),

  getMentors: (employeeId: string) =>
    fetchAPI<CareerMentorMatch[]>(`/api/career/${employeeId}/mentors`),

  requestMentorIntro: (employeeId: string, mentorId: string) =>
    fetchAPI<{ status: string; mentor_match: CareerMentorMatch }>(`/api/career/${employeeId}/mentors/${mentorId}/request-intro`, {
      method: 'POST',
    }),

  updateVisibility: (employeeId: string, visible_to_manager: boolean) =>
    fetchAPI<CareerGoal>(`/api/career/${employeeId}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visible_to_manager }),
    }),

  scanStallFlags: (days = 14) =>
    fetchAPI<{ scanned_goals: number; flagged_goals: number; resolved_goals: number; flags: CareerStallFlag[] }>(`/api/career/stall-flags/scan?days=${days}`, {
      method: 'POST',
    }),
};

// ==================== CAREER COACH PLAN ====================

export type CoachPhaseKind = 'learn' | 'apply' | 'prove';
export type CoachStepStatus = 'upcoming' | 'in_progress' | 'achieved';

export interface CoachPhase {
  id: string;
  phase: CoachPhaseKind;
  title: string;
  detail: string;
  status: CoachStepStatus;
  progress_pct: number;
  hours: number;
  hours_remaining: number;
  starts?: string;
  due?: string | null;
  completed_at?: string | null;
  project?: string | null;
  evidence: { id: string; type?: string; status?: string; description?: string; created_at?: string }[];
  resources?: CoachResource[];
}

export interface CoachResource {
  name: string;
  provider?: string | null;
  type?: string;
}

export interface CoachMarket {
  source: 'market' | 'library';
  generated_at?: string | null;
  summary?: string | null;
  sources: { title: string; uri: string }[];
  queries: string[];
}

export interface CoachLearningLink {
  plan_id: string | null;
  plan_status: string | null;
  progress_pct: number;
  courses: { id: string; title: string; status: string; hours: number }[];
  suggested_courses: { id: string; title: string; hours: number; level: number }[];
  course_count: number;
  learning_target: number;
}

export interface CoachMilestone {
  skill: string;
  requirement: string;
  gap_id: string;
  category: string;
  why: string;
  market_signal?: string | null;
  practice_task?: string | null;
  recorded_as?: string | null;
  start_level: number;
  current: number;
  required: number;
  met: boolean;
  status: 'done' | 'in_progress' | 'upcoming';
  due: string | null;
  phases: CoachPhase[];
  learning: CoachLearningLink;
}

export interface CoachRequirement {
  skill: string;
  requirement: string;
  recorded_as: string | null;
  current: number;
  required: number;
  gap: number;
  category: string;
  why: string;
  market_signal?: string | null;
  related?: string[];
  proof?: string | null;
  resources?: CoachResource[];
  gap_id: string | null;
}

export interface CoachAction {
  id: string;
  kind: 'learning' | 'evidence' | 'assessment' | 'mentor' | 'checkin';
  title: string;
  detail: string;
  gap_id?: string;
  step_id?: string;
  mentor_id?: string;
  skill?: string;
  hours: number;
}

export interface CoachMentor {
  employee_id: string;
  name: string;
  role?: string;
  department?: string;
  skill: string;
  recorded_as: string;
  level: number;
  intro_requested: boolean;
}

export interface CoachOpportunity {
  role_id: string;
  title: string;
  department?: string;
  overall_fit_pct: number;
  missing_requirements: string[];
  matched_skills: string[];
  eligibility_summary: string;
  same_track: boolean;
}

export interface CoachPlan {
  employee: { id: string; name?: string; role?: string; department?: string };
  role_options: string[];
  goal: null | {
    id: string;
    target_role: string;
    family: string;
    timeline?: string;
    visible_to_manager: boolean;
    created_at?: string;
  };
  settings?: { hours_per_week: number; target_date: string; target_months: number; started_at: string };
  readiness?: { pct: number; start_pct: number; met: number; total: number };
  timeline?: {
    pace: 'on_track' | 'at_risk' | 'complete';
    total_hours: number;
    done_hours: number;
    remaining_hours: number;
    projected_finish: string;
    target_date: string;
    weeks_left: number;
    hours_per_week_needed: number | null;
    behind_hours: number;
  };
  requirements?: CoachRequirement[];
  unused_profile_skills?: number;
  market?: CoachMarket;
  milestones?: CoachMilestone[];
  this_week?: CoachAction[];
  momentum?: {
    hours_this_week: number;
    hours_last_4_weeks: number;
    planned_last_4_weeks: number;
    streak_weeks: number;
    last_activity: string | null;
    days_since_activity: number | null;
    stalled: boolean;
  };
  checkins?: { id: string; skill?: string; hours: number; note?: string; created_at: string }[];
  mentors?: CoachMentor[];
  opportunities?: CoachOpportunity[];
  manager?: { id: string; name?: string; role?: string } | null;
  manager_brief?: string;
}

export interface CoachRolePreview {
  target_role: string;
  market?: CoachMarket;
  readiness_pct: number;
  met: { skill: string; current: number; required: number }[];
  to_build: { skill: string; current: number; required: number }[];
  total_hours: number;
}

const COACH_TIMEOUT_MS = 45000;
// Market research is a grounded Gemini search; the first run for a role takes up to two minutes.
const COACH_RESEARCH_TIMEOUT_MS = 150000;

export const careerCoachAPI = {
  getPlan: (employeeId: string) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}`, { timeoutMs: COACH_RESEARCH_TIMEOUT_MS }),

  roles: (employeeId?: string, role?: string) =>
    fetchAPI<{ roles: string[]; preview?: CoachRolePreview }>(
      `/api/career-coach/roles${buildQueryString({ employee_id: employeeId, role })}`,
      { timeoutMs: COACH_RESEARCH_TIMEOUT_MS },
    ),

  setGoal: (employeeId: string, data: { target_role: string; target_months: number; hours_per_week: number; visible_to_manager: boolean }) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/goal`, {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: COACH_RESEARCH_TIMEOUT_MS,
    }),

  refreshMarket: (employeeId: string) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/market/refresh`, {
      method: 'POST',
      timeoutMs: COACH_RESEARCH_TIMEOUT_MS,
    }),

  updateSettings: (employeeId: string, data: { hours_per_week?: number; target_months?: number }) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(data),
      timeoutMs: COACH_TIMEOUT_MS,
    }),

  reopenStep: (employeeId: string, stepId: string) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/steps/${stepId}`, {
      method: 'POST',
      body: JSON.stringify({ action: 'reopen' }),
      timeoutMs: COACH_TIMEOUT_MS,
    }),

  addEvidence: (employeeId: string, stepId: string, description: string, file?: File | null) => {
    const form = new FormData();
    form.append('step_id', stepId);
    form.append('description', description);
    if (file) form.append('file', file);
    return fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/evidence`, {
      method: 'POST',
      body: form,
      timeoutMs: 60000,
    });
  },

  checkin: (employeeId: string, data: { hours: number; skill?: string; note?: string }) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/checkins`, {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: COACH_TIMEOUT_MS,
    }),

  requestIntro: (employeeId: string, mentorId: string, skill: string) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/mentors/${mentorId}/intro`, {
      method: 'POST',
      body: JSON.stringify({ skill }),
      timeoutMs: COACH_TIMEOUT_MS,
    }),

  setVisibility: (employeeId: string, visible_to_manager: boolean) =>
    fetchAPI<CoachPlan>(`/api/career-coach/${employeeId}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visible_to_manager }),
      timeoutMs: COACH_TIMEOUT_MS,
    }),

  ask: (employeeId: string, message: string, history: { role: string; content: string }[] = []) =>
    fetchAPI<{ answer: string; grounding: string[] }>(`/api/career-coach/${employeeId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ message, history }),
      timeoutMs: 60000,
    }),
};

