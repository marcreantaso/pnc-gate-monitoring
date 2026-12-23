import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

// Verifies enrollment with the camera of the device the browser runs on
// (mobile viewport: the full-screen scanner). Requires a Y4M video
// containing a face for Chrome's fake capture device:
//   $env:FAKE_FACE_VIDEO = 'C:\path\to\face.y4m'
// Without it the test is skipped (the flow still needs a real face to
// pass the quality gates).
const fakeVideo = process.env.FAKE_FACE_VIDEO;

function adminCredentials(): { displayId: string; password: string } {
  const env = readFileSync(join(__dirname, '..', 'gate-backend', '.env'), 'utf8');
  const read = (key: string): string =>
    (env.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1] ?? '').trim().replace(/^"|"$/g, '');
  return { displayId: read('SEED_ADMIN_DISPLAY_ID'), password: read('SEED_ADMIN_PASSWORD') };
}

test.use({
  // The default headless shell has no media capture support; the full
  // Chromium build does (still headless).
  channel: 'chromium',
  permissions: ['camera'],
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      ...(fakeVideo ? [`--use-file-for-fake-video-capture=${fakeVideo}`] : []),
    ],
  },
});

test('admin enrolls a face in the mobile scanner using this device camera', async ({ page }) => {
  test.skip(!fakeVideo, 'FAKE_FACE_VIDEO not set - needs a Y4M video with a face');
  test.setTimeout(240_000);
  page.setDefaultTimeout(60_000);

  const { displayId, password } = adminCredentials();
  expect(displayId, 'SEED_ADMIN_DISPLAY_ID must be set in gate-backend/.env').not.toBe('');
  expect(password, 'SEED_ADMIN_PASSWORD must be set in gate-backend/.env').not.toBe('');

  page.on('response', async (response) => {
    if (response.url().includes('/face-profile') && response.request().method() === 'POST') {
      const body = await response.text().catch(() => '<unreadable>');
      console.log(`enroll response: ${response.status()} ${body.slice(0, 300)}`);
    }
  });

  await page.goto('/');
  await page.getByLabel('ID Number').fill(displayId);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'LOGIN' }).click();
  await page.waitForURL('**/dashboard');

  const sidebarToggle = page.getByRole('button', { name: 'Toggle sidebar' });
  if (await sidebarToggle.isVisible()) await sidebarToggle.click();
  await page.getByRole('link', { name: 'Enrollment', exact: true }).click();

  const card = page.locator('section', { has: page.getByRole('heading', { name: 'FACE RECOGNITION ENROLLMENT' }) });
  await expect(card).toBeVisible({ timeout: 60_000 });

  // One button: Enable Camera opens the full-screen scanner and starts the
  // device camera in the same tap (consent-first: the browser then asks).
  await card.locator('select').first().selectOption('device');
  await card.getByRole('button', { name: 'Enable Camera' }).click();
  const dialog = page.getByRole('dialog', { name: /Face Enrollment/ });
  await expect(dialog).toBeVisible();

  const video = dialog.locator('video');
  await expect(video).toBeVisible();
  await expect(dialog.getByText('Pose 1 of 3')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Stop camera' })).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () => video.evaluate((v) => (v as HTMLVideoElement).videoWidth), { timeout: 60_000 }).toBeGreaterThan(0);

  // Eye button hides and shows the menu without losing the camera feed.
  await dialog.getByRole('button', { name: 'Hide menu' }).click();
  await expect(dialog.locator('select')).toBeHidden();
  await dialog.getByRole('button', { name: 'Show menu' }).click();
  await expect(dialog.locator('select')).toBeVisible();

  // Face quality checklist must turn green on the fake face video.
  await expect(dialog.getByText('Face detected')).toBeVisible();
  const consentLabel = dialog.locator('label', { hasText: 'Biometric Consent' });
  const consent = consentLabel.locator('input');
  if (!(await consent.isChecked())) await consentLabel.click();
  const captureButton = dialog.getByRole('button', { name: 'Capture snapshot' });
  await expect(captureButton).toBeEnabled({ timeout: 90_000 });

  await captureButton.click();
  await expect(dialog.getByText(/Saved sample #/)).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByAltText('Front pose')).toBeVisible();

  await dialog.getByRole('button', { name: 'Close camera' }).click();
  await expect(dialog).toBeHidden();
});
