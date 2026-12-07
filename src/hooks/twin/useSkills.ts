import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { skillsAPI } from '../../lib/api';
import type { SkillUpsertInput } from '../../lib/api/skills';
import { twinKeys, careerKeys, learningKeys } from '../../lib/queryKeys';

function invalidateSkillDependents(qc: ReturnType<typeof useQueryClient>, employeeId: string) {
  qc.invalidateQueries({ queryKey: twinKeys.skills(employeeId) });
  qc.invalidateQueries({ queryKey: twinKeys.skillsGrouped(employeeId) });
  qc.invalidateQueries({ queryKey: twinKeys.skillHistory(employeeId) });
  qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
  qc.invalidateQueries({ queryKey: careerKeys.plan(employeeId) });
  qc.invalidateQueries({ queryKey: careerKeys.gaps(employeeId) });
  qc.invalidateQueries({ queryKey: learningKeys.gaps(employeeId) });
  qc.invalidateQueries({ queryKey: learningKeys.recommendations(employeeId) });
}

export function useSkills(employeeId?: string) {
  const qc = useQueryClient();

  const skillsQuery = useQuery({
    queryKey: twinKeys.skills(employeeId || ''),
    queryFn: () => skillsAPI.list(employeeId!),
    enabled: Boolean(employeeId),
  });

  const groupedQuery = useQuery({
    queryKey: twinKeys.skillsGrouped(employeeId || ''),
    queryFn: () => skillsAPI.listGrouped(employeeId!),
    enabled: Boolean(employeeId),
  });

  const historyQuery = useQuery({
    queryKey: twinKeys.skillHistory(employeeId || ''),
    queryFn: () => skillsAPI.history(employeeId!),
    enabled: Boolean(employeeId),
  });

  const upsertSkill = useMutation({
    mutationFn: (input: SkillUpsertInput) => skillsAPI.upsert(employeeId!, input),
    onSuccess: () => {
      if (employeeId) invalidateSkillDependents(qc, employeeId);
    },
  });

  const updateSkill = useMutation({
    mutationFn: ({ skillId, data }: { skillId: string; data: Partial<SkillUpsertInput> }) =>
      skillsAPI.update(employeeId!, skillId, data),
    onSuccess: () => {
      if (employeeId) invalidateSkillDependents(qc, employeeId);
    },
  });

  const deleteSkill = useMutation({
    mutationFn: (skillId: string) => skillsAPI.remove(employeeId!, skillId),
    onSuccess: () => {
      if (employeeId) invalidateSkillDependents(qc, employeeId);
    },
  });

  const approveProposal = useMutation({
    mutationFn: ({ proposalId, proficiency }: { proposalId: string; proficiency?: number }) =>
      skillsAPI.approveProposal(employeeId!, proposalId, proficiency),
    onSuccess: () => {
      if (employeeId) {
        invalidateSkillDependents(qc, employeeId);
        qc.invalidateQueries({ queryKey: twinKeys.knowledgeChanges(employeeId) });
      }
    },
  });

  const rejectProposal = useMutation({
    mutationFn: (proposalId: string) => skillsAPI.rejectProposal(employeeId!, proposalId),
    onSuccess: () => {
      if (employeeId) {
        qc.invalidateQueries({ queryKey: twinKeys.knowledgeChanges(employeeId) });
        qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
      }
    },
  });

  return {
    skillsQuery,
    groupedQuery,
    historyQuery,
    upsertSkill,
    updateSkill,
    deleteSkill,
    approveProposal,
    rejectProposal,
  };
}

