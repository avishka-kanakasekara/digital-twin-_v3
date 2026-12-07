import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { careerCoachAPI } from '../../lib/api';
import { careerKeys, gamificationKeys, learningKeys, twinKeys } from '../../lib/queryKeys';

function invalidateCareerDependents(qc: ReturnType<typeof useQueryClient>, employeeId: string) {
  qc.invalidateQueries({ queryKey: careerKeys.plan(employeeId) });
  qc.invalidateQueries({ queryKey: careerKeys.gaps(employeeId) });
  qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
  qc.invalidateQueries({ queryKey: learningKeys.gaps(employeeId) });
  qc.invalidateQueries({ queryKey: learningKeys.plans(employeeId) });
  qc.invalidateQueries({ queryKey: learningKeys.recommendations(employeeId) });
  qc.invalidateQueries({ queryKey: gamificationKeys.profile(employeeId) });
}

export function useCareerPlan(employeeId?: string) {
  const qc = useQueryClient();

  const planQuery = useQuery({
    queryKey: careerKeys.plan(employeeId || ''),
    queryFn: () => careerCoachAPI.getPlan(employeeId!),
    enabled: Boolean(employeeId),
  });

  const roleLibraryQuery = useQuery({
    queryKey: ['career', 'role-library'],
    queryFn: () => careerCoachAPI.getRoleLibrary(),
  });

  const setGoal = useMutation({
    mutationFn: (data: {
      target_role: string;
      target_months: number;
      hours_per_week: number;
      visible_to_manager: boolean;
    }) => careerCoachAPI.setGoal(employeeId!, data),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
      invalidateCareerDependents(qc, employeeId);
    },
  });

  const abandonGoal = useMutation({
    mutationFn: (reason?: string) => careerCoachAPI.abandonGoal(employeeId!, reason),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
      invalidateCareerDependents(qc, employeeId);
    },
  });

  const updateSettings = useMutation({
    mutationFn: (data: { hours_per_week?: number; target_months?: number }) =>
      careerCoachAPI.updateSettings(employeeId!, data),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
      invalidateCareerDependents(qc, employeeId);
    },
  });

  const setVisibility = useMutation({
    mutationFn: (visible: boolean) => careerCoachAPI.setVisibility(employeeId!, visible),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
      qc.invalidateQueries({ queryKey: ['career', 'manager-visible'] });
    },
  });

  const refreshMarket = useMutation({
    mutationFn: () => careerCoachAPI.refreshMarket(employeeId!),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
    },
  });

  const planGap = useMutation({
    mutationFn: ({ gapId, skill }: { gapId: string; skill: string }) =>
      careerCoachAPI.planGap(employeeId!, gapId, skill),
    onSuccess: (res) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), res.career_plan);
      invalidateCareerDependents(qc, employeeId);
    },
  });

  const addEvidence = useMutation({
    mutationFn: ({ stepId, description, file }: { stepId: string; description: string; file?: File | null }) =>
      careerCoachAPI.addEvidence(employeeId!, stepId, description, file),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
      qc.invalidateQueries({ queryKey: twinKeys.skills(employeeId) });
      invalidateCareerDependents(qc, employeeId);
    },
  });

  const reopenStep = useMutation({
    mutationFn: (stepId: string) => careerCoachAPI.reopenStep(employeeId!, stepId),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
      invalidateCareerDependents(qc, employeeId);
    },
  });

  const rescheduleStep = useMutation({
    mutationFn: ({ stepId, dueWindow }: { stepId: string; dueWindow: string }) =>
      careerCoachAPI.rescheduleStep(employeeId!, stepId, dueWindow),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
    },
  });

  const addCheckin = useMutation({
    mutationFn: (data: { hours: number; skill?: string; note?: string }) =>
      careerCoachAPI.checkin(employeeId!, data),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
      invalidateCareerDependents(qc, employeeId);
    },
  });

  const requestIntro = useMutation({
    mutationFn: ({ mentorId, skill }: { mentorId: string; skill: string }) =>
      careerCoachAPI.requestIntro(employeeId!, mentorId, skill),
    onSuccess: (updated) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), updated);
    },
  });

  const rateMentor = useMutation({
    mutationFn: ({ mentorId, rating, feedback }: { mentorId: string; rating: number; feedback?: string }) =>
      careerCoachAPI.rateMentor(employeeId!, mentorId, rating, feedback),
    onSuccess: (res) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), res.plan);
    },
  });

  const expressInterest = useMutation({
    mutationFn: ({ type, refId, title }: { type: string; refId: string; title: string }) =>
      careerCoachAPI.expressInterest(employeeId!, type, refId, title),
    onSuccess: (res) => {
      if (!employeeId) return;
      qc.setQueryData(careerKeys.plan(employeeId), res.plan);
    },
  });

  return {
    planQuery,
    roleLibraryQuery,
    setGoal,
    abandonGoal,
    updateSettings,
    setVisibility,
    refreshMarket,
    planGap,
    addEvidence,
    reopenStep,
    rescheduleStep,
    addCheckin,
    requestIntro,
    rateMentor,
    expressInterest,
  };
}
