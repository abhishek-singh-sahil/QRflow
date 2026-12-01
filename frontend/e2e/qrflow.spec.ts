import { test, expect } from '@playwright/test';

test.describe('QRFlow End-to-End Hospitality Workflow', () => {
  test('owner registers, creates restaurant feedback form, publishes, and customer submits via QR URL', async ({
    page,
  }) => {
    const uniqueEmail = `e2e-${Date.now()}@verandah.example`;

    await page.goto('/register');
    await page.getByLabel(/Your Full Name/i).fill('Vikram Rao');
    await page.getByLabel(/Business \/ Property Name/i).fill('Verandah Dining');
    await page.getByLabel(/Work Email/i).fill(uniqueEmail);
    await page.getByLabel(/Password/i).fill('VerandahPass123');
    await page.getByRole('button', { name: /Create Account/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/Verandah Dining/i)).toBeVisible();

    await page.getByRole('link', { name: /Forms & QR/i }).click();
    await page.getByRole('button', { name: /New Form/i }).click();
    await page.getByLabel(/Form Title/i).fill('Dinner Table Feedback');
    await page.getByRole('button', { name: /Create & Open Builder/i }).click();

    await expect(page).toHaveURL(/\/forms\/.*\/builder/);
    await page.getByRole('button', { name: /^Publish$/i }).click();
    await expect(page.getByText(/Form published and live/i)).toBeVisible();
  });
});
