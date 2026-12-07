import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  gamificationAPI,
  type GamificationPrivacy,
} from '../../lib/api/gamification';
import { employeeAPI, twinAPI } from '../../lib/api';
import { gamificationKeys, twinKeys } from '../../lib/queryKeys';
import { useToast } from '../../components/ui/Toast';

export function useGamificationHub(
  employeeId: string | undefined,
  options?: {
    scope?: string;
    period?: string;
    department?: string;
    isReviewer?: boolean;
    isAdmin?: boolean;
  }
) {
  const qc = useQueryClient();
  const toast = useToast();
  const id = employeeId || '';
  const scope = options?.scope || 'company';
  const period = options?.period || 'all_time';

  const profileQuery = useQuery({
    queryKey: gamificationKeys.profile(id),
    queryFn: () => gamificationAPI.getProfile(id),
    enabled: Boolean(employeeId),
  });

  const missionsQuery = useQuery({
    queryKey: gamificationKeys.generatedMissions(id),
    queryFn: () => gamificationAPI.getGeneratedMissions(id),
    enabled: Boolean(employeeId),
  });

  const achievementsQuery = useQuery({
    queryKey: gamificationKeys.achievements(id),
    queryFn: () => gamificationAPI.getAchievements(id),
    enabled: Boolean(employeeId),
  });

  const challengesQuery = useQuery({
    queryKey: gamificationKeys.challenges(id),
    queryFn: () => gamificationAPI.getChallenges(id),
    enabled: Boolean(employeeId),
  });

  const ledgerQuery = useQuery({
    queryKey: gamificationKeys.ledger(id),
    queryFn: () => gamificationAPI.getLedger(id),
    enabled: Boolean(employeeId),
  });

  const streakQuery = useQuery({
    queryKey: gamificationKeys.streak(id),
    queryFn: () => gamificationAPI.getStreak(id),
    enabled: Boolean(employeeId),
  });

  const leaderboardQuery = useQuery({
    queryKey: gamificationKeys.leaderboard(id, scope, period),
    queryFn: () =>
      gamificationAPI.getLeaderboard({
        scope,
        period,
        department: scope === 'department' ? options?.department : undefined,
        limit: 25,
        current_employee_id: id,
      }),
    enabled: Boolean(employeeId),
  });

  const rewardsQuery = useQuery({
    queryKey: gamificationKeys.rewards(id),
    queryFn: async () => {
      const [items, claims] = await Promise.all([
        gamificationAPI.getRewards(),
        gamificationAPI.getRewardClaims(id).catch(() => []),
      ]);
      return { items, claimedIds: claims };
    },
    enabled: Boolean(employeeId),
  });

  const privacyQuery = useQuery({
    queryKey: gamificationKeys.privacy(id),
    queryFn: () => gamificationAPI.getPrivacy(id),
    enabled: Boolean(employeeId),
  });

  const reviewsQuery = useQuery({
    queryKey: gamificationKeys.reviews(),
    queryFn: async () => {
      const [reviews, verifications] = await Promise.all([
        gamificationAPI.getPendingReviews(),
        gamificationAPI.getPendingVerifications(),
      ]);
      return { reviews, verifications };
    },
    enabled: Boolean(employeeId && options?.isReviewer),
  });

  const adminQuery = useQuery({
    queryKey: gamificationKeys.admin(),
    queryFn: async () => {
      const [analytics, flags, audit] = await Promise.all([
        gamificationAPI.getAdminAnalytics(),
        gamificationAPI.getSuspiciousFlags(false),
        gamificationAPI.getAuditLogs(50),
      ]);
      return { analytics, flags: flags.flags, logs: audit.logs };
    },
    enabled: Boolean(employeeId && options?.isAdmin),
  });

  const invalidateCrossModule = async () => {
    if (!employeeId) return;
    await Promise.all([
      qc.invalidateQueries({ queryKey: gamificationKeys.profile(id) }),
      qc.invalidateQueries({ queryKey: gamificationKeys.missions(id) }),
      qc.invalidateQueries({ queryKey: gamificationKeys.generatedMissions(id) }),
      qc.invalidateQueries({ queryKey: gamificationKeys.achievements(id) }),
      qc.invalidateQueries({ queryKey: gamificationKeys.challenges(id) }),
      qc.invalidateQueries({ queryKey: gamificationKeys.ledger(id) }),
      qc.invalidateQueries({ queryKey: gamificationKeys.streak(id) }),
      qc.invalidateQueries({ queryKey: ['gamification', id, 'leaderboard'] }),
      qc.invalidateQueries({ queryKey: gamificationKeys.rewards(id) }),
      qc.invalidateQueries({ queryKey: twinKeys.bundle(id) }),
      qc.invalidateQueries({ queryKey: twinKeys.commandCenter(id) }),
      qc.invalidateQueries({ queryKey: twinKeys.peers(id) }),
    ]);
  };

  const checkinMutation = useMutation({
    mutationFn: () => twinAPI.dailyCheckin(id),
    onSuccess: async (res) => {
      await invalidateCrossModule();
      toast.success(
        res.already ? 'Already checked in today' : 'Daily check-in complete',
        res.already ? 'Your streak is active.' : `+${res.xp_awarded || 25} XP awarded`
      );
    },
    onError: (err) => toast.error('Check-in failed', err instanceof Error ? err.message : ''),
  });

  const claimRewardMutation = useMutation({
    mutationFn: (rewardId: string) => gamificationAPI.claimReward(id, rewardId),
    onSuccess: async (res) => {
      await invalidateCrossModule();
      toast.success('Reward claimed', `${res.reward} (-${res.points_spent} pts)`);
    },
    onError: (err) => toast.error('Could not claim reward', err instanceof Error ? err.message : ''),
  });

  const updatePrivacyMutation = useMutation({
    mutationFn: (patch: Partial<GamificationPrivacy>) => gamificationAPI.updatePrivacy(id, patch),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: gamificationKeys.privacy(id) }),
        qc.invalidateQueries({ queryKey: ['gamification', id, 'leaderboard'] }),
      ]);
      toast.success('Preferences saved');
    },
    onError: (err) => toast.error('Update failed', err instanceof Error ? err.message : ''),
  });

  const sendRecognitionMutation = useMutation({
    mutationFn: (payload: { toEmployeeId: string; category: string; message: string }) =>
      employeeAPI.createPeerRecommendation(id, {
        to_employee_id: payload.toEmployeeId,
        category: payload.category,
        message: payload.message,
      }),
    onSuccess: async () => {
      await invalidateCrossModule();
      toast.success('Recognition sent', 'Shared with your teammate and timeline.');
    },
    onError: (err) => toast.error('Could not send recognition', err instanceof Error ? err.message : ''),
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: { submissionId: string; approve: boolean; score?: number; feedback?: string }) =>
      gamificationAPI.reviewSubmission(payload.submissionId, payload.approve, payload.score, payload.feedback),
    onSuccess: async () => {
      await Promise.all([invalidateCrossModule(), qc.invalidateQueries({ queryKey: gamificationKeys.reviews() })]);
      toast.success('Submission reviewed');
    },
    onError: (err) => toast.error('Review failed', err instanceof Error ? err.message : ''),
  });

  const verifyChallengeMutation = useMutation({
    mutationFn: (payload: { employeeId: string; challengeId: string; approve: boolean }) =>
      gamificationAPI.verifyChallenge(payload.employeeId, payload.challengeId, payload.approve),
    onSuccess: async () => {
      await Promise.all([invalidateCrossModule(), qc.invalidateQueries({ queryKey: gamificationKeys.reviews() })]);
      toast.success('Challenge verification updated');
    },
    onError: (err) => toast.error('Verification failed', err instanceof Error ? err.message : ''),
  });

  const adminAdjustXPMutation = useMutation({
    mutationFn: (payload: { employeeId: string; amount: number; reason: string }) =>
      gamificationAPI.adminAdjustXP(payload.employeeId, payload.amount, payload.reason),
    onSuccess: async () => {
      await Promise.all([invalidateCrossModule(), qc.invalidateQueries({ queryKey: gamificationKeys.admin() })]);
      toast.success('XP adjustment recorded');
    },
    onError: (err) => toast.error('Adjustment failed', err instanceof Error ? err.message : ''),
  });

  return {
    profileQuery,
    missionsQuery,
    achievementsQuery,
    challengesQuery,
    ledgerQuery,
    streakQuery,
    leaderboardQuery,
    rewardsQuery,
    privacyQuery,
    reviewsQuery,
    adminQuery,
    invalidateCrossModule,
    checkinMutation,
    claimRewardMutation,
    updatePrivacyMutation,
    sendRecognitionMutation,
    reviewMutation,
    verifyChallengeMutation,
    adminAdjustXPMutation,
  };
}
