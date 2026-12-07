import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { learningRecommendationAPI } from '../../lib/api';
import { careerKeys, gamificationKeys, learningKeys, twinKeys } from '../../lib/queryKeys';

function invalidateLearningDependents(qc: ReturnType<typeof useQueryClient>, employeeId: string) {
  qc.invalidateQueries({ queryKey: learningKeys.gaps(employeeId) });
  qc.invalidateQueries({ queryKey: learningKeys.plans(employeeId) });
  qc.invalidateQueries({ queryKey: learningKeys.recommendations(employeeId) });
  qc.invalidateQueries({ queryKey: ['learning', employeeId] });
  qc.invalidateQueries({ queryKey: twinKeys.skills(employeeId) });
  qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
  qc.invalidateQueries({ queryKey: careerKeys.plan(employeeId) });
  qc.invalidateQueries({ queryKey: careerKeys.gaps(employeeId) });
  qc.invalidateQueries({ queryKey: gamificationKeys.profile(employeeId) });
}

export function useLearningHub(employeeId?: string) {
  const qc = useQueryClient();

  const gapsQuery = useQuery({
    queryKey: learningKeys.gaps(employeeId || ''),
    queryFn: () => learningRecommendationAPI.gaps(employeeId!),
    enabled: Boolean(employeeId),
  });

  const plansQuery = useQuery({
    queryKey: learningKeys.plans(employeeId || ''),
    queryFn: () => learningRecommendationAPI.plans(employeeId!),
    enabled: Boolean(employeeId),
  });

  const coursesQuery = useQuery({
    queryKey: learningKeys.courses(employeeId || 'all'),
    queryFn: () => learningRecommendationAPI.courses(),
  });

  const assessmentsQuery = useQuery({
    queryKey: ['learning', employeeId, 'assessments'],
    queryFn: () => learningRecommendationAPI.assessments(employeeId!),
    enabled: Boolean(employeeId),
  });

  const closuresQuery = useQuery({
    queryKey: ['learning', employeeId, 'closures'],
    queryFn: () => learningRecommendationAPI.closures(employeeId!),
    enabled: Boolean(employeeId),
  });

  const nextQuery = useQuery({
    queryKey: ['learning', employeeId, 'next'],
    queryFn: () => learningRecommendationAPI.next(employeeId!),
    enabled: Boolean(employeeId),
  });

  const mandatoryQuery = useQuery({
    queryKey: ['learning', employeeId, 'mandatory'],
    queryFn: () => learningRecommendationAPI.mandatory(employeeId),
    enabled: Boolean(employeeId),
  });

  const strategicQuery = useQuery({
    queryKey: ['learning', employeeId, 'strategic'],
    queryFn: () => learningRecommendationAPI.strategic(employeeId),
    enabled: Boolean(employeeId),
  });

  const scheduleQuery = useQuery({
    queryKey: ['learning', employeeId, 'schedule'],
    queryFn: () => learningRecommendationAPI.getSchedule(employeeId!),
    enabled: Boolean(employeeId),
  });

  const feedQuery = useQuery({
    queryKey: ['learning', employeeId, 'feed'],
    queryFn: () => learningRecommendationAPI.getFeed(employeeId!),
    enabled: Boolean(employeeId),
  });

  const auditQuery = useQuery({
    queryKey: ['learning', employeeId, 'audit'],
    queryFn: () => learningRecommendationAPI.getAudit(employeeId!),
    enabled: Boolean(employeeId),
  });

  const generatePlan = useMutation({
    mutationFn: ({ sourceGapReference, courseIds }: { sourceGapReference: string; courseIds?: string[] }) =>
      learningRecommendationAPI.createPlan(employeeId!, sourceGapReference, courseIds),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const abandonPlan = useMutation({
    mutationFn: ({ planId, reason }: { planId: string; reason: string }) =>
      learningRecommendationAPI.abandonPlan(planId, reason),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const addCourseToPlan = useMutation({
    mutationFn: ({ planId, courseId }: { planId: string; courseId: string }) =>
      learningRecommendationAPI.addCourseToPlan(planId, courseId),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const enrollItem = useMutation({
    mutationFn: (itemId: string) => learningRecommendationAPI.enroll(itemId),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const transitionItem = useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: string }) =>
      learningRecommendationAPI.setItemStatus(itemId, status),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const submitAssessment = useMutation({
    mutationFn: ({ itemId, answers }: { itemId: string; answers: number[] }) =>
      learningRecommendationAPI.submitAssessment(itemId, answers),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const syncAssessment = useMutation({
    mutationFn: (assessmentId: string) => learningRecommendationAPI.syncAssessment(assessmentId),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const retrySync = useMutation({
    mutationFn: (assessmentId: string) => learningRecommendationAPI.retrySync(assessmentId),
    onSuccess: () => employeeId && invalidateLearningDependents(qc, employeeId),
  });

  const createCourse = useMutation({
    mutationFn: learningRecommendationAPI.createCourse,
    onSuccess: () => qc.invalidateQueries({ queryKey: learningKeys.courses(employeeId || 'all') }),
  });

  const recordFeedFeedback = useMutation({
    mutationFn: ({ resourceId, relevant }: { resourceId: string; relevant: boolean }) =>
      learningRecommendationAPI.recordFeedFeedback(employeeId!, resourceId, relevant),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['learning', employeeId, 'feed'] }),
  });

  const addScheduleBlock = useMutation({
    mutationFn: (body: { day_of_week: string; hours: number; title: string; plan_item_id?: string }) =>
      learningRecommendationAPI.addScheduleBlock(employeeId!, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['learning', employeeId, 'schedule'] }),
  });

  const deleteScheduleBlock = useMutation({
    mutationFn: (blockId: string) => learningRecommendationAPI.deleteScheduleBlock(employeeId!, blockId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['learning', employeeId, 'schedule'] }),
  });

  const updateBudget = useMutation({
    mutationFn: (hoursPerWeek: number) => learningRecommendationAPI.updateBudget(employeeId!, hoursPerWeek),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning', employeeId, 'schedule'] });
      if (employeeId) qc.invalidateQueries({ queryKey: careerKeys.plan(employeeId) });
    },
  });

  return {
    gapsQuery,
    plansQuery,
    coursesQuery,
    assessmentsQuery,
    closuresQuery,
    nextQuery,
    mandatoryQuery,
    strategicQuery,
    scheduleQuery,
    feedQuery,
    auditQuery,
    generatePlan,
    abandonPlan,
    addCourseToPlan,
    enrollItem,
    transitionItem,
    submitAssessment,
    syncAssessment,
    retrySync,
    createCourse,
    recordFeedFeedback,
    addScheduleBlock,
    deleteScheduleBlock,
    updateBudget,
    refetchAll: () => employeeId && invalidateLearningDependents(qc, employeeId),
  };
}
