import { test, expect, Page } from '@playwright/test';

// Visual regression: compare pages with the reference screenshots in
// visual.spec.ts-snapshots/, to catch a dependency update that breaks the layout
// without a JavaScript error.
//
// The reference images must come from CI (ubuntu-latest): Mac renders text
// differently, so images made on a Mac always fail in CI (they are git-ignored).
// To (re)make them, push without them; the failed CI run uploads `test-results`
// as an artifact, whose *-actual.png files become the new references.

const WORDS = ['ALPHAWORD', 'BRAVOWORD', 'CHARLIEWORD'].map((w, i) => ({
  __typename: 'Word', id: `visual-${i}`, word: w, meaning: `${w}の意味`, category: 'コンピューティング',
  description: '画面比較テスト用の説明', status: 'PUBLISHED',
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
}));

async function prepare(page: Page) {
  // Fixed data; nothing leaves the machine except the local server.
  await page.route('**/*', (r) =>
    new URL(r.request().url()).hostname === '127.0.0.1' ? r.fallback() : r.abort()
  );
  await page.route('**/graphql', (route) => {
    const query: string = route.request().postDataJSON()?.query ?? '';
    const name = /(list\w+)/.exec(query)?.[1] ?? 'listWords';
    return route.fulfill({ json: { data: { [name]: { items: name === 'listWords' ? WORDS : [], nextToken: null } } } });
  });
  await page.addInitScript(() => {
    localStorage.setItem('wordcard_onboarding_seen', '1');
    localStorage.setItem('dc_nocount', '1');
  });
}

for (const [name, path] of [['top', '/'], ['words', '/words'], ['privacy', '/privacy']]) {
  test(`画面比較: ${name}`, async ({ page }) => {
    await prepare(page);
    await page.goto(path);
    if (path === '/') await expect(page.getByText('ALPHAWORD').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      maxDiffPixelRatio: 0.01,
    });
  });
}
