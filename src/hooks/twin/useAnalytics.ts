import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { employeeAPI, twinAPI } from '../../lib/api';
import type { PrivacySettingsMap } from '../../lib/api/twin';
import { twinKeys } from '../../lib/queryKeys';

export function useAnalytics(employeeId?: string) {
  const analyticsQuery = useQuery({
    queryKey: twinKeys.analytics(employeeId || ''),
    queryFn: () => employeeAPI.getAnalytics(employeeId!),
    enabled: Boolean(employeeId),
  });

  const aiInsightsQuery = useQuery({
    queryKey: twinKeys.analyticsAI(employeeId || ''),
    queryFn: () => employeeAPI.getPersonalAnalytics(employeeId!),
    enabled: Boolean(employeeId),
  });

  return { analyticsQuery, aiInsightsQuery };
}

export function usePrivacy(employeeId?: string) {
  const qc = useQueryClient();

  const privacyQuery = useQuery({
    queryKey: twinKeys.privacy(employeeId || ''),
    queryFn: () => twinAPI.getPrivacy(employeeId!),
    enabled: Boolean(employeeId),
  });

  const updatePrivacy = useMutation({
    mutationFn: (settings: Partial<PrivacySettingsMap>) =>
      twinAPI.updatePrivacy(employeeId!, settings),
    onSuccess: () => {
      if (!employeeId) return;
      qc.invalidateQueries({ queryKey: twinKeys.privacy(employeeId) });
      qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
    },
  });

  const requestDeletion = useMutation({
    mutationFn: (reason?: string) => twinAPI.requestDeletion(employeeId!, reason),
  });

  return { privacyQuery, updatePrivacy, requestDeletion };
}

