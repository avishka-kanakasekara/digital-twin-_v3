import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { knowledgeAPI, employeeAPI } from '../../lib/api';
import { twinKeys, careerKeys, learningKeys } from '../../lib/queryKeys';

export function useKnowledge(employeeId?: string) {
  const qc = useQueryClient();

  const sourcesQuery = useQuery({
    queryKey: twinKeys.knowledge(employeeId || ''),
    queryFn: () => knowledgeAPI.list(employeeId!),
    enabled: Boolean(employeeId),
  });

  const changesQuery = useQuery({
    queryKey: twinKeys.knowledgeChanges(employeeId || ''),
    queryFn: () => knowledgeAPI.getChangeHistory(employeeId!),
    enabled: Boolean(employeeId),
  });

  const certificationsQuery = useQuery({
    queryKey: twinKeys.certifications(employeeId || ''),
    queryFn: () => employeeAPI.getCertifications(employeeId!),
    enabled: Boolean(employeeId),
  });

  const invalidateAll = () => {
    if (!employeeId) return;
    qc.invalidateQueries({ queryKey: twinKeys.knowledge(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.knowledgeChanges(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.skills(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.skillsGrouped(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.certifications(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
    qc.invalidateQueries({ queryKey: careerKeys.plan(employeeId) });
    qc.invalidateQueries({ queryKey: learningKeys.gaps(employeeId) });
  };

  const reprocessSource = useMutation({
    mutationFn: (sourceId: string) => knowledgeAPI.reprocess(employeeId!, sourceId),
    onSuccess: invalidateAll,
  });

  const deleteSource = useMutation({
    mutationFn: (sourceId: string) => knowledgeAPI.deleteSource(employeeId!, sourceId),
    onSuccess: invalidateAll,
  });

  return {
    sourcesQuery,
    changesQuery,
    certificationsQuery,
    invalidateAll,
    reprocessSource,
    deleteSource,
  };
}

