import React, { useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListTodo,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { employeeAPI } from '../../../../lib/api';
import { useProjects } from '../../../../hooks/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { EmptyState } from '../../../../components/ui/EmptyState';

interface ProjectRecord {
  id: string;
  name: string;
  role?: string;
  status?: string;
  progress?: number;
  description?: string;
  technologies?: string[];
  contribution_log?: string;
  updated_at?: string;
}

interface TaskRecord {
  id: string;
  title: string;
  status?: string;
  completed?: boolean;
}

interface ProjectsIntelligenceProps {
  employeeId: string;
}

export const ProjectsIntelligence: React.FC<ProjectsIntelligenceProps> = ({ employeeId }) => {
  const toast = useToast();
  const {
    projectsQuery,
    addProject,
    updateProject,
    deleteProject,
    addTask,
    updateTask,
    deleteTask,
  } = useProjects(employeeId);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [description, setDescription] = useState('');
  const [techs, setTechs] = useState('');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [tasksMap, setTasksMap] = useState<Record<string, TaskRecord[]>>({});
  const [loadingTasksId, setLoadingTasksId] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await addProject.mutateAsync({
        name: name.trim(),
        role: role.trim() || 'Contributor',
        description: description.trim(),
        status: 'In Progress',
        progress: 10,
        technologies: techs
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setName('');
      setRole('');
      setDescription('');
      setTechs('');
      setShowCreate(false);
      toast.success('Project created', 'Project added to your Digital Twin.');
    } catch (err) {
      toast.error('Failed to create project', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleToggleComplete = async (proj: ProjectRecord) => {
    const isCompleted = (proj.status || '').toLowerCase() === 'completed';
    const nextStatus = isCompleted ? 'In Progress' : 'Completed';
    const nextProgress = isCompleted ? 50 : 100;
    try {
      await updateProject.mutateAsync({
        projectId: proj.id,
        data: { status: nextStatus, progress: nextProgress },
      });
      toast.success(
        isCompleted ? 'Project reopened' : 'Project completed (+80 XP)',
        isCompleted ? `${proj.name} moved back to Active.` : `${proj.name} marked complete and synced to XP & timeline.`
      );
    } catch (err) {
      toast.error('Failed to update project', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleDeleteProject = async (proj: ProjectRecord) => {
    try {
      await deleteProject.mutateAsync(proj.id);
      toast.info('Project deleted', `${proj.name} removed.`);
    } catch (err) {
      toast.error('Failed to delete project', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const toggleExpandTasks = async (projectId: string) => {
    if (expandedId === projectId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(projectId);
    setLoadingTasksId(projectId);
    try {
      const list = (await employeeAPI.getTasks(employeeId, projectId)) as TaskRecord[];
      setTasksMap((prev) => ({ ...prev, [projectId]: list }));
    } catch (err) {
      toast.error('Could not load tasks', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setLoadingTasksId(null);
    }
  };

  const handleAddTask = async (projectId: string) => {
    if (!newTaskTitle.trim()) return;
    try {
      await addTask.mutateAsync({
        projectId,
        data: { title: newTaskTitle.trim(), status: 'pending' },
      });
      setNewTaskTitle('');
      const refreshed = (await employeeAPI.getTasks(employeeId, projectId)) as TaskRecord[];
      setTasksMap((prev) => ({ ...prev, [projectId]: refreshed }));
      toast.success('Task added');
    } catch (err) {
      toast.error('Failed to add task', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleToggleTask = async (projectId: string, task: TaskRecord) => {
    const done = task.completed || (task.status || '').toLowerCase() === 'completed';
    try {
      await updateTask.mutateAsync({
        projectId,
        taskId: task.id,
        data: { status: done ? 'pending' : 'completed', completed: !done },
      });
      const refreshed = (await employeeAPI.getTasks(employeeId, projectId)) as TaskRecord[];
      setTasksMap((prev) => ({ ...prev, [projectId]: refreshed }));
    } catch (err) {
      toast.error('Failed to update task', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleDeleteTask = async (projectId: string, taskId: string) => {
    try {
      await deleteTask.mutateAsync({ projectId, taskId });
      const refreshed = (await employeeAPI.getTasks(employeeId, projectId)) as TaskRecord[];
      setTasksMap((prev) => ({ ...prev, [projectId]: refreshed }));
    } catch (err) {
      toast.error('Failed to delete task', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  if (projectsQuery.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-28 rounded-2xl bg-slate-200/70 animate-pulse" />
        <div className="h-44 rounded-2xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  if (projectsQuery.isError) {
    return (
      <ErrorState
        title="Could not load projects"
        message={projectsQuery.error instanceof Error ? projectsQuery.error.message : 'Request failed.'}
        onRetry={() => projectsQuery.refetch()}
      />
    );
  }

  const current = (projectsQuery.data?.current ?? []) as ProjectRecord[];
  const completed = (projectsQuery.data?.completed ?? []) as ProjectRecord[];
  const allProjects = [...current, ...completed];

  return (
    <SectionCard
      title={`Projects (${allProjects.length})`}
      subtitle="Active deliverables, tasks, linked skills, and completion XP"
      icon={<Briefcase size={18} />}
      action={
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
        >
          <Plus size={13} /> New project
        </button>
      }
    >
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="mb-5 rounded-xl border border-blue-200 bg-blue-50/40 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Project name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Zero-Downtime Kafka Migration"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Your role</span>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Tech Lead"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700">Linked skills (comma-separated)</span>
            <input
              type="text"
              value={techs}
              onChange={(e) => setTechs(e.target.value)}
              placeholder="Kafka, Kubernetes, Python"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700">Contribution / Description</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addProject.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
            >
              {addProject.isPending && <Loader2 size={13} className="animate-spin" />}
              Create Project
            </button>
          </div>
        </form>
      )}

      {allProjects.length === 0 ? (
        <EmptyState
          icon={<Briefcase size={28} />}
          title="No projects yet"
          description="Create a project to track tasks, link skills, and earn XP upon completion."
        />
      ) : (
        <div className="space-y-3">
          {allProjects.map((proj) => {
            const isDone = (proj.status || '').toLowerCase() === 'completed';
            const isExpanded = expandedId === proj.id;
            const tasks = tasksMap[proj.id] ?? [];
            const progress = Math.max(0, Math.min(100, Number(proj.progress ?? (isDone ? 100 : 0))));

            return (
              <div key={proj.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900">{proj.name}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          isDone
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {proj.status || 'Active'}
                      </span>
                      {proj.role && (
                        <span className="text-xs text-slate-500">· {proj.role}</span>
                      )}
                    </div>
                    {proj.description && (
                      <p className="text-xs text-slate-600 mt-1">{proj.description}</p>
                    )}
                    {(proj.technologies ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {proj.technologies!.map((tech) => (
                          <span
                            key={tech}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(proj)}
                      disabled={updateProject.isPending}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                        isDone
                          ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      <CheckCircle2 size={13} />
                      {isDone ? 'Reopen' : 'Complete (+80 XP)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpandTasks(proj.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ListTodo size={13} />
                      Tasks
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${proj.name}`}
                      onClick={() => handleDeleteProject(proj)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isDone ? 'bg-emerald-600' : 'bg-blue-600'}`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <span className="font-semibold w-9 text-right">{progress}%</span>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    {loadingTasksId === proj.id ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Loader2 size={13} className="animate-spin" /> Loading tasks…
                      </div>
                    ) : (
                      <>
                        {tasks.length === 0 ? (
                          <p className="text-xs text-slate-500">No tasks yet for this project.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {tasks.map((task) => {
                              const done =
                                task.completed || (task.status || '').toLowerCase() === 'completed';
                              return (
                                <li
                                  key={task.id}
                                  className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5"
                                >
                                  <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={done}
                                      onChange={() => handleToggleTask(proj.id, task)}
                                    />
                                    <span className={done ? 'line-through text-slate-400' : 'text-slate-800'}>
                                      {task.title}
                                    </span>
                                  </label>
                                  <button
                                    type="button"
                                    aria-label={`Delete task ${task.title}`}
                                    onClick={() => handleDeleteTask(proj.id, task.id)}
                                    className="text-slate-400 hover:text-red-600 p-1"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newTaskTitle}
                            onChange={(e) => setNewTaskTitle(e.target.value)}
                            placeholder="Add a task..."
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddTask(proj.id)}
                            disabled={addTask.isPending}
                            className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                          >
                            Add
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
