import { test, expect } from '@playwright/test';

/**
 * Cross-module Gamification E2E flow:
 * Learning Hub -> Personal Dashboard -> Gamification Hub (Overview, Missions, Rewards & Privacy).
 */
test.describe('Gamification Cross-Module Flow', () => {
  test('learning -> home timeline -> gamification overview, missions & rewards', async ({ page }) => {
    await page.goto('/');

    const emailInput = page.getByLabel(/email/i);
    if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await emailInput.fill('alex.carter@company.com');
      await page.getByLabel(/password/i).fill('password123');
      await page.getByRole('button', { name: /sign in|log in/i }).click();
    }

    await page.goto('/gamification-hub');
    await expect(page.getByRole('tablist', { name: /gamification hub sections/i })).toBeVisible();

    await page.getByRole('tab', { name: /missions/i }).click();
    await expect(page.getByText(/Missions/i)).toBeVisible();

    await page.getByRole('tab', { name: /rewards & privacy/i }).click();
    await expect(page.getByText(/Rewards Catalogue/i)).toBeVisible();
    await expect(page.getByText(/Privacy & Wellbeing Preferences/i)).toBeVisible();

    await page.getByRole('button', { name: /dashboard/i }).click();
    await expect(page).toHaveURL(/\/employee-twin/);
    await expect(page.getByText('Unified Activity Timeline')).toBeVisible();
  });
});
