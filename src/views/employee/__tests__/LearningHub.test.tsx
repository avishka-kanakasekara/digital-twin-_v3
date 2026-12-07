import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../components/ui/Toast';
import { ErrorState } from '../../../components/ui/ErrorState';
import { GapsSection } from '../learning/GapsSection';
import { AssessmentsSection } from '../learning/AssessmentsSection';
import {
  learningRecommendationAPI,
  type LearningAssessment,
  type LearningCourse,
  type LearningPlan,
  type LearningSkillGap,
} from '../../../lib/api/learning';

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

const sampleGap: LearningSkillGap = {
  source_gap_reference: 'gap-mlops-1',
  skill: 'MLOps',
  current_level: 2,
  required_level: 7,
  gap_levels: 5,
  gap_score: 0.71,
  priority_score: 0.85,
  priority_label: 'High',
  source_type: 'career_goal',
  strategic: true,
  mandatory: false,
  matching_courses: 1,
  why: 'Required for Senior ML Engineer',
};

const sampleCourse: LearningCourse = {
  id: 'crs-1',
  course_title: 'MLOps Foundations',
  provider: 'Internal Academy',
  modality: 'Self-Paced',
  duration_hours: 6,
  cost_lkr: 0,
  difficulty_level: 'Intermediate',
  is_mandatory: false,
  strategic_priority_flag: true,
  has_assessment: true,
  catalogue_status: 'Active',
  skills: [{ skill_name: 'MLOps', level_delivered: 4 }],
};

const samplePlan: LearningPlan = {
  id: 'plan-1',
  employee_id: 'emp-1',
  title: 'MLOps Upskilling Plan',
  source_gap_reference: 'gap-mlops-1',
  target_skill_ids: ['MLOps'],
  plan_status: 'Active',
  target_completion_date: '2027-01-31',
  total_estimated_hours: 6,
  priority_score: 0.85,
  progress_pct: 100,
  estimated_weeks: 1,
  items: [
    {
      id: 'item-1',
      course_id: 'crs-1',
      course_title: 'MLOps Foundations',
      sequence_order: 1,
      skill_gap_score: 0.71,
      expected_proficiency_gain: 2,
      status: 'Completed',
      duration_hours: 6,
      has_assessment: true,
    },
  ],
};

const failedAssessment: LearningAssessment = {
  id: 'asm-fail-1',
  learning_plan_item_id: 'item-1',
  skill_name: 'MLOps',
  proficiency_before: 2,
  proficiency_after: null,
  assessment_score_pct: 90,
  passed: true,
  sfa_sync_status: 'Failed',
  proficiency_verified_flag: false,
  assessment_date: '2026-12-07T01:00:00Z',
};

describe('Learning Hub Components', () => {
  it('renders skill gaps and triggers plan generation', async () => {
    const onGeneratePlan = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <GapsSection
        gaps={[sampleGap]}
        courses={[sampleCourse]}
        busyGapRef={null}
        onGeneratePlan={onGeneratePlan}
      />
    );

    expect(screen.getByText('MLOps')).toBeInTheDocument();
    const generateBtn = screen.getByRole('button', { name: /generate plan/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(onGeneratePlan).toHaveBeenCalledWith('gap-mlops-1', ['crs-1']);
    });
  });

  it('opens assessment quiz, submits answers, and retries failed sync', async () => {
    const onSubmitAssessment = vi.fn().mockResolvedValue(undefined);
    const onSync = vi.fn().mockResolvedValue(undefined);
    const onRetrySync = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(learningRecommendationAPI, 'questions').mockResolvedValue({
      questions: [
        { id: 'q1', prompt: 'What is CI/CD for ML?', options: ['Option A', 'Option B'] },
      ],
    });

    renderWithProviders(
      <AssessmentsSection
        plans={[samplePlan]}
        assessments={[failedAssessment]}
        closures={[]}
        busyId={null}
        onSubmitAssessment={onSubmitAssessment}
        onSync={onSync}
        onRetrySync={onRetrySync}
      />
    );

    // Retry failed sync button
    const retrySyncBtn = screen.getByRole('button', { name: /retry sync/i });
    fireEvent.click(retrySyncBtn);
    await waitFor(() => {
      expect(onRetrySync).toHaveBeenCalledWith('asm-fail-1');
    });

    // Open quiz and submit
    const quizBtn = screen.getByRole('button', { name: /take assessment|take quiz|retake/i });
    fireEvent.click(quizBtn);
    await waitFor(() => {
      expect(screen.getByText(/What is CI\/CD for ML\?/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /submit/i }));
    await waitFor(() => {
      expect(onSubmitAssessment).toHaveBeenCalledWith('item-1', [0]);
    });
  });

  it('renders ErrorState and triggers retry callback', () => {
    const onRetry = vi.fn();
    renderWithProviders(
      <ErrorState
        title="Unable to load Learning Hub"
        message="Backend unreachable"
        onRetry={onRetry}
      />
    );

    expect(screen.getByText('Unable to load Learning Hub')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
