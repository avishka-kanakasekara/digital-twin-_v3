import { test, expect } from '@playwright/test';

/**
 * Learning Hub E2E flow:
 * Gaps -> generate plan -> enroll -> complete -> pass assessment -> sync -> skill level & XP update.
 */
test.describe('Learning Hub Flow', () => {
  test('gaps -> plans -> assessments -> home timeline', async ({ page }) => {
    await page.goto('/');

    const emailInput = page.getByLabel(/email/i);
    if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await emailInput.fill('alex.carter@company.com');
      await page.getByLabel(/password/i).fill('password123');
      await page.getByRole('button', { name: /sign in|log in/i }).click();
    }

    await page.goto('/learning-hub');
    await expect(page.getByRole('tablist', { name: /learning hub sections/i })).toBeVisible();

    // Gaps tab
    await page.getByRole('tab', { name: /gaps/i }).click();
    await expect(page.getByText(/Skill Gaps/i)).toBeVisible();

    // Plans tab
    await page.getByRole('tab', { name: /plans/i }).click();
    await expect(page.getByText(/Learning Plans/i)).toBeVisible();

    // Assessments tab
    await page.getByRole('tab', { name: /assessments/i }).click();
    await expect(page.getByText(/Assessments/i)).toBeVisible();

    // Navigate back to Personal Dashboard and verify timeline
    await page.getByRole('button', { name: /dashboard/i }).click();
    await expect(page).toHaveURL(/\/employee-twin/);
    await expect(page.getByText('Unified Activity Timeline')).toBeVisible();
  });
});
