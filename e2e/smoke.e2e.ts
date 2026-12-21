import { expect, test } from '@playwright/test';

test('home shows the dataset overview and navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Warframe Autobuild' })).toBeVisible();
  await expect(page.getByText('202', { exact: true })).toBeVisible();
  await expect(page.getByText('157', { exact: true })).toBeVisible();
  await expect(page.getByText('264', { exact: true })).toBeVisible();
  await expect(page.getByText('87', { exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});

test('uses a single Warframe theme', async ({ page }) => {
  await page.goto('/');
  expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
  await expect(page.getByRole('button', { name: /Switch to (light|dark) mode/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Warframe Autobuild home' })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(18, 18, 20)');
  await page.reload();
  expect(await page.locator('html').getAttribute('data-theme')).toBeNull();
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
  await expect(cmp).toContainText('36,562');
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
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('.cmp')).toContainText('144%');
  await expect(page.locator('.cmp')).toContainText('403.2%');
});

test('build supports a stack arcane and shows simulation stats', async ({ page }) => {
  await page.goto('/build?weapon=Lex%20Prime&slot=Secondary&arc=Secondary%20Enervate');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toContainText('28,303');
  await expect(page.locator('.stackstats')).toContainText('Secondary Enervate:');
  await expect(page.locator('.stackstats')).toContainText('Galvanized Shot:');
  await expect(page.locator('svg.chart')).toBeVisible();
});

test('Simular shows Cargando... while working and returns to normal', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0');
  const btn = page.locator('#simBtn');
  await expect(btn).toHaveText('Simular');
  await btn.click();
  await expect(btn).toHaveText('Cargando...');
  await expect(btn).toBeDisabled();
  await expect(btn).toHaveAttribute('aria-busy', 'true');
  await expect(btn).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(btn).toHaveText('Simular');
  await expect(btn).toBeEnabled();
  await expect(btn).toHaveAttribute('aria-busy', 'false');
  await expect(btn).not.toHaveClass(/sim-loading|pending/);
  await expect(btn).toHaveCSS('opacity', '1');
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

test('Update 45: Tau weapons, mods, arcanes and factions are available', async ({ page }) => {
  await page.goto('/detail?weapon=Haalvu&slot=Primary');
  await expect(page.locator('.panel').filter({ hasText: 'Damage types' })).toContainText('Tau');
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&fm=Hell%E2%80%99s%20Chamber,Sensate%20Shell&weak=50&arc=Shotgun%20Chipflip');
  await page.locator('#cFaction').selectOption('Fornax Drowners');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('.slots')).toContainText('Sensate Shell');
  await expect(page.locator('.arcane-slot .fx')).toContainText('Weak Point hits with 3 pellets');
  await expect(page.getByText(/Target · Fornax Drowners enemy/)).toBeVisible();
  await expect(page.locator('.panel').filter({ hasText: 'Weak to:' })).toContainText('Cold +50%');
});

test('Vesper 77 models its laser sight and Leaded Gas only when conditions are on', async ({ page }) => {
  await page.goto('/build?weapon=Vesper%2077&slot=Secondary&weak=50');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('.slots')).toContainText('Leaded Gas');
  await expect(page.locator('.slots')).toContainText('+300% Gas damage');
  await expect(page.locator('.slots')).toContainText('+300% status chance');
  await page.goto('/build?weapon=Vesper%2077&slot=Secondary&weak=50&cond=0');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('.slots')).not.toContainText('Leaded Gas');
});

test('header info symbol opens the model notes page', async ({ page }) => {
  await page.goto('/');
  const info = page.getByRole('link', { name: 'Model coverage and limitations' });
  await expect(info).toBeVisible();
  await info.click();
  await expect(page).toHaveURL(/\/info$/);
  await expect(page.getByRole('heading', { name: 'What’s modeled and what isn’t', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Arcanes left out' })).toBeVisible();
  await expect(page.getByText('Secondary Dauntless:')).toBeVisible();
  await expect(page.locator('.info-list').filter({ hasText: 'laser sight passive' })).toContainText('Leaded Gas');
});

test('header history button opens the changelog', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Changelog and version history' }).click();
  await expect(page).toHaveURL(/\/changelog$/);
  await expect(page.getByRole('heading', { name: 'Changelog', level: 1 })).toBeVisible();
  await expect(page.locator('.changelog-list')).toContainText('Simular button loading feedback');
  await expect(page.locator('.changelog-list')).toContainText('2112260214');
});

test('changing attack mode waits for the Simular button', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await page.locator('#attackSel').selectOption('1');
  await expect(page).toHaveURL(/attack=1/);
  await expect(page.locator('.cmp')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Ready to build' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.cmp')).toHaveCount(0);
  await page.locator('#simBtn').click();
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
