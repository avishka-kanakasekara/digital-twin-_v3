import { fetchAPI, buildQueryString } from './client';
import type { Skill } from './employee';

export type SkillSource =
  | 'document'
  | 'assessment'
  | 'manager'
  | 'milestone_evidence'
  | 'challenge'
  | 'peer'
  | 'manual';

export interface SkillHistoryEntry {
  id: string;
  skill_id: string;
  employee_id: string;
  skill_name: string;
  previous_proficiency: number | null;
  new_proficiency: number;
  source: SkillSource | string;
  evidence_id?: string | null;
  actor_id?: string | null;
  actor_name?: string | null;
  note?: string | null;
  created_at: string;
}

export interface SkillUpsertInput {
  name: string;
  category?: string;
  proficiency: number; // 1-10
  confidence?: number;
  source?: SkillSource;
  evidence_id?: string | null;
  verified?: boolean;
  note?: string;
}

export interface PendingSkillProposal {
  id: string;
  skill_name: string;
  category?: string;
  proficiency: number; // 1-10
  confidence?: number;
  source_id?: string;
  source_name?: string;
  reasoning?: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at?: string;
}

export const skillsAPI = {
  list: (employeeId: string) =>
    fetchAPI<Skill[]>(`/api/employees/${employeeId}/skills`),

  listGrouped: (employeeId: string) =>
    fetchAPI<Record<string, Skill[]>>(`/api/employees/${employeeId}/skills-grouped`),

  upsert: (employeeId: string, data: SkillUpsertInput) =>
    fetchAPI<Skill>(`/api/employees/${employeeId}/skills`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (employeeId: string, skillId: string, data: Partial<SkillUpsertInput>) =>
    fetchAPI<Skill>(`/api/employees/${employeeId}/skills/${skillId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  remove: (employeeId: string, skillId: string) =>
    fetchAPI<void>(`/api/employees/${employeeId}/skills/${skillId}`, {
      method: 'DELETE',
    }),

  history: (employeeId: string, skillId?: string) =>
    fetchAPI<SkillHistoryEntry[]>(
      `/api/employees/${employeeId}/skills/history${buildQueryString({ skill_id: skillId })}`
    ),

  endorse: (employeeId: string, skillId: string, note?: string) =>
    fetchAPI<Skill>(`/api/employees/${employeeId}/skills/${skillId}/endorse`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  approveProposal: (employeeId: string, proposalId: string, proficiency?: number) =>
    fetchAPI<{ status: string; skill?: Skill }>(
      `/api/employees/${employeeId}/skills/proposals/${proposalId}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ proficiency }),
      }
    ),

  rejectProposal: (employeeId: string, proposalId: string) =>
    fetchAPI<{ status: string }>(
      `/api/employees/${employeeId}/skills/proposals/${proposalId}/reject`,
      {
        method: 'POST',
      }
    ),
};

