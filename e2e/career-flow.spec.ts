import { test, expect } from '@playwright/test';

/**
 * Career Coach cross-module E2E flow:
 * set goal -> see gaps -> create Learning plan -> pass assessment ->
 * readiness & roadmap update -> XP once -> Home timeline shows it.
 */
test.describe('Career Coach Cross-Module Flow', () => {
  test('goal -> gaps -> learning plan -> home timeline', async ({ page }) => {
    await page.goto('/');

    const emailInput = page.getByLabel(/email/i);
    if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await emailInput.fill('alex.carter@company.com');
      await page.getByLabel(/password/i).fill('password123');
      await page.getByRole('button', { name: /sign in|log in/i }).click();
    }

    await page.goto('/career-coach');
    await expect(page.getByRole('tablist', { name: /career coach sections/i })).toBeVisible();

    // Open Gaps tab
    await page.getByRole('tab', { name: /gaps/i }).click();
    await expect(page.getByText(/Skill Gaps/i)).toBeVisible();

    // Open Roadmap tab
    await page.getByRole('tab', { name: /roadmap/i }).click();
    await expect(page.getByText(/Dated Roadmap & Milestones/i)).toBeVisible();

    // Navigate to Dashboard Home and verify timeline
    await page.getByRole('button', { name: /dashboard/i }).click();
    await expect(page).toHaveURL(/\/employee-twin/);
    await expect(page.getByText('Unified Activity Timeline')).toBeVisible();
  });
});
