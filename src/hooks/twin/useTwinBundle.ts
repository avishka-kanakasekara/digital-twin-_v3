import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { twinAPI, employeeAPI } from '../../lib/api';
import { twinKeys, gamificationKeys } from '../../lib/queryKeys';
import type { Employee } from '../../lib/api/employee';

export function useTwinBundle(employeeId?: string, viewerRole?: string) {
  return useQuery({
    queryKey: twinKeys.bundle(employeeId || ''),
    queryFn: () => twinAPI.getBundle(employeeId!, viewerRole),
    enabled: Boolean(employeeId),
  });
}

export function useDailyCheckin(employeeId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => twinAPI.dailyCheckin(employeeId!),
    onSuccess: () => {
      if (!employeeId) return;
      qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
      qc.invalidateQueries({ queryKey: gamificationKeys.profile(employeeId) });
    },
  });
}

export function useUpdateProfile(employeeId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Employee>) => employeeAPI.update(employeeId!, payload),
    onSuccess: () => {
      if (!employeeId) return;
      qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
    },
  });
}

