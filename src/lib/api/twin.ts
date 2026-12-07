import { fetchAPI, AI_TIMEOUT_MS } from './client';
import type { Employee, Skill, TwinFocusItem } from './employee';

export interface BlockEnvelope<T> {
  status: 'ok' | 'error';
  data: T | null;
  error: string | null;
}

export interface TwinHealthBreakdown {
  score: number;
  coverage_score: number; // 0-40
  evidence_quality_score: number; // 0-30
  freshness_score: number; // 0-30
  verified_skills_count: number;
  total_skills_count: number;
  evidence_backed_skills_count: number;
  profile_completeness: number;
  quality_label: 'Excellent' | 'Good' | 'Needs Data' | string;
  what_to_add_next: string[];
}

export interface TwinTimelineEntry {
  id: string;
  event_type: string;
  title: string;
  detail?: string | null;
  module: 'twin' | 'skills' | 'career' | 'learning' | 'gamification' | 'projects' | 'knowledge' | 'peers' | string;
  xp_delta?: number | null;
  created_at: string;
}

export interface TwinBundle {
  employee_id: string;
  generated_at: string;
  viewer_role: 'self' | 'manager' | 'hr' | 'admin' | string;
  profile: BlockEnvelope<Employee>;
  health: BlockEnvelope<TwinHealthBreakdown>;
  skills_summary: BlockEnvelope<{
    total: number;
    verified: number;
    pending_review: number;
    avg_proficiency: number;
    top_skills: Skill[];
  }>;
  projects_summary: BlockEnvelope<{
    total: number;
    active: number;
    completed: number;
    recent: Array<Record<string, unknown>>;
  }>;
  career: BlockEnvelope<{
    has_goal: boolean;
    target_role: string | null;
    timeline: string | null;
    readiness_score: number;
    top_gap: {
      skill: string;
      gap: number;
      current_level: number;
      target_level: number;
      priority: string;
    } | null;
    next_action: {
      title: string;
      description?: string;
      kind?: string;
      xp_reward?: number;
    } | null;
    open_steps: number;
  }>;
  learning: BlockEnvelope<{
    active_plan: {
      id: string;
      title: string;
      progress: number;
      total_items: number;
      completed_items: number;
    } | null;
    next_item: {
      id: string;
      title: string;
      course_id?: string;
      status: string;
      estimated_hours?: number;
    } | null;
    mandatory_due: number;
    assessments_passed: number;
    courses_completed: number;
    paths?: number;
  }>;
  gamification: BlockEnvelope<{
    level: number;
    xp: number;
    next_level_xp: number;
    total_xp_earned: number;
    title: string;
    streak_days: number;
    company_rank: number | null;
    rank_pct: number | null;
    checked_in_today: boolean;
  }>;
  social: BlockEnvelope<{
    received: number;
    given: number;
    latest_from: string | null;
  }>;
  weekly_focus: BlockEnvelope<TwinFocusItem[]>;
  timeline: BlockEnvelope<TwinTimelineEntry[]>;
  data_quality: {
    degraded_blocks: string[];
    is_partial: boolean;
  };
}

export type FieldVisibility = 'private' | 'manager' | 'organization';

export type PrivacyFieldKey =
  | 'phone'
  | 'location'
  | 'biography'
  | 'education'
  | 'languages'
  | 'skills'
  | 'projects'
  | 'knowledge_sources'
  | 'career_goals'
  | 'learning_plans'
  | 'peer_recommendations'
  | 'analytics';

export type PrivacySettingsMap = Record<PrivacyFieldKey, FieldVisibility>;

export interface TwinPrivacyResponse {
  employee_id: string;
  settings: PrivacySettingsMap;
  updated_at?: string;
}

export interface TwinChatCitation {
  type: 'skill' | 'project' | 'document' | 'career' | 'profile';
  id?: string;
  label: string;
  detail?: string;
}

export interface TwinChatResult {
  response: string;
  citations: TwinChatCitation[];
  sources_used: string[];
  redacted_fields: string[];
  mode: 'self' | 'colleague';
}

export const twinAPI = {
  getBundle: (employeeId: string, viewerRole?: string) =>
    fetchAPI<TwinBundle>(
      `/api/employees/${employeeId}/twin${viewerRole ? `?viewer_role=${encodeURIComponent(viewerRole)}` : ''}`
    ),

  dailyCheckin: (employeeId: string) =>
    fetchAPI<{ already: boolean; xp_awarded: number }>(
      `/api/employees/${employeeId}/daily-checkin`,
      { method: 'POST' }
    ),

  getPrivacy: (employeeId: string) =>
    fetchAPI<TwinPrivacyResponse>(`/api/employees/${employeeId}/privacy`),

  updatePrivacy: (employeeId: string, settings: Partial<PrivacySettingsMap>) =>
    fetchAPI<TwinPrivacyResponse>(`/api/employees/${employeeId}/privacy`, {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),

  exportData: (employeeId: string) =>
    fetchAPI<Record<string, unknown>>(`/api/employees/${employeeId}/export`),

  requestDeletion: (employeeId: string, reason?: string) =>
    fetchAPI<{ status: string; request_id: string }>(
      `/api/employees/${employeeId}/delete-request`,
      {
        method: 'POST',
        body: JSON.stringify({ reason: reason || 'User requested twin data deletion' }),
      }
    ),

  askTwin: (
    employeeId: string,
    message: string,
    history: Array<{ role: string; content: string }>,
    mode: 'self' | 'colleague' = 'self'
  ) =>
    fetchAPI<TwinChatResult>(`/api/employees/${employeeId}/twin-chat`, {
      method: 'POST',
      timeoutMs: AI_TIMEOUT_MS,
      body: JSON.stringify({
        message,
        conversation_history: history,
        mode,
      }),
    }),
};

