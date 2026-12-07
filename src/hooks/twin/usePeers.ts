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
    queryFn: () => employeeAPI.getSentPeerRecommendations(employeeId!),
    enabled: Boolean(employeeId),
  });

  const summaryQuery = useQuery({
    queryKey: twinKeys.peersSummary(employeeId || ''),
    queryFn: () => employeeAPI.getPeerRecommendationSummary(employeeId!),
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
      recipientId,
      payload,
    }: {
      recipientId: string;
      payload: {
        author_id: string;
        relationship: string;
        rating: number;
        comment: string;
        endorsed_skills?: string[];
      };
    }) => employeeAPI.createPeerRecommendation(recipientId, payload),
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
