import { test, expect, Page } from '@playwright/test';

const WORD = {
  __typename: 'Word',
  id: 'smoke-1',
  word: 'SMOKETESTWORD',
  meaning: 'スモークテスト用の意味',
  category: 'コンピューティング',
  description: 'テスト用の説明',
  status: 'PUBLISHED',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

// Answer every AppSync GraphQL call with one word, so the tests never reach AWS
// and a dependency update that breaks data loading or rendering fails here.
async function prepare(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/graphql', (route) => {
    const body = route.request().postDataJSON() ?? {};
    const query: string = body.query ?? '';
    const name = /(list\w+)/.exec(query)?.[1] ?? 'listWords';
    return route.fulfill({ json: { data: { [name]: { items: [WORD], nextToken: null } } } });
  });
  return errors;
}

for (const path of ['/', '/words', '/privacy']) {
  test(`${path} が表示でき、JavaScriptエラーがない`, async ({ page }) => {
    const errors = await prepare(page);
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator('body')).not.toBeEmpty();
    expect(errors).toEqual([]);
  });
}

test('トップでAPIの単語カードが表示される', async ({ page }) => {
  const errors = await prepare(page);
  await page.goto('/');
  await expect(page.getByText(WORD.word).first()).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});

test('ログインボタンがある(押さない)', async ({ page }) => {
  await prepare(page);
  await page.goto('/');
  // The label text is hidden on narrow screens; the Google logo is always there.
  await expect(page.locator('button:has(path[fill="#4285F4"])').first()).toBeVisible();
});

test('robots.txt と sitemap.xml が返る', async ({ request }) => {
  for (const path of ['/robots.txt', '/sitemap.xml']) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
  }
});

test('横にはみ出さない', async ({ page }) => {
  await prepare(page);
  for (const path of ['/', '/words']) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow, path).toBe(false);
  }
});

// The word pages are built on the server from AppSync, which the browser mock cannot reach;
// here we only check that an unknown word number is a clean 404, not a crash.
test('存在しない用語ページは404になる', async ({ request }) => {
  const res = await request.get('/words/no-such-word');
  expect(res.status()).toBe(404);
});

// Card flow: flip, next, back, with the keyboard and by tapping. Guards against a
// framer-motion (or React) update that breaks the card without a JavaScript error.
test('カードをめくって次へ進み、前に戻れる', async ({ page }) => {
  const words = ['ALPHAWORD', 'BRAVOWORD', 'CHARLIEWORD'].map((w, i) => ({
    ...WORD, id: `card-${i}`, word: w, meaning: `${w}の意味`,
  }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/graphql', (route) => {
    const query: string = route.request().postDataJSON()?.query ?? '';
    const name = /(list\w+)/.exec(query)?.[1] ?? 'listWords';
    return route.fulfill({ json: { data: { [name]: { items: name === 'listWords' ? words : [], nextToken: null } } } });
  });
  await page.addInitScript(() => localStorage.setItem('wordcard_onboarding_seen', '1'));
  await page.goto('/');

  const card = page.locator('[style*="preserve-3d"]');
  // While a word changes, the old card is still animating out: judge only when one card is left.
  const flipped = async () =>
    (await card.count()) === 1 ? (await card.getAttribute('style'))?.includes('rotateY(180deg)') : undefined;
  await expect(page.getByText('ALPHAWORD').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('1/3 表').first()).toBeAttached();
  await expect.poll(flipped).toBe(false);

  await page.keyboard.press('ArrowRight'); // front -> back
  await expect.poll(flipped).toBe(true);
  await expect(page.getByText('ALPHAWORDの意味').first()).toBeAttached();

  await page.keyboard.press('ArrowRight'); // back -> next word, front
  await expect(page.getByText('2/3 表').first()).toBeAttached();
  await expect(page.getByText('BRAVOWORD').first()).toBeVisible();
  await expect.poll(flipped).toBe(false);

  await page.waitForTimeout(400); // the next move is ignored for 300 ms after a word change
  await page.keyboard.press('ArrowLeft'); // front -> back of the previous word
  await expect(page.getByText('1/3 裏').first()).toBeAttached();
  await expect.poll(flipped).toBe(true);

  // Tapping the right half of the card also moves forward (tested on the front face:
  // CI's software-rendered Chromium hit-tests the hidden, mirrored front face while
  // the back is shown, which a real GPU browser does not).
  await page.keyboard.press('ArrowRight'); // back of word 1 -> front of word 2
  await expect.poll(flipped).toBe(false);
  await page.waitForTimeout(400);
  const box = (await card.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await expect.poll(flipped).toBe(true);
  await expect(page.getByText('BRAVOWORDの意味').first()).toBeAttached();
  expect(errors).toEqual([]);
});

// CI's prod-check polls /version.txt to know when production runs a commit.
test('version.txt がコミットIDを返し、キャッシュされない', async ({ request }) => {
  const res = await request.get('/version.txt');
  expect(res.status()).toBe(200);
  expect((await res.text()).trim()).toMatch(/^(local|[0-9a-f]{40})$/);
  expect(res.headers()['cache-control']).toContain('no-store');
});

// A first visitor starts on the first card at once: no dialog in the way, one short line on the card.
test('初めての人には説明画面を出さず、カードの上の案内だけで始められる', async ({ page }) => {
  await prepare(page);
  await page.goto('/');
  const hint = page.getByText('右側をタップして意味を見る');
  await expect(hint).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: '使い方' })).toHaveCount(0);
  await page.getByRole('button', { name: '使い方' }).click();
  await expect(page.getByRole('heading', { name: '使い方' })).toBeVisible();
  await page.getByRole('button', { name: '閉じる' }).click();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.press('ArrowRight');
  await expect(hint).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(WORD.word).first()).toBeVisible({ timeout: 15_000 });
  await expect(hint).toHaveCount(0);
});

const THREE_WORDS = ['ALPHAWORD', 'BRAVOWORD', 'CHARLIEWORD'].map((w, i) => ({
  ...WORD, id: `${i + 1}`, word: w, meaning: `${w}の意味`,
}));

async function openThreeWords(page: Page) {
  await page.route('**/graphql', (route) => {
    const query: string = route.request().postDataJSON()?.query ?? '';
    const name = /(list\w+)/.exec(query)?.[1] ?? 'listWords';
    return route.fulfill({ json: { data: { [name]: { items: name === 'listWords' ? THREE_WORDS : [], nextToken: null } } } });
  });
  await page.goto('/');
  await expect(page.getByText('1/3 表').first()).toBeAttached({ timeout: 15_000 });
}

test('裏面の説明の枠をタップしても次へ進む', async ({ page }) => {
  await openThreeWords(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('1/3 裏').first()).toBeAttached();
  await page.waitForTimeout(400);
  const box = (await page.locator('.scrollable-bg').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.6);
  await expect(page.getByText('2/3 表').first()).toBeAttached();
});

test('続きの単語から始まる', async ({ page }) => {
  await openThreeWords(page);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('2/3 表').first()).toBeAttached();
  await page.reload();
  await expect(page.getByText('2/3 表').first()).toBeAttached({ timeout: 15_000 });
});

test('「まだ」だけを見ているとき、覚えたを押すと次の単語の表が出る', async ({ page }) => {
  await openThreeWords(page);
  await page.getByRole('button', { name: 'メニューを開く' }).click();
  await page.locator('aside').getByRole('button', { name: 'まだ', exact: true }).click();
  await page.locator('aside [data-word-id="3"] button').first().click(); // the last card of the list
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('3/3 裏').first()).toBeAttached();
  await page.locator('main').getByRole('button', { name: 'まだ', exact: true }).last().dispatchEvent('click');
  await expect(page.getByText('1/2 表').first()).toBeAttached();
  await expect(page.locator('[style*="rotateY(180deg)"][style*="preserve-3d"]')).toHaveCount(0);
});

test('一覧で単語を選ぶと、スマホではメニューが閉じる。ランダム表示は引き直しと解除を分ける', async ({ page }) => {
  await openThreeWords(page);
  await page.getByRole('button', { name: 'メニューを開く' }).click();
  const menu = page.locator('aside');
  await menu.getByRole('button', { name: 'ランダム表示にする' }).click();
  await menu.getByRole('button', { name: 'もう一度まぜる' }).click();
  await menu.getByRole('button', { name: '元の順に戻す' }).click();
  await expect(menu.getByRole('button', { name: 'ランダム表示にする' })).toBeVisible();
  await menu.locator('[data-word-id="2"] button').first().click();
  await expect(page.getByText('2/3 表').first()).toBeAttached();
  const phone = page.viewportSize()!.width < 768;
  await expect.poll(async () => (await menu.boundingBox())!.width).toBeLessThan(phone ? 5 : 300);
});

test('使い方を開いている間、矢印キーで後ろのカードが動かない', async ({ page }) => {
  await openThreeWords(page);
  await page.getByRole('button', { name: '使い方' }).click();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  await expect(page.getByText('1/3 表').first()).toBeAttached();
  await expect(page.locator('[style*="rotateY(180deg)"][style*="preserve-3d"]')).toHaveCount(0);
});

test('単語を読み込めないとき、読み直すボタンを出す', async ({ page }) => {
  await page.route('**/graphql', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'もう一度読み込む' })).toBeVisible({ timeout: 15_000 });
});

// The words come from the site itself; AppSync is only the fallback (the tests above use it,
// because a CI build has no words).
test('サイト自身の単語一覧だけでカードが出る', async ({ page }) => {
  await page.route('**/graphql', (route) => route.abort());
  let asked = 0;
  await page.route('**/words.json', (route) => { asked++; return route.fulfill({ json: THREE_WORDS }); });
  const res = await page.goto('/');
  expect(await res!.text()).toContain('/words.json'); // asked for by the HTML itself
  await expect(page.getByText('1/3 表').first()).toBeAttached({ timeout: 15_000 });
  expect(asked).toBe(1);
});

test('Tabで選んだボタンはスペースキーで押せて、カードは動かない', async ({ page }) => {
  await openThreeWords(page);
  await page.keyboard.press('Tab'); // the menu button is first
  await expect(page.getByRole('button', { name: 'メニューを開く' })).toBeFocused();
  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'メニューを閉じる' })).toBeVisible();
  await expect(page.locator('[style*="rotateY(180deg)"][style*="preserve-3d"]')).toHaveCount(0);
});

test('端末に記録を保存できないとき、画面で知らせる', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await openThreeWords(page);
  await page.locator('main').getByRole('button', { name: 'まだ', exact: true }).first().click();
  await expect(page.getByText('この端末に記録を保存できません')).toBeVisible();
});
