/**
 * Shared TanStack Query key factory across all four Employee Twin modules:
 * Personal Dashboard, Career Coach, Learning Hub, and Gamification Hub.
 */
export const twinKeys = {
  all: ['twin'] as const,
  employee: (employeeId: string) => ['twin', employeeId] as const,
  bundle: (employeeId: string) => ['twin', employeeId, 'bundle'] as const,
  commandCenter: (employeeId: string) => ['twin', employeeId, 'command-center'] as const,
  skills: (employeeId: string) => ['twin', employeeId, 'skills'] as const,
  skillsGrouped: (employeeId: string) => ['twin', employeeId, 'skills-grouped'] as const,
  skillHistory: (employeeId: string, skillId?: string) =>
    skillId
      ? (['twin', employeeId, 'skill-history', skillId] as const)
      : (['twin', employeeId, 'skill-history'] as const),
  projects: (employeeId: string) => ['twin', employeeId, 'projects'] as const,
  projectTasks: (employeeId: string, projectId: string) =>
    ['twin', employeeId, 'projects', projectId, 'tasks'] as const,
  knowledge: (employeeId: string) => ['twin', employeeId, 'knowledge'] as const,
  knowledgeChanges: (employeeId: string, sourceId?: string) =>
    sourceId
      ? (['twin', employeeId, 'knowledge-changes', sourceId] as const)
      : (['twin', employeeId, 'knowledge-changes'] as const),
  certifications: (employeeId: string) => ['twin', employeeId, 'certifications'] as const,
  peers: (employeeId: string) => ['twin', employeeId, 'peers'] as const,
  peersSent: (employeeId: string) => ['twin', employeeId, 'peers-sent'] as const,
  peersSummary: (employeeId: string) => ['twin', employeeId, 'peers-summary'] as const,
  analytics: (employeeId: string) => ['twin', employeeId, 'analytics'] as const,
  analyticsAI: (employeeId: string) => ['twin', employeeId, 'analytics-ai'] as const,
  privacy: (employeeId: string) => ['twin', employeeId, 'privacy'] as const,
  chatHistory: (employeeId: string) => ['twin', employeeId, 'chat-history'] as const,
};

export const careerKeys = {
  all: ['career'] as const,
  plan: (employeeId: string) => ['career', employeeId, 'plan'] as const,
  analysis: (employeeId: string) => ['career', employeeId, 'analysis'] as const,
  gaps: (employeeId: string) => ['career', employeeId, 'gaps'] as const,
};

export const learningKeys = {
  all: ['learning'] as const,
  plans: (employeeId: string) => ['learning', employeeId, 'plans'] as const,
  gaps: (employeeId: string) => ['learning', employeeId, 'gaps'] as const,
  courses: (employeeId: string) => ['learning', employeeId, 'courses'] as const,
  recommendations: (employeeId: string) => ['learning', employeeId, 'recommendations'] as const,
};

export const gamificationKeys = {
  all: ['gamification'] as const,
  profile: (employeeId: string) => ['gamification', employeeId, 'profile'] as const,
  missions: (employeeId: string) => ['gamification', employeeId, 'missions'] as const,
  generatedMissions: (employeeId: string) => ['gamification', employeeId, 'missions-generated'] as const,
  achievements: (employeeId: string) => ['gamification', employeeId, 'achievements'] as const,
  challenges: (employeeId: string) => ['gamification', employeeId, 'challenges'] as const,
  ledger: (employeeId: string) => ['gamification', employeeId, 'ledger'] as const,
  streak: (employeeId: string) => ['gamification', employeeId, 'streak'] as const,
  leaderboard: (employeeId: string, scope = 'company', period = 'all_time') =>
    ['gamification', employeeId, 'leaderboard', scope, period] as const,
  rewards: (employeeId: string) => ['gamification', employeeId, 'rewards'] as const,
  privacy: (employeeId: string) => ['gamification', employeeId, 'privacy'] as const,
  reviews: () => ['gamification', 'reviews'] as const,
  admin: () => ['gamification', 'admin'] as const,
};

