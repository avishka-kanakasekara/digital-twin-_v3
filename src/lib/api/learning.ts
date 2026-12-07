import { fetchAPI, buildQueryString } from './client';

// ==================== LEARNING ====================

export interface LearningPath {
  id: string;
  employee_id?: string;
  title: string;
  description: string;
  progress: number;
  total_courses: number;
  completed_courses: number;
  estimated_hours: number;
  due_date?: string;
  tags: string[];
  color: string;
  is_ai_recommended: boolean;
  platform: string;
  instructor: string;
  created_at?: string;
  course_ids?: string[];
  ai_rationale?: string;
}

export interface Course {
  id: string;
  title: string;
  provider: string;
  hours: number;
  level: string;
  rating: number;
  enrolled_count: number;
  tags: string[];
  emoji: string;
  color: string;
  description: string;
  status?: string;
  progress?: number;
  relevance?: number;
}

export interface LearnerProfile {
  name: string;
  hours_this_month: number;
  hours_this_year: number;
  courses_completed: number;
  courses_in_progress: number;
  current_streak: number;
  longest_streak?: number;
  learning_score: number;
  target_role?: string | null;
}

export interface LearningFeedItem {
  id: string;
  type: string;
  title: string;
  source: string;
  read_time: string;
  relevance: number;
  tags: string[];
  emoji?: string;
  color?: string;
  published?: string;
}

export interface SkillGapRecommended {
  id?: string | null;
  title: string;
}

export interface SkillGap {
  skill: string;
  current_level: number;
  target_level: number;
  gap: number;
  priority: string;
  category?: string;
  color?: string;
  rationale?: string;
  recommended_courses?: SkillGapRecommended[];
  recommended_paths?: SkillGapRecommended[];
}

export interface SkillGapsResponse {
  target_role?: string | null;
  gaps: SkillGap[];
}

export interface LearningChatMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system' | string;
  content: string;
  created_at?: string;
}

export interface Certification {
  id: string;
  employee_id: string;
  name: string;
  issuer: string;
  status: string;
  score?: number;
  progress: number;
  credential_id?: string;
  completed_date?: string;
  expiry_date?: string;
  exam_date?: string;
  emoji: string;
  color: string;
  created_at: string;
}

export const learningAPI = {
  getProfile: (employeeId: string) =>
    fetchAPI<LearnerProfile>(`/api/learning/${employeeId}/profile`),

  getPaths: (employeeId: string) =>
    fetchAPI<LearningPath[]>(`/api/learning/${employeeId}/paths`),

  updatePathProgress: (employeeId: string, pathId: string, progress: number) =>
    fetchAPI<{ status: string; progress: number }>(`/api/learning/${employeeId}/paths/${pathId}/progress`, {
      method: 'POST',
      body: JSON.stringify({ progress }),
    }),

  getSkillGaps: (employeeId: string) =>
    fetchAPI<SkillGapsResponse>(`/api/learning/${employeeId}/skill-gaps`),

  getCertifications: (employeeId: string) =>
    fetchAPI<Certification[]>(`/api/learning/${employeeId}/certifications`),

  addCertification: (employeeId: string, data: Omit<Certification, 'id' | 'employee_id' | 'created_at'>) =>
    fetchAPI<Certification>(`/api/learning/${employeeId}/certifications`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getFeed: (employeeId: string) =>
    fetchAPI<LearningFeedItem[]>(`/api/learning/${employeeId}/feed`),

  refreshFeed: (employeeId: string) =>
    fetchAPI<LearningFeedItem[]>(`/api/learning/${employeeId}/feed/refresh`, {
      method: 'POST',
      timeoutMs: 60000,
    }),

  getCourses: (params?: { search?: string; level?: string; employee_id?: string; ai_recommended?: boolean }) =>
    fetchAPI<Course[]>(`/api/learning/courses${buildQueryString(params)}`),

  enrollCourse: (employeeId: string, courseId: string) =>
    fetchAPI<{ status: string; course_id: string }>(`/api/learning/${employeeId}/courses/${courseId}/enroll`, {
      method: 'POST',
    }),

  updateCourseProgress: (employeeId: string, courseId: string, progress: number) =>
    fetchAPI<{ status: string; progress: number; completed: boolean }>(`/api/learning/${employeeId}/courses/${courseId}`, {
      method: 'PATCH',
      body: JSON.stringify({ progress }),
    }),

  getSchedule: (employeeId: string) =>
    fetchAPI<any>(`/api/learning/${employeeId}/schedule`),

  getHours: (employeeId: string) =>
    fetchAPI<any>(`/api/learning/${employeeId}/hours`),

  generatePaths: (employeeId: string, goal?: string) =>
    fetchAPI<LearningPath[]>(`/api/learning/${employeeId}/paths/generate`, {
      method: 'POST',
      body: JSON.stringify(goal ? { goal } : {}),
      timeoutMs: 90000,
    }),

  sendChatMessage: (employeeId: string, message: string) =>
    fetchAPI<LearningChatMessage>(`/api/learning/${employeeId}/ai/chat`, {
      method: 'POST',
      body: JSON.stringify({ message }),
      timeoutMs: 60000,
    }),

  getChatHistory: (employeeId: string) =>
    fetchAPI<LearningChatMessage[]>(`/api/learning/${employeeId}/ai/chat/history`),
};

export interface LearningSkillGap {
  skill: string;
  current_level: number;
  required_level: number;
  display_current?: number;
  display_required?: number;
  display_scale?: number;
  gap_levels: number;
  gap_score: number;
  priority_score: number;
  priority_label: string;
  source_gap_reference: string;
  source_type: string;
  strategic: boolean;
  mandatory: boolean;
  learning_plan_id?: string | null;
  matching_courses: number;
  matched_course_ids?: string[];
  why: string;
}

export interface LearningCourseSkill {
  skill_name: string;
  level_delivered: number;
}

export interface LearningCourse {
  id: string;
  course_title: string;
  provider?: string;
  modality: string;
  duration_hours: number;
  cost_lkr: number;
  difficulty_level: string;
  is_mandatory: boolean;
  strategic_priority_flag: boolean;
  has_assessment: boolean;
  catalogue_status: string;
  skills: LearningCourseSkill[];
}

export interface LearningPlanItem {
  id: string;
  course_id: string;
  course_title?: string;
  sequence_order: number;
  skill_gap_score: number;
  expected_proficiency_gain: number;
  status: string;
  duration_hours?: number;
  difficulty_level?: string;
  has_assessment?: boolean;
}

export interface LearningPlan {
  id: string;
  employee_id: string;
  title: string;
  source_gap_reference: string;
  target_skill_ids: string[];
  plan_status: string;
  target_completion_date: string;
  total_estimated_hours: number;
  priority_score: number;
  progress_pct: number;
  estimated_weeks: number;
  abandonment_reason?: string | null;
  items: LearningPlanItem[];
}

export interface LearningAssessment {
  id: string;
  learning_plan_item_id?: string;
  skill_name: string;
  proficiency_before: number;
  proficiency_after?: number | null;
  assessment_score_pct: number;
  passed: boolean;
  sfa_sync_status: string;
  proficiency_verified_flag: boolean;
  assessment_date?: string;
}

export interface LearningClosure {
  skill_name: string;
  before_level: number;
  after_level: number;
  required_level: number;
  closure_status: string;
  source_gap_reference: string;
}

const learningTimeout = { timeoutMs: 90000 };

export interface LearningNextStep {
  answer: string;
  source_gap_reference?: string;
  hours?: number;
  weeks?: number;
  gap?: LearningSkillGap;
  sequence?: Array<{
    course_id: string;
    course_title: string;
    duration_hours: number;
    difficulty_level: string;
    has_assessment: boolean;
    modality?: string;
    provider?: string;
  }>;
}

export interface ComplianceMetric {
  assigned: number;
  verified_completed: number;
  ratio: number | null;
  state: string;
}

export interface TeamGapRow {
  employee_id: string;
  employee: string;
  skill: string;
  current_level: number;
  required_level: number;
  gap_levels: number;
  strategic: boolean;
  learning_plan_status: string;
}

export interface OrgDepartment {
  department: string;
  plans: number;
  active: number;
  abandoned: number;
  hours: number;
}

export interface OrgOverview {
  mandatory_compliance: ComplianceMetric;
  strategic_coverage: ComplianceMetric;
  verified_skill_gains: number;
  unverified_passes: number;
  abandoned_plans: number;
  learning_hours: number;
  catalogue_cost_lkr: number;
  unused_active_courses: string[];
  plans_by_department?: OrgDepartment[];
  assessment_outcomes?: {
    passed: number;
    failed: number;
    pending_sync: number;
    synced: number;
    failed_sync: number;
  };
}

export const learningRecommendationAPI = {
  gaps: (employeeId: string) =>
    fetchAPI<{ gaps: LearningSkillGap[] }>(`/api/learning/recommendation/${employeeId}/skill-gaps`, learningTimeout),
  plans: (employeeId: string) =>
    fetchAPI<{ plans: LearningPlan[] }>(`/api/learning/recommendation/${employeeId}/plans`, learningTimeout),
  createPlan: (employeeId: string, sourceGapReference: string, courseIds?: string[]) =>
    fetchAPI<LearningPlan>(`/api/learning/recommendation/${employeeId}/plans`, {
      method: 'POST',
      body: JSON.stringify({ source_gap_reference: sourceGapReference, course_ids: courseIds ?? [] }),
      ...learningTimeout,
    }),
  abandonPlan: (planId: string, reason: string) =>
    fetchAPI<LearningPlan>(`/api/learning/recommendation/plans/${planId}/abandon`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
      ...learningTimeout,
    }),
  enroll: (itemId: string) =>
    fetchAPI<LearningPlan>(`/api/learning/recommendation/items/${itemId}/enroll`, { method: 'POST', ...learningTimeout }),
  setItemStatus: (itemId: string, status: string) =>
    fetchAPI<LearningPlan>(`/api/learning/recommendation/items/${itemId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
      ...learningTimeout,
    }),
  courses: (params: Record<string, string> = {}) => {
    const query = new URLSearchParams(params).toString();
    return fetchAPI<{ courses: LearningCourse[] }>(`/api/learning/recommendation/courses${query ? `?${query}` : ''}`, learningTimeout);
  },
  skillNames: () =>
    fetchAPI<{ skills: string[] }>('/api/learning/recommendation/skill-names', learningTimeout),
  createCourse: (body: {
    course_title: string;
    provider: string;
    modality: string;
    duration_hours: number;
    cost_lkr: number;
    difficulty_level: string;
    is_mandatory: boolean;
    mandatory_for_role_ids: string[];
    strategic_priority_flag: boolean;
    has_assessment: boolean;
    skill_maps: Array<{ skill_name: string; level_delivered: number }>;
  }) =>
    fetchAPI<LearningCourse>('/api/learning/recommendation/courses', {
      method: 'POST',
      body: JSON.stringify(body),
      ...learningTimeout,
    }),
  addCourseToPlan: (planId: string, courseId: string) =>
    fetchAPI<LearningPlan>(`/api/learning/recommendation/plans/${planId}/items`, {
      method: 'POST',
      body: JSON.stringify({ course_id: courseId }),
      ...learningTimeout,
    }),
  assessments: (employeeId: string) =>
    fetchAPI<{ assessments: LearningAssessment[] }>(`/api/learning/recommendation/${employeeId}/assessments`, learningTimeout),
  submitAssessment: (itemId: string, answers: number[]) =>
    fetchAPI<LearningAssessment>(`/api/learning/recommendation/assessments`, {
      method: 'POST',
      body: JSON.stringify({ learning_plan_item_id: itemId, answers }),
      ...learningTimeout,
    }),
  questions: (courseId: string) =>
    fetchAPI<{ questions: Array<{ id: string; prompt: string; options: string[] }> }>(
      `/api/learning/recommendation/courses/${courseId}/questions`,
      learningTimeout,
    ),
  syncAssessment: (assessmentId: string, forceFail = false) =>
    fetchAPI<LearningAssessment>(`/api/learning/recommendation/assessments/${assessmentId}/sync`, {
      method: 'POST',
      body: JSON.stringify({ force_fail: forceFail }),
      ...learningTimeout,
    }),
  retrySync: (assessmentId: string) =>
    fetchAPI<LearningAssessment>(`/api/learning/recommendation/assessments/${assessmentId}/retry-sync`, { method: 'POST', ...learningTimeout }),
  closures: (employeeId: string) =>
    fetchAPI<{ closures: LearningClosure[] }>(`/api/learning/recommendation/gap-closure?employee_id=${employeeId}`, learningTimeout),
  next: (employeeId: string) =>
    fetchAPI<LearningNextStep>(`/api/learning/recommendation/${employeeId}/next`, learningTimeout),
  mandatory: (employeeId?: string) =>
    fetchAPI<ComplianceMetric>(
      `/api/learning/recommendation/compliance/mandatory${employeeId ? `?employee_id=${employeeId}` : ''}`,
      learningTimeout,
    ),
  strategic: (employeeId?: string) =>
    fetchAPI<ComplianceMetric>(
      `/api/learning/recommendation/compliance/strategic${employeeId ? `?employee_id=${employeeId}` : ''}`,
      learningTimeout,
    ),
  manager: (managerId: string) =>
    fetchAPI<{
      team_size: number;
      strategic_gaps: TeamGapRow[];
      strategic_gaps_without_plan: TeamGapRow[];
      active_plans: Array<{ id: string; employee: string; title: string; plan_status: string; priority_score: number; total_estimated_hours: number }>;
      unverified_completions: Array<{ employee: string; skill: string; score: number; sfa_sync_status: string }>;
      mandatory_compliance: ComplianceMetric;
      strategic_coverage: ComplianceMetric;
      scope?: string;
    }>(`/api/learning/recommendation/manager/${managerId}/overview`, learningTimeout),
  employer: () => fetchAPI<OrgOverview>(`/api/learning/recommendation/employer/overview`, learningTimeout),
};

