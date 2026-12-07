import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../components/ui/Toast';
import { ErrorState } from '../../../components/ui/ErrorState';
import { OverviewSection } from '../gamification/OverviewSection';
import { ChallengesSection } from '../gamification/ChallengesSection';
import { ReviewSection } from '../gamification/ReviewSection';
import { RewardsPrivacySection } from '../gamification/RewardsPrivacySection';
import { gamificationAPI, type GamificationProfile } from '../../../lib/api/gamification';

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

const sampleProfile: GamificationProfile = {
  id: 'prof-1',
  employee_id: 'emp-1',
  level: 3,
  xp: 1400,
  next_level_xp: 1520,
  total_xp_earned: 1400,
  points_balance: 600,
  streak_days: 4,
  longest_streak: 7,
  streak_freezes: 1,
  company_rank: 5,
  total_players: 20,
  title: 'Newcomer',
};

describe('Gamification Hub Components', () => {
  it('renders OverviewSection and triggers daily check-in', async () => {
    const onDailyCheckin = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <OverviewSection
        profile={sampleProfile}
        missions={[]}
        ledger={[]}
        achievements={[]}
        checkingIn={false}
        onDailyCheckin={onDailyCheckin}
        onNavigateTab={vi.fn()}
      />
    );

    expect(screen.getByText('Lv. 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /daily check-in/i }));
    await waitFor(() => expect(onDailyCheckin).toHaveBeenCalledTimes(1));
  });

  it('shows hint XP penalty confirmation in ChallengesSection', async () => {
    vi.spyOn(gamificationAPI, 'getChallengeDetail').mockResolvedValue({
      challenge: {
        id: 'ch-1',
        title: 'API Hardening',
        description: 'Secure endpoints',
        xp_reward: 200,
        difficulty: 'Medium',
        type: 'weekly',
        category: 'Security',
        color: '#2563eb',
        is_active: true,
      },
      steps: [
        {
          id: 'st-1',
          challenge_id: 'ch-1',
          step_order: 1,
          title: 'Add rate limit',
          instructions: 'Configure middleware',
          submission_type: 'text',
          evaluation_rubric: 'Must enforce 60 req/min',
          xp_value: 200,
          status: 'not_started',
        },
      ],
      progress: 0,
      completed: false,
    });
    vi.spyOn(gamificationAPI, 'getHint').mockResolvedValue({
      hint: 'Use SlowAPI or a token bucket.',
      hint_level: 1,
      xp_penalty: 20,
    });

    renderWithProviders(
      <ChallengesSection
        employeeId="emp-1"
        challenges={[
          {
            id: 'ch-1',
            title: 'API Hardening',
            description: 'Secure endpoints',
            xp_reward: 200,
            difficulty: 'Medium',
            type: 'weekly',
            category: 'Security',
            color: '#2563eb',
            is_active: true,
          },
        ]}
        onRefresh={vi.fn().mockResolvedValue(undefined)}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /open/i }));
    await waitFor(() => expect(screen.getByText(/Add rate limit/)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /use hint/i }));
    expect(screen.getByText(/reduces step bonus xp/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /confirm hint/i }));
    await waitFor(() => expect(screen.getByText(/Use SlowAPI or a token bucket/)).toBeInTheDocument());
  });

  it('approves submission in ReviewSection', async () => {
    const onReview = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <ReviewSection
        reviews={[
          {
            id: 'sub-1',
            employee_id: 'emp-2',
            challenge_id: 'ch-1',
            step_id: 'st-1',
            content: 'PR link attached',
            submitted_at: '2026-12-07T00:00:00Z',
            status: 'manual_review',
            employees: { full_name: 'Jordan' },
            challenge_steps: { title: 'Add rate limit', xp_value: 200 },
            challenges: { title: 'API Hardening' },
          },
        ]}
        verifications={[]}
        busy={false}
        onReviewSubmission={onReview}
        onVerifyChallenge={vi.fn().mockResolvedValue(undefined)}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    await waitFor(() =>
      expect(onReview).toHaveBeenCalledWith(expect.objectContaining({ submissionId: 'sub-1', approve: true }))
    );
  });

  it('handles insufficient points, reward claim confirmation, and leaderboard opt-out', async () => {
    const onClaim = vi.fn().mockResolvedValue(undefined);
    const onPrivacy = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(
      <RewardsPrivacySection
        pointsBalance={400}
        rewards={[
          { id: 'r1', name: 'Sticker Pack', cost: 200, emoji: '🎨', category: 'Swag', available: true, stock_remaining: 5 },
          { id: 'r2', name: 'Conference Pass', cost: 2000, emoji: '🎟️', category: 'Learning', available: true, stock_remaining: 2 },
        ]}
        claimedIds={[]}
        claiming={false}
        privacy={{
          employee_id: 'emp-1',
          leaderboard_opt_in: true,
          anonymous_display: false,
          hide_my_rank: false,
          mute_celebrations: false,
          weekly_summary_enabled: true,
        }}
        savingPrivacy={false}
        onClaimReward={onClaim}
        onUpdatePrivacy={onPrivacy}
      />
    );

    expect(screen.getByRole('button', { name: /need 1,600 more pts/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /claim reward/i }));
    expect(screen.getByText(/Confirm Reward Claim/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /confirm claim/i }));
    await waitFor(() => expect(onClaim).toHaveBeenCalledWith('r1'));

    const optInCheckbox = screen.getByLabelText(/participate in leaderboards/i);
    fireEvent.click(optInCheckbox);
    await waitFor(() => expect(onPrivacy).toHaveBeenCalledWith({ leaderboard_opt_in: false }));
  });

  it('renders ErrorState and calls retry', () => {
    const onRetry = vi.fn();
    renderWithProviders(
      <ErrorState title="Unable to load Gamification Hub" message="Timeout" onRetry={onRetry} />
    );
    fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
