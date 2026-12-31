import { test, expect } from '@playwright/test';

// Checks production (https://wordcard.link) after a deploy: main pages load
// without JavaScript errors and the word data arrives. Run by CI's prod-check
// job with playwright.prod.config.ts. Views are not counted (dc_nocount).

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dc_nocount', '1'));
  // No analytics, ads or page-view beacons from this check.
  await page.route(/googletagmanager|google-analytics|googlesyndication|doubleclick|adtrafficquality|execute-api/, (r) => r.abort());
});

for (const path of ['/', '/words', '/words/1', '/privacy']) {
  test(`本番 ${path} が表示でき、JavaScriptエラーがない`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    if (path === '/') await expect(page.getByText(/\d+\/\d+ 表/).first()).toBeAttached({ timeout: 20_000 });
    if (path === '/words') expect(await page.locator('a[href^="/words/"]').count()).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
}

test('本番の sitemap.xml に用語ページが載っている', async ({ request }) => {
  const res = await request.get('/sitemap.xml');
  expect(res.status()).toBe(200);
  expect(((await res.text()).match(/\/words\/\d+/g) ?? []).length).toBeGreaterThan(100);
});

test('words.json に単語が入っている', async ({ request }) => {
  const res = await request.get('/words.json');
  expect(res.status()).toBe(200);
  expect((await res.json()).length).toBeGreaterThan(100);
});
