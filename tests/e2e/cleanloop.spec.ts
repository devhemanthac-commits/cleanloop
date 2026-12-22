import { expect, test } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADElEQVR4nGP4z8DAwAAABgEB/6R74QAAAABJRU5ErkJggg==';

test.describe('CleanLoop 2.0 Public & Mobile-First Experience', () => {
  test('renders public landing, team, impact, heatmap, language switch, reduced-motion, and dark theme without horizontal overflow', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: /Small actions\. Cleaner communities\./i })
    ).toBeVisible();

    // Check zero horizontal overflow on 320px/390px/1280px viewports
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    // Theme toggle works cleanly
    const themeBtn = page.getByRole('button', { name: /Switch to dark theme/i }).first();
    await themeBtn.click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Language switch on desktop/mobile
    const langSelect = page.locator('#lang-select');
    if (await langSelect.isVisible()) {
      await langSelect.selectOption('kn');
      await expect(page.locator('html')).toHaveAttribute('lang', 'kn');
      await langSelect.selectOption('en');
    }

    // Navigate to Team page and verify all 5 named contributors appear
    await page.goto('/team');
    for (const name of [
      'Hemanth Kumar M',
      'Prajwal Varma',
      'Moksh R Jain',
      'Keshav B M',
      'Mir Taher Ali Baquri',
    ]) {
      await expect(page.getByRole('heading', { name })).toBeVisible();
    }

    // Navigate to Public Heatmap, verify privacy notice & accessible list toggle
    await page.goto('/map');
    await expect(page.getByText(/~400m public grid cells/i)).toBeVisible();
    await page.getByRole('button', { name: /Accessible List Only/i }).click();
    await expect(page.getByRole('button', { name: /Show Map \+ List/i })).toBeVisible();

    // Navigate to Get Started role selection
    await page.goto('/get-started');
    await expect(page.getByRole('heading', { name: 'Who are you?' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Local Contributor' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'NSS Student' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'NSS Faculty Coordinator' })).toBeVisible();
  });

  test('citizen signs in locally, uploads EXIF-stripped photo, submits report, and sees tracking code', async ({
    page,
  }) => {
    await page.goto('/auth/sign-in?intent=contributor');
    const localLoginInput = page.getByLabel('Local test account email');
    await expect(localLoginInput).toBeVisible({ timeout: 10_000 });

    await localLoginInput.fill('citizen@cleanloop.local.example');
    await page.getByRole('button', { name: 'Local Sign In' }).click();
    await page.waitForURL(/\/app\/contributor/);

    await expect(page.getByRole('heading', { name: /Welcome,/i })).toBeVisible();

    // Navigate to Report Waste
    await page.goto('/app/report');
    await expect(page.getByRole('heading', { name: /Report Waste Spot/i })).toBeVisible();

    // Submit stays disabled until photo & consent are provided
    const submitBtn = page.getByRole('button', { name: /Submit Waste Report/i });
    await expect(submitBtn).toBeDisabled();

    // Attach synthetic PNG via file chooser input
    const fileInput = page.locator('#report-photo-input');
    await fileInput.setInputFiles({
      name: 'roadside-test.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    });

    await expect(page.getByText(/EXIF stripped/i)).toBeVisible({ timeout: 10_000 });

    await page.getByLabel(/Nearest Public Landmark/i).fill('Gokulam Community Park Gate');
    await page.getByLabel(/Locality \/ Area Label/i).fill('Gokulam 3rd Stage');
    await page
      .getByLabel(/Description/i)
      .fill('Plastic bags and dry wrappers near public park bench.');

    await page
      .getByLabel(/I confirm this photo avoids identifiable faces/i)
      .check();

    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    await expect(page.getByRole('heading', { name: /Waste Report Received/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/CL-2026-/)).toBeVisible();

    // Sponsor financial payment button stays disabled as Coming Soon
    await page.goto('/app/sponsor');
    await expect(
      page.getByRole('button', { name: /Financial Support — Coming Soon/i })
    ).toBeDisabled();
  });

  test('pending faculty coordinator sees disabled dashboard button and unified college selector with Other option', async ({
    page,
  }) => {
    await page.goto('/auth/sign-in');
    const pendingFacBtn = page.getByRole('button', { name: 'Pending Faculty' });
    await expect(pendingFacBtn).toBeVisible({ timeout: 10_000 });
    await pendingFacBtn.click();
    await page.waitForURL(/\/onboarding\/faculty/);

    const enterDashBtn = page.getByRole('button', {
      name: /Enter NSS Coordinator Dashboard/i,
    });
    await expect(enterDashBtn).toBeDisabled();

    // Sign out before testing fresh faculty onboarding selector flow
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForURL(/\/auth\/sign-in/);

    // Verify single college selector reveals custom input only when Other is chosen
    await page.getByLabel('Local test account email').fill('new.faculty@mit.example.edu');
    await page.getByRole('button', { name: 'Local Sign In' }).click();
    await page.waitForURL(/\/app\/contributor|\/onboarding\//);
    await page.goto('/onboarding/faculty');

    await expect(page.getByLabel(/Enter College \/ Institution Name/i)).toHaveCount(0);
    await page.getByLabel(/College \/ Institution/i).selectOption('__other__');
    await expect(page.getByLabel(/Enter College \/ Institution Name/i)).toBeVisible();
  });

  test('seeded faculty coordinator views college-scoped dashboard and zones/bins QR labels', async ({
    page,
  }) => {
    await page.goto('/auth/sign-in');
    const facBtn = page.getByRole('button', { name: 'Seeded Faculty' });
    await expect(facBtn).toBeVisible({ timeout: 10_000 });
    await facBtn.click();
    await page.waitForURL(/\/app\/faculty/);

    await expect(page.getByText(/Vidyavardhaka College of Engineering/i)).toBeVisible();
    await page.goto('/app/faculty/zones-bins');
    await expect(page.getByText('BIN-MYS-101', { exact: true })).toBeVisible();
  });
});
