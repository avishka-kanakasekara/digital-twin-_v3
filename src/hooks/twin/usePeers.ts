import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { employeeAPI, skillsAPI } from '../../lib/api';
import { twinKeys, gamificationKeys } from '../../lib/queryKeys';

export function usePeers(employeeId?: string) {
  const qc = useQueryClient();

  const receivedQuery = useQuery({
    queryKey: twinKeys.peers(employeeId || ''),
    queryFn: () => employeeAPI.getPeerRecommendations(employeeId!),
    enabled: Boolean(employeeId),
  });

  const sentQuery = useQuery({
    queryKey: twinKeys.peersSent(employeeId || ''),
    queryFn: () => employeeAPI.getPeerRecommendationsSent(employeeId!),
    enabled: Boolean(employeeId),
  });

  const summaryQuery = useQuery({
    queryKey: twinKeys.peersSummary(employeeId || ''),
    queryFn: () => employeeAPI.getPeerRecommendationsSummary(employeeId!),
    enabled: Boolean(employeeId),
  });

  const invalidate = () => {
    if (!employeeId) return;
    qc.invalidateQueries({ queryKey: twinKeys.peers(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.peersSent(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.peersSummary(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
    qc.invalidateQueries({ queryKey: gamificationKeys.profile(employeeId) });
  };

  const giveRecommendation = useMutation({
    mutationFn: ({
      authorId,
      payload,
    }: {
      authorId: string;
      payload: {
        to_employee_id: string;
        category?: string;
        rating?: number;
        message: string;
        skill?: string;
      };
    }) => employeeAPI.createPeerRecommendation(authorId, payload),
    onSuccess: invalidate,
  });

  const endorseSkill = useMutation({
    mutationFn: ({ skillId, note }: { skillId: string; note?: string }) =>
      skillsAPI.endorse(employeeId!, skillId, note),
    onSuccess: () => {
      if (!employeeId) return;
      qc.invalidateQueries({ queryKey: twinKeys.skills(employeeId) });
      qc.invalidateQueries({ queryKey: twinKeys.skillHistory(employeeId) });
      invalidate();
    },
  });

  return {
    receivedQuery,
    sentQuery,
    summaryQuery,
    giveRecommendation,
    endorseSkill,
  };
}

