import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { employeeAPI } from '../../lib/api';
import { twinKeys, gamificationKeys } from '../../lib/queryKeys';

export function useProjects(employeeId?: string) {
  const qc = useQueryClient();

  const projectsQuery = useQuery({
    queryKey: twinKeys.projects(employeeId || ''),
    queryFn: () => employeeAPI.getProjects(employeeId!),
    enabled: Boolean(employeeId),
  });

  const invalidate = () => {
    if (!employeeId) return;
    qc.invalidateQueries({ queryKey: twinKeys.projects(employeeId) });
    qc.invalidateQueries({ queryKey: twinKeys.bundle(employeeId) });
    qc.invalidateQueries({ queryKey: gamificationKeys.profile(employeeId) });
  };

  const addProject = useMutation({
    mutationFn: (data: Record<string, unknown>) => employeeAPI.createProject(employeeId!, data),
    onSuccess: invalidate,
  });

  const updateProject = useMutation({
    mutationFn: ({ projectId, data }: { projectId: string; data: Record<string, unknown> }) =>
      employeeAPI.updateProject(employeeId!, projectId, data),
    onSuccess: invalidate,
  });

  const deleteProject = useMutation({
    mutationFn: (projectId: string) => employeeAPI.deleteProject(employeeId!, projectId),
    onSuccess: invalidate,
  });

  const addTask = useMutation({
    mutationFn: ({ projectId, data }: { projectId: string; data: Record<string, unknown> }) =>
      employeeAPI.createTask(employeeId!, projectId, data),
    onSuccess: (_, vars) => {
      if (!employeeId) return;
      qc.invalidateQueries({ queryKey: twinKeys.projectTasks(employeeId, vars.projectId) });
      invalidate();
    },
  });

  const updateTask = useMutation({
    mutationFn: ({
      projectId,
      taskId,
      data,
    }: {
      projectId: string;
      taskId: string;
      data: Record<string, unknown>;
    }) => employeeAPI.updateTask(employeeId!, projectId, taskId, data),
    onSuccess: (_, vars) => {
      if (!employeeId) return;
      qc.invalidateQueries({ queryKey: twinKeys.projectTasks(employeeId, vars.projectId) });
      invalidate();
    },
  });

  const deleteTask = useMutation({
    mutationFn: ({ projectId, taskId }: { projectId: string; taskId: string }) =>
      employeeAPI.deleteTask(employeeId!, projectId, taskId),
    onSuccess: (_, vars) => {
      if (!employeeId) return;
      qc.invalidateQueries({ queryKey: twinKeys.projectTasks(employeeId, vars.projectId) });
      invalidate();
    },
  });

  return {
    projectsQuery,
    addProject,
    updateProject,
    deleteProject,
    addTask,
    updateTask,
    deleteTask,
  };
}

