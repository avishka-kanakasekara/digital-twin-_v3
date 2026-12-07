import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../components/ui/Toast';
import { ErrorState } from '../../../components/ui/ErrorState';
import { GoalSection } from '../career/GoalSection';
import { RoadmapSection } from '../career/RoadmapSection';
import type { CoachPlan } from '../../../lib/api/career';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

const basePlan: CoachPlan = {
  employee: { id: 'emp-1', name: 'Alex Carter', role: 'Engineer', department: 'Engineering' },
  role_options: ['Cloud Architect', 'Staff Engineer'],
  goal: {
    id: 'g-1',
    target_role: 'Cloud Architect',
    family: 'cloud',
    timeline: '12 months',
    visible_to_manager: false,
  },
  settings: { hours_per_week: 5, target_date: '2027-06-01', target_months: 12, started_at: '2026-12-01' },
  readiness: { pct: 60, start_pct: 50, met: 2, total: 4 },
  milestones: [
    {
      skill: 'Terraform',
      requirement: 'Terraform',
      gap_id: 'gap-tf',
      category: 'DevOps',
      why: 'IaC standard',
      start_level: 4,
      current: 4,
      required: 8,
      met: false,
      status: 'in_progress',
      due: '2027-02-01',
      learning: {
        plan_id: null,
        plan_status: null,
        progress_pct: 0,
        courses: [],
        suggested_courses: [],
        course_count: 0,
        learning_target: 8,
      },
      phases: [
        {
          id: 'step-apply-1',
          phase: 'apply',
          title: 'Build VPC Terraform module',
          detail: 'Provision VPC and attach state evidence',
          status: 'upcoming',
          progress_pct: 0,
          hours: 8,
          hours_remaining: 8,
          due: '2027-01-15',
          evidence: [],
        },
      ],
    },
  ],
};

describe('Career Coach Components', () => {
  it('submits GoalSection form with target role and visibility', async () => {
    const onSetGoal = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <GoalSection
        employeeId="emp-1"
        plan={{ ...basePlan, goal: null }}
        roleLibrary={[]}
        busy={false}
        onSetGoal={onSetGoal}
        onAbandonGoal={vi.fn()}
        onToggleVisibility={vi.fn()}
      />
    );

    const input = screen.getByLabelText(/target role/i);
    fireEvent.change(input, { target: { value: 'Principal Engineer' } });
    fireEvent.click(screen.getByRole('button', { name: /create career plan/i }));

    await waitFor(() => {
      expect(onSetGoal).toHaveBeenCalledWith(
        expect.objectContaining({
          target_role: 'Principal Engineer',
          visible_to_manager: false,
        })
      );
    });
  });

  it('submits roadmap evidence from RoadmapSection', async () => {
    const onSubmitEvidence = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <RoadmapSection
        employeeId="emp-1"
        plan={basePlan}
        busy={false}
        onSubmitEvidence={onSubmitEvidence}
        onReopenStep={vi.fn()}
        onRescheduleStep={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /submit evidence/i }));
    const textarea = screen.getByPlaceholderText(/describe what you built/i);
    fireEvent.change(textarea, {
      target: { value: 'Implemented reusable VPC module with automated plan checks.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /complete milestone/i }));

    await waitFor(() => {
      expect(onSubmitEvidence).toHaveBeenCalledWith(
        'step-apply-1',
        'Implemented reusable VPC module with automated plan checks.',
        null
      );
    });
  });

  it('renders ErrorState with retry callback', () => {
    const retry = vi.fn();
    renderWithProviders(
      <ErrorState
        title="Unable to load career plan"
        message="Backend unreachable"
        onRetry={retry}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Backend unreachable');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
