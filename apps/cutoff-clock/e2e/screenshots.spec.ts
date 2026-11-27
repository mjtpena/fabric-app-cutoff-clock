/**
 * Redesign screenshots (not a regular test). Run: SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts
 * Saves PNGs to docs/redesign/<name>-<theme>-<desktop|phone>.png.
 */
import { test, type Page } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const CLAIRE = 'demo-manager';

type Shot = { name: string; path: string; full?: boolean; act?: (page: Page, phone: boolean) => Promise<void> };

const SHOTS: Shot[] = [
  { name: 'dial', path: '/' },
  {
    name: 'dial-capacity',
    path: '/',
    act: async (page) => {
      await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Capacity/ }).click();
    },
  },
  {
    name: 'dial-focus',
    path: '/',
    act: async (page, phone) => {
      if (phone) await page.getByRole('button', { name: /^Today/ }).click();
      await page.getByRole('button', { name: /Metro Overnight Air banner drifted/ }).click();
    },
  },
  { name: 'chime', path: '/chime?code=NS-EXP-M', full: true },
  { name: 'escapement', path: '/escapement', full: true },
  { name: 'winding-key', path: '/winding-key', full: true },
  { name: 'almanac', path: '/almanac', full: true },
];

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });
    for (const s of SHOTS) {
      test(`${s.name} ${scheme}`, async ({ page }, info) => {
        test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture redesign screenshots.');
        const phone = info.project.name === 'phone';
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openApp(page, s.path, CLAIRE);
        await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
        if (s.act) await s.act(page, phone);
        await page.waitForTimeout(700);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: `docs/redesign/${s.name}-${scheme}-${phone ? 'phone' : 'desktop'}.png`,
          fullPage: !!s.full && !phone,
        });
      });
    }
  });
}
