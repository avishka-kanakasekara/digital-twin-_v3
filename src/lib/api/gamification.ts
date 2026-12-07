import { fetchAPI, buildQueryString } from './client';

// ==================== GAMIFICATION ====================

export interface GamificationProfile {
  id: string;
  employee_id: string;
  name?: string;
  initials?: string;
  level: number;
  xp: number;
  next_level_xp: number;
  total_xp_earned: number;
  points_balance?: number;
  streak_freezes?: number;
  company_rank?: number | null;
  department_rank?: number | null;
  total_players?: number;
  department_players?: number;
  streak_days: number;
  longest_streak: number;
  last_activity?: string;
  title: string;
  updated_at?: string;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  initials: string;
  level: number;
  xp: number;
  department: string;
  badge: string;
  trend: 'up' | 'down' | 'stable' | string;
  is_me: boolean;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  xp_reward: number;
  bonus_badge?: string;
  difficulty: string;
  type: string;
  category: string;
  color: string;
  start_date?: string;
  end_date?: string;
  is_active: boolean;
  progress?: number;
  completed?: boolean;
  steps_count?: number;
  skill_name?: string;
}

export interface ChallengeStep {
  id: string;
  challenge_id: string;
  step_order: number;
  title: string;
  instructions: string;
  submission_type: string;
  evaluation_rubric: string;
  xp_value: number;
  reference_url?: string | null;
  status?: string;
  latest_score?: number | null;
  latest_feedback?: string | null;
}

export interface ChallengeDetail {
  challenge: Challenge;
  steps: ChallengeStep[];
  progress: number;
  completed: boolean;
}

export interface StepEvaluationResponse {
  submission_id: string;
  ai_score: number;
  passed: boolean;
  feedback: string;
  xp_awarded: number;
  status: string;
  criteria?: string[];
  strengths?: string[];
  improvements?: string[];
}

export interface HintResponse {
  hint: string;
  hint_level: number;
  xp_penalty: number;
  remaining_hints?: number;
}

export interface ChallengeProgress {
  id: string;
  employee_id: string;
  challenge_id: string;
  progress: number;
  completed: boolean;
  enrolled_at: string;
  completed_at?: string;
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  emoji: string;
  xp_value: number;
  rarity: string;
  criteria_type: string;
  criteria_value: string | number | Record<string, unknown> | null;
  created_at: string;
  unlocked_at?: string | null;
  progress_pct?: number;
}

export interface XPLedgerEntry {
  id: string;
  employee_id: string;
  amount: number;
  reason: string;
  category: string;
  source_module: string;
  source_type: string;
  source_id: string;
  emoji?: string;
  created_at: string;
}

export interface GeneratedMission {
  id: string;
  employee_id: string;
  mission_key: string;
  cadence: 'daily' | 'weekly' | 'personal' | string;
  title: string;
  description: string;
  category: string;
  xp_reward: number;
  points_reward: number;
  deep_link: string;
  trigger_event: string;
  target_count: number;
  current_count: number;
  status: 'active' | 'completed' | 'expired' | string;
  expires_at: string;
  completed_at?: string | null;
}

export interface RewardItem {
  id: string;
  name: string;
  description?: string;
  cost: number;
  emoji: string;
  category: string;
  available: boolean;
  stock?: number | null;
  stock_remaining?: number | null;
}

export interface RewardClaimResult {
  status: string;
  claim_id?: string;
  reward: string;
  points_spent: number;
  points_remaining: number;
  profile: {
    xp: number;
    total_xp_earned: number;
    points_balance: number;
    level: number;
    title: string;
  };
}

export interface StreakData {
  current_streak: number;
  longest_streak: number;
  streak_freezes?: number;
  grace_active?: boolean;
  calendar: Array<{ date: string; active: boolean; xp: number }>;
}

export interface GamificationPrivacy {
  employee_id: string;
  leaderboard_opt_in: boolean;
  anonymous_display: boolean;
  hide_my_rank: boolean;
  mute_celebrations: boolean;
  weekly_summary_enabled: boolean;
  updated_at?: string | null;
}

export interface PendingReviewItem {
  id: string;
  employee_id: string;
  challenge_id: string;
  step_id: string;
  content: string;
  submitted_at: string;
  status: string;
  employees?: { full_name?: string };
  challenge_steps?: { title?: string; xp_value?: number };
  challenges?: { title?: string };
}

export interface PendingVerificationItem {
  id: string;
  employee_id: string;
  challenge_id: string;
  progress: number;
  completed: boolean;
  challenges?: { title?: string; xp_reward?: number };
  employees?: { full_name?: string };
}

export interface SuspiciousFlag {
  id: string;
  employee_id: string;
  rule_code: string;
  severity: string;
  detail: string;
  resolved: boolean;
  created_at: string;
}

export interface GamificationAuditEntry {
  id: string;
  employee_id?: string | null;
  actor_id?: string | null;
  action: string;
  detail: string;
  created_at: string;
}

export interface GamificationAdminAnalytics {
  active_players: number;
  total_xp_awarded: number;
  avg_level: number;
  xp_by_module: Record<string, number>;
  total_reward_claims: number;
  pending_claims: number;
}

export const gamificationAPI = {
  getProfile: (employeeId: string) =>
    fetchAPI<GamificationProfile>(`/api/gamification/${employeeId}/profile`),

  getLevels: () =>
    fetchAPI<{ levels: Array<{ level: number; xp_required: number; title: string }> }>('/api/gamification/levels'),

  getLeaderboard: (params?: {
    department?: string;
    scope?: string;
    period?: string;
    limit?: number;
    current_employee_id?: string;
  }) => fetchAPI<LeaderboardEntry[]>(`/api/gamification/leaderboard${buildQueryString(params)}`),

  getChallenges: (employeeId: string) =>
    fetchAPI<Challenge[]>(`/api/gamification/${employeeId}/challenges`, { timeoutMs: 45000 }),

  updateChallengeProgress: (employeeId: string, challengeId: string, progress: number) =>
    fetchAPI<ChallengeProgress>(`/api/gamification/${employeeId}/challenges/${challengeId}/progress`, {
      method: 'POST',
      body: JSON.stringify({ progress }),
    }),

  getAchievements: (employeeId: string) =>
    fetchAPI<Achievement[]>(`/api/gamification/${employeeId}/achievements`),

  getXPHistory: (employeeId: string) =>
    fetchAPI<Array<{ id: string; amount: number; reason: string; category: string; emoji?: string; created_at: string }>>(
      `/api/gamification/${employeeId}/xp-history`
    ),

  getLedger: (
    employeeId: string,
    params?: { module?: string; category?: string; from_date?: string; to_date?: string; limit?: number }
  ) =>
    fetchAPI<{ entries: XPLedgerEntry[] }>(`/api/gamification/${employeeId}/ledger${buildQueryString(params)}`),

  getActivity: (employeeId: string) =>
    fetchAPI<Array<{ id: string; action: string; timestamp: string; xp?: number; emoji?: string }>>(
      `/api/gamification/${employeeId}/activity`
    ),

  getStreak: (employeeId: string) =>
    fetchAPI<StreakData>(`/api/gamification/${employeeId}/streak`),

  getRewards: () =>
    fetchAPI<RewardItem[]>('/api/gamification/rewards'),

  getRewardClaims: (employeeId: string) =>
    fetchAPI<string[]>(`/api/gamification/${employeeId}/reward-claims`),

  getMissions: (employeeId: string) =>
    fetchAPI<{ missions: Array<Record<string, unknown>>; today_xp: number }>(`/api/gamification/${employeeId}/missions`),

  getGeneratedMissions: (employeeId: string) =>
    fetchAPI<{ missions: GeneratedMission[] }>(`/api/gamification/${employeeId}/missions/generated`),

  claimReward: (employeeId: string, rewardId: string) =>
    fetchAPI<RewardClaimResult>(`/api/gamification/${employeeId}/rewards/${rewardId}/claim`, {
      method: 'POST',
    }),

  getPrivacy: (employeeId: string) =>
    fetchAPI<GamificationPrivacy>(`/api/gamification/${employeeId}/privacy`),

  updatePrivacy: (employeeId: string, patch: Partial<GamificationPrivacy>) =>
    fetchAPI<GamificationPrivacy>(`/api/gamification/${employeeId}/privacy`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  createChallenge: (data: Record<string, unknown>) =>
    fetchAPI<Challenge>('/api/gamification/admin/challenges', {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: 45000,
    }),

  getChallengeDetail: (employeeId: string, challengeId: string) =>
    fetchAPI<ChallengeDetail>(`/api/gamification/${employeeId}/challenges/${challengeId}/detail`),

  uploadSubmission: (employeeId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return fetchAPI<{ content: string; filename: string; storage_path: string; mime_type: string; is_image: boolean }>(
      `/api/gamification/${employeeId}/submissions/upload`,
      { method: 'POST', body: form, timeoutMs: 60000 }
    );
  },

  submitStep: (employeeId: string, challengeId: string, stepId: string, content: string, storagePath?: string) =>
    fetchAPI<StepEvaluationResponse>(
      `/api/gamification/${employeeId}/challenges/${challengeId}/steps/${stepId}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ content, storage_path: storagePath || null }),
        timeoutMs: 90000,
      }
    ),

  getPendingVerifications: () =>
    fetchAPI<PendingVerificationItem[]>('/api/gamification/admin/pending-verifications'),

  getPendingReviews: () =>
    fetchAPI<PendingReviewItem[]>('/api/gamification/admin/pending-reviews'),

  reviewSubmission: (submissionId: string, approve: boolean, score?: number, feedback?: string) =>
    fetchAPI<{ status: string }>('/api/gamification/admin/review-submission', {
      method: 'POST',
      body: JSON.stringify({ submission_id: submissionId, approve, score, feedback }),
    }),

  verifyChallenge: (employeeId: string, challengeId: string, approve: boolean) =>
    fetchAPI<{ status: string }>('/api/gamification/admin/verify-challenge', {
      method: 'POST',
      body: JSON.stringify({ employee_id: employeeId, challenge_id: challengeId, approve }),
    }),

  getRecommendations: (employeeId: string) =>
    fetchAPI<{ recommendations: Array<Record<string, unknown>> }>(`/api/gamification/${employeeId}/recommendations`),

  generateChallenge: (data: {
    goal: string;
    target_skill?: string;
    difficulty?: string;
    duration?: string;
    style?: string;
  }) =>
    fetchAPI<Record<string, unknown>>('/api/gamification/admin/challenges/generate', {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: 60000,
    }),

  getHint: (employeeId: string, challengeId: string, stepId: string, hintLevel: number) =>
    fetchAPI<HintResponse>(`/api/gamification/${employeeId}/challenges/${challengeId}/steps/${stepId}/hint`, {
      method: 'POST',
      body: JSON.stringify({ hint_level: hintLevel }),
      timeoutMs: 30000,
    }),

  getSkillProgress: (employeeId: string) =>
    fetchAPI<Array<Record<string, unknown>>>(`/api/gamification/${employeeId}/skill-progress`),

  // Admin endpoints
  adminAdjustXP: (employeeId: string, amount: number, reason: string) =>
    fetchAPI<{ status: string; new_xp: number; new_level: number }>('/api/gamification/admin/xp', {
      method: 'POST',
      body: JSON.stringify({ employee_id: employeeId, amount, reason }),
    }),

  createReward: (data: { name: string; description?: string; cost: number; emoji?: string; category?: string; stock?: number }) =>
    fetchAPI<RewardItem>('/api/gamification/admin/rewards', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  toggleReward: (rewardId: string, patch: { available?: boolean; stock_remaining?: number }) =>
    fetchAPI<RewardItem>(`/api/gamification/admin/rewards/${rewardId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getSuspiciousFlags: (includeResolved = false) =>
    fetchAPI<{ flags: SuspiciousFlag[] }>(`/api/gamification/admin/suspicious-flags${buildQueryString({ include_resolved: includeResolved })}`),

  getAuditLogs: (limit = 100) =>
    fetchAPI<{ logs: GamificationAuditEntry[] }>(`/api/gamification/admin/audit${buildQueryString({ limit })}`),

  getAdminAnalytics: () =>
    fetchAPI<GamificationAdminAnalytics>('/api/gamification/admin/analytics'),
};
