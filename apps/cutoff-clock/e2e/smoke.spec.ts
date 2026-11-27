import { expect, test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const CLAIRE = 'demo-manager';

test.describe('Cutoff Clock smoke & acceptance criteria', () => {
  test('centrepiece dial renders 8 rings, switches lenses, focuses drifted banner (AC 5), shows capacity-shifted ring (AC 3), and toggles list view', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await openApp(page, '/', CLAIRE);
    await expect(page.getByTestId('astronomical-dial')).toBeVisible();
    await expect(page.getByTestId('dial-ring')).toHaveCount(8);

    // AC 3: NS-STD-M (96.5% booked on nominal last ship day) shows shifted ring & nominal-full marker
    const shiftedRing = page.locator('[data-testid="dial-ring"][data-code="NS-STD-M"]');
    await expect(shiftedRing).toHaveAttribute('data-shifted', 'true');
    await expect(page.getByTestId('nominal-full-NS-STD-M')).toBeVisible();

    // Lens switch
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Capacity/ }).click();
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Last ship day/ }).click();

    // AC 5: Published banner drifted by 90 minutes appears in Today and focuses the ring
    if (info.project.name === 'phone') {
      await page.getByRole('button', { name: /^Today/ }).click();
    }
    await page.getByRole('button', { name: /Metro Overnight Air banner drifted/ }).click();
    await expect(page.getByTestId('dial-inspector')).toBeVisible();
    await expect(page.getByTestId('dial-inspector')).toContainText('90 min');

    // Toggle List view
    await page.keyboard.press('Escape');
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByTestId('dial-list')).toBeVisible();
    await expect(page.getByTestId('dial-list')).toContainText('Metro Overnight Air');

    // No horizontal overflow at 390px
    if (info.project.name === 'phone') {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });

  test('AC 4: Chime refuses a promise dated after the p90 cutoff with the p90 date shown', async ({ page }) => {
    await openApp(page, '/chime?code=NS-EXP-M', CLAIRE);
    const input = page.getByLabel('Proposed order-by (DC UTC)');
    const currentVal = await input.inputValue();
    // Push proposed cutoff 2 days later than p90
    const later = new Date(`${currentVal}:00.000Z`);
    later.setUTCDate(later.getUTCDate() + 2);
    await input.fill(later.toISOString().slice(0, 16));
    await page.getByTestId('publish-promise-btn').click();
    await expect(page.getByRole('alert')).toContainText('Cannot promise after the p90 evidence cutoff');
  });

  test('AC 2 & Almanac: adding a blackout day updates the blackout list', async ({ page }) => {
    await openApp(page, '/almanac', CLAIRE);
    await page.getByLabel('Reason').fill('Winter dock freeze test');
    await page.getByRole('button', { name: 'Add blackout day' }).click();
    await expect(page.getByText('Winter dock freeze test')).toBeVisible();
  });
});
