import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../components/ui/Toast';
import { ErrorState } from '../../../components/ui/ErrorState';
import { TwinCommandCenter } from '../components/twin/TwinCommandCenter';
import { SkillsIntelligence } from '../components/twin/SkillsIntelligence';
import type { TwinBundle } from '../../../lib/api/twin';
import * as api from '../../../lib/api';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

const mockBundle: TwinBundle = {
  employee_id: 'emp-1',
  generated_at: '2026-12-07T00:00:00Z',
  viewer_role: 'self',
  profile: {
    status: 'ok',
    error: null,
    data: {
      id: 'emp-1',
      employee_code: 'E001',
      full_name: 'Alex Carter',
      initials: 'AC',
      email: 'alex@company.com',
      department: 'Engineering',
      role: 'Platform Engineer',
      team: 'Core',
      location: 'Colombo',
      employment_status: 'Active',
      profile_completeness: 85,
      ai_confidence: 80,
      created_at: '',
      updated_at: '',
    },
  },
  health: {
    status: 'ok',
    error: null,
    data: {
      score: 78,
      coverage_score: 32,
      evidence_quality_score: 20,
      freshness_score: 26,
      verified_skills_count: 4,
      total_skills_count: 6,
      evidence_backed_skills_count: 5,
      profile_completeness: 85,
      quality_label: 'Good',
      what_to_add_next: ['Verify 2 pending document skills'],
    },
  },
  skills_summary: {
    status: 'ok',
    error: null,
    data: { total: 6, verified: 4, pending_review: 2, avg_proficiency: 7.2, top_skills: [] },
  },
  projects_summary: {
    status: 'ok',
    error: null,
    data: { total: 3, active: 2, completed: 1, recent: [] },
  },
  career: {
    status: 'ok',
    error: null,
    data: {
      has_goal: true,
      target_role: 'Staff Architect',
      timeline: '12 months',
      readiness_score: 72,
      top_gap: { skill: 'Kubernetes', gap: 2, current_level: 6, target_level: 8, priority: 'high' },
      next_action: { title: 'Close Kubernetes gap', xp_reward: 75 },
      open_steps: 3,
    },
  },
  learning: {
    status: 'error',
    error: 'Learning service unavailable',
    data: null,
  },
  gamification: {
    status: 'ok',
    error: null,
    data: {
      level: 4,
      xp: 1450,
      next_level_xp: 2000,
      total_xp_earned: 1450,
      title: 'Rising Star',
      streak_days: 5,
      company_rank: 3,
      rank_pct: 15,
      checked_in_today: false,
    },
  },
  social: {
    status: 'ok',
    error: null,
    data: { received: 2, given: 1, latest_from: 'Maya' },
  },
  weekly_focus: {
    status: 'ok',
    error: null,
    data: [
      {
        id: 'close-gap',
        hub: 'learning',
        href: '/learning-hub?skill=Kubernetes',
        title: 'Close Kubernetes gap',
        detail: '6 → 8',
        cta: 'Open Learning Hub',
        priority: 'high',
        done: false,
      },
    ],
  },
  timeline: {
    status: 'ok',
    error: null,
    data: [
      {
        id: 't1',
        event_type: 'xp.awarded',
        title: 'Completed project migration',
        detail: 'projects',
        module: 'projects',
        xp_delta: 80,
        created_at: new Date().toISOString(),
      },
    ],
  },
  data_quality: {
    degraded_blocks: ['learning'],
    is_partial: true,
  },
};

describe('Personal Dashboard Twin Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Home with health breakdown, partial error banner, and timeline', () => {
    const onRetry = vi.fn();
    const onNavigateTab = vi.fn();
    renderWithProviders(
      <TwinCommandCenter
        employeeId="emp-1"
        bundle={mockBundle}
        onRetry={onRetry}
        onNavigateTab={onNavigateTab}
      />
    );

    expect(screen.getByText('Twin Health')).toBeInTheDocument();
    expect(screen.getByText('78%')).toBeInTheDocument();
    expect(screen.getByText(/Some twin blocks returned errors \(learning\)/i)).toBeInTheDocument();
    expect(screen.getByText('Learning service unavailable')).toBeInTheDocument();
    expect(screen.getByText('72%')).toBeInTheDocument();
    expect(screen.getByText('Completed project migration')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders ErrorState with retry button when API is down', () => {
    const retry = vi.fn();
    renderWithProviders(
      <ErrorState
        title="Unable to load live twin data"
        message="Network connection refused"
        onRetry={retry}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Network connection refused');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders AI-proposed skills review queue and approves a proposal', async () => {
    vi.spyOn(api.skillsAPI, 'list').mockResolvedValue([
      {
        id: 'sk-pending',
        employee_id: 'emp-1',
        name: 'Terraform',
        category: 'Cloud & DevOps',
        proficiency: 7,
        trend: 'stable',
        ai_confidence: 88,
        verified: false,
        source: 'document',
      },
      {
        id: 'sk-verified',
        employee_id: 'emp-1',
        name: 'Python',
        category: 'Technical',
        proficiency: 9,
        trend: 'up',
        ai_confidence: 95,
        verified: true,
        source: 'assessment',
      },
    ]);
    vi.spyOn(api.skillsAPI, 'history').mockResolvedValue([]);
    vi.spyOn(api.employeeAPI, 'getCertifications').mockResolvedValue([]);
    const approveSpy = vi
      .spyOn(api.skillsAPI, 'approveProposal')
      .mockResolvedValue({ status: 'approved' });

    renderWithProviders(<SkillsIntelligence employeeId="emp-1" />);

    await waitFor(() => {
      expect(screen.getByText(/AI-Proposed Skills Review Queue \(1\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Terraform')).toBeInTheDocument();
    expect(screen.getByText('9/10')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith('emp-1', 'sk-pending', 7);
    });
  });
});
