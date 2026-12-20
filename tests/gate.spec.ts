import { expect, test } from '@playwright/test';

test('staff can log in, monitor, enroll, and process a gate scan', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Sign In', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Admin', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Monitoring', exact: true })).toBeVisible();
  await expect(page.getByText('Inside Campus', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/monitoring.png', fullPage: true });

  await page.getByRole('button', { name: 'Enrollment', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Add Person', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/enrollment.png', fullPage: true });

  await page.getByRole('button', { name: 'Gate Terminal', exact: true }).click();
  await page.getByPlaceholder('Credential value').fill('2302510');
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  await expect(page.getByText('Marc Gian R. Reantaso')).toBeVisible();
  await page.screenshot({ path: 'test-results/terminal-face.png', fullPage: true });

  await page.getByRole('button', { name: 'Match', exact: true }).click();
  await page.getByRole('button', { name: 'Verify Face', exact: true }).click();
  await expect(page.getByText('GRANTED', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/terminal-granted.png', fullPage: true });
});
