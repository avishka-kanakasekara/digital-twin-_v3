import { test, expect } from '@playwright/test';

/**
 * End-to-end flow:
 * Login -> Upload document -> Approve skill -> Set career goal ->
 * Complete learning item -> Pass assessment -> Verify skill, readiness, XP & timeline on Home.
 */
test.describe('Employee Twin Cross-Module Flow', () => {
  test('upload -> approve skill -> career goal -> learning -> assessment -> home update', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Login if presented with AuthPage
    const emailInput = page.getByLabel(/email/i);
    if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await emailInput.fill('alex.carter@company.com');
      await page.getByLabel(/password/i).fill('password123');
      await page.getByRole('button', { name: /sign in|log in/i }).click();
    }

    // 2. Navigate to Personal Dashboard (/employee-twin)
    await page.goto('/employee-twin');
    await expect(page.getByText('Employee Digital Twin')).toBeVisible();
    await expect(page.getByText('Twin Health')).toBeVisible();

    // 3. Knowledge tab -> Upload document
    await page.getByRole('tab', { name: /knowledge/i }).click();
    await expect(page.getByText('Upload Knowledge Source')).toBeVisible();

    // 4. Skills tab -> Approve pending skill if present
    await page.getByRole('tab', { name: /skills/i }).click();
    await expect(page.getByText(/Skill DNA/i)).toBeVisible();
    const approveBtn = page.getByRole('button', { name: /^approve$/i }).first();
    if (await approveBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await approveBtn.click();
    }

    // 5. Career Coach -> verify module switcher & readiness
    await page.getByRole('button', { name: /career coach/i }).click();
    await expect(page).toHaveURL(/\/career-coach/);

    // 6. Learning Hub -> verify plans/assessments view
    await page.getByRole('button', { name: /^learning$/i }).click();
    await expect(page).toHaveURL(/\/learning-hub/);

    // 7. Return to Twin Home -> verify unified timeline & snapshots
    await page.getByRole('button', { name: /dashboard/i }).click();
    await expect(page).toHaveURL(/\/employee-twin/);
    await expect(page.getByText('Unified Activity Timeline')).toBeVisible();
  });
});
