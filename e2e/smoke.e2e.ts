import { expect, test } from '@playwright/test';

test('home shows the dataset overview and navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Find the best weapon for your build.');
  await expect(page.getByText('202', { exact: true })).toBeVisible();
  await expect(page.getByText('157', { exact: true })).toBeVisible();
  await expect(page.getByText('264', { exact: true })).toBeVisible();
  await expect(page.getByText('87', { exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});

test('theme toggle switches and persists the theme', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('weapon table filters, sorts, and opens a detail page', async ({ page }) => {
  await page.goto('/weapons?slot=Primary&q=strun');
  await expect(page.getByRole('heading', { name: 'Weapon table', level: 1 })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(4);
  await expect(page.locator('#summary')).toHaveText('Showing 4 of 202 primary weapons.');
  await page.getByText('Advanced stats', { exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Advanced stats' })).toBeChecked();
  await expect(page.locator('thead')).toContainText('Expected DPS');
  await page.getByRole('link', { name: 'Strun Wraith' }).click();
  await expect(page).toHaveURL(/\/detail\?/);
  await expect(page.locator('.weapon-head h2')).toHaveText('Strun Wraith');
});

test('detail switches attack modes and shows Incarnon stats', async ({ page }) => {
  await page.goto('/detail?weapon=Strun%20Wraith&slot=Primary');
  await expect(page.getByRole('heading', { name: 'Strun Wraith', level: 2 })).toBeVisible();
  await expect(page.locator('#attackSel option')).toHaveCount(3);
  await page.locator('#attackSel').selectOption({ label: 'Incarnon Form' });
  await expect(page).toHaveURL(/attack=1/);
  await expect(page.locator('.row').filter({ hasText: 'Status chance' })).toContainText('44%');
  await expect(page.locator('.row').filter({ hasText: 'Critical chance' })).toContainText('56%');
});

test('build calculates Strun Wraith with Incarnon evolutions', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0');
  await expect(page.getByRole('heading', { name: 'Mod autobuild', level: 1 })).toBeVisible();
  await expect(page.locator('#incEvo2')).toHaveValue('1');
  await expect(page.locator('#incEvo3')).toHaveValue('0');
  await expect(page.locator('#incEvo4')).toHaveValue('0');
  await page.locator('#simBtn').click();
  const cmp = page.locator('.cmp');
  await expect(cmp).toBeVisible();
  await expect(cmp).toContainText('31,132');
  await expect(cmp).toContainText('3.13');
  await expect(cmp).toContainText('22%');
  await expect(page.locator('.slots')).toContainText('Hell’s Chamber');
  await expect(page.locator('.slots')).toContainText('Vigilante Armaments');
  await expect(page.locator('svg.chart')).toBeVisible();
  await expect(page.locator('.simstats').filter({ hasText: 'Kills in 60 s' })).toBeVisible();
});

test('build can switch to Incarnon Form and applies its status', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await page.locator('#attackSel').selectOption('1');
  await expect(page).toHaveURL(/attack=1/);
  await expect(page.locator('.cmp')).toContainText('144%');
  await expect(page.locator('.cmp')).toContainText('403.2%');
});

test('build supports a stack arcane and shows simulation stats', async ({ page }) => {
  await page.goto('/build?weapon=Lex%20Prime&slot=Secondary&arc=Secondary%20Enervate');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toContainText('26,410');
  await expect(page.locator('.stackstats')).toContainText('Secondary Enervate:');
  await expect(page.locator('.stackstats')).toContainText('Galvanized Shot:');
  await expect(page.locator('svg.chart')).toBeVisible();
});

test('build applies a Riven and a forced mod', async ({ page }) => {
  await page.goto('/build?weapon=Soma%20Prime&slot=Primary&rv=1&rvdmg=150&rvms=80&fm=Hellfire');
  await expect(page.locator('#rvSwitch')).toBeChecked();
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('.slot.riven-slot')).toContainText('Your Riven');
  await expect(page.locator('.slots')).toContainText('Hellfire');
});

test('exhaustive search reports its result', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&exh=1&budget=fast');
  await page.locator('#simBtn').click();
  await expect(page.locator('.notice.ok')).toContainText('Exhaustive search.');
  await expect(page.locator('.notice.ok')).toContainText('Tested every valid way');
  await expect(page.locator('.cmp')).toBeVisible();
});

test('legacy html links redirect and keep the query string', async ({ page }) => {
  await page.goto('/build.html?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0');
  await expect(page).toHaveURL(/\/build\?weapon=Strun(%20|\+)Wraith/);
  await expect(page.getByRole('heading', { name: 'Mod autobuild', level: 1 })).toBeVisible();
  await page.goto('/weapons.html?slot=Secondary&q=lex');
  await expect(page).toHaveURL(/\/weapons\?slot=Secondary&q=lex/);
  await expect(page.locator('#summary')).toHaveText(/of 157 secondary weapons/);
  await page.goto('/detail.html?weapon=Soma%20Prime&slot=Primary');
  await expect(page).toHaveURL(/\/detail\?weapon=Soma/);
  await expect(page.locator('.weapon-head h2')).toHaveText('Soma Prime');
});
