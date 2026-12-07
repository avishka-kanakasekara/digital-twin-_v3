import { fetchAPI, buildQueryString } from './client';

// ==================== GAMIFICATION ====================

export interface GamificationProfile {
  id: string;
  employee_id: string;
  level: number;
  xp: number;
  next_level_xp: number;
  total_xp_earned: number;
  company_rank?: number;
  department_rank?: number;
  total_players?: number;
  department_players?: number;
  streak_days: number;
  longest_streak: number;
  last_activity?: string;
  title: string;
  updated_at: string;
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
  criteria_value: any;
  created_at: string;
  unlocked_at?: string;
}

export const gamificationAPI = {
  getProfile: (employeeId: string) =>
    fetchAPI<GamificationProfile>(`/api/gamification/${employeeId}/profile`),

  getLeaderboard: (params?: { department?: string; limit?: number; current_employee_id?: string }) =>
    fetchAPI<any[]>(`/api/gamification/leaderboard${buildQueryString(params)}`),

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
    fetchAPI<any[]>(`/api/gamification/${employeeId}/xp-history`),

  getActivity: (employeeId: string) =>
    fetchAPI<any[]>(`/api/gamification/${employeeId}/activity`),

  getStreak: (employeeId: string) =>
    fetchAPI<any>(`/api/gamification/${employeeId}/streak`),

  getRewards: () =>
    fetchAPI<any[]>(`/api/gamification/rewards`),

  getRewardClaims: (employeeId: string) =>
    fetchAPI<string[]>(`/api/gamification/${employeeId}/reward-claims`),

  getMissions: (employeeId: string) =>
    fetchAPI<{ missions: any[]; today_xp: number }>(`/api/gamification/${employeeId}/missions`),

  claimReward: (employeeId: string, rewardId: string) =>
    fetchAPI<any>(`/api/gamification/${employeeId}/rewards/${rewardId}/claim`, {
      method: 'POST',
    }),

  createChallenge: (data: any) =>
    fetchAPI<any>(`/api/gamification/admin/challenges`, {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: 45000,
    }),

  getChallengeDetail: (employeeId: string, challengeId: string) =>
    fetchAPI<any>(`/api/gamification/${employeeId}/challenges/${challengeId}/detail`),

  uploadSubmission: (employeeId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return fetchAPI<{ content: string; filename: string; storage_path: string; mime_type: string; is_image: boolean }>(
      `/api/gamification/${employeeId}/submissions/upload`,
      { method: 'POST', body: form, timeoutMs: 60000 }
    );
  },

  submitStep: (employeeId: string, challengeId: string, stepId: string, content: string, storagePath?: string) =>
    fetchAPI<any>(`/api/gamification/${employeeId}/challenges/${challengeId}/steps/${stepId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ content, storage_path: storagePath || null }),
      timeoutMs: 90000,
    }),

  getPendingVerifications: () =>
    fetchAPI<any[]>(`/api/gamification/admin/pending-verifications`),

  getPendingReviews: () =>
    fetchAPI<any[]>(`/api/gamification/admin/pending-reviews`),

  reviewSubmission: (submissionId: string, approve: boolean, score?: number, feedback?: string) =>
    fetchAPI<any>(`/api/gamification/admin/review-submission`, {
      method: 'POST',
      body: JSON.stringify({ submission_id: submissionId, approve, score, feedback }),
    }),

  verifyChallenge: (employeeId: string, challengeId: string, approve: boolean) =>
    fetchAPI<any>(`/api/gamification/admin/verify-challenge`, {
      method: 'POST',
      body: JSON.stringify({ employee_id: employeeId, challenge_id: challengeId, approve }),
    }),

  // ─── v2: Recommendations & AI ──────────────────────────────

  getRecommendations: (employeeId: string) =>
    fetchAPI<any>(`/api/gamification/${employeeId}/recommendations`),

  generateChallenge: (data: { goal: string; target_skill?: string; difficulty?: string; duration?: string; style?: string }) =>
    fetchAPI<any>(`/api/gamification/admin/challenges/generate`, {
      method: 'POST',
      body: JSON.stringify(data),
      timeoutMs: 60000,
    }),

  getHint: (employeeId: string, challengeId: string, stepId: string, hintLevel: number) =>
    fetchAPI<any>(`/api/gamification/${employeeId}/challenges/${challengeId}/steps/${stepId}/hint`, {
      method: 'POST',
      body: JSON.stringify({ hint_level: hintLevel }),
      timeoutMs: 30000,
    }),

  getSkillProgress: (employeeId: string) =>
    fetchAPI<any[]>(`/api/gamification/${employeeId}/skill-progress`),
};

