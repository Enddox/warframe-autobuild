import { expect, test, type Page } from '@playwright/test';

async function pickCombo(page: Page, id: string, value: string) {
  await page.locator('#' + id).click();
  const list = page.locator('.listbox:not([hidden])');
  await expect(list).toBeVisible();
  await list.locator(`[data-opt-value="${value.replace(/"/g, '\\"')}"]`).click();
  await expect(list).toBeHidden();
}

function cleanSlotNames(texts: string[]) {
  return texts.map((t) => t.replace(/≈/g, '').replace(/\s*\([+-][^)]*% DPS\)\s*$/, '').trim());
}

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
  await page.locator('#attackSel').click();
  await expect(page.locator('.listbox:not([hidden]) [data-opt-value]')).toHaveCount(3);
  await page.locator('.listbox:not([hidden]) [data-opt-value="1"]').click();
  await expect(page).toHaveURL(/attack=1/);
  await expect(page.locator('.row').filter({ hasText: 'Status chance' })).toContainText('44%');
  await expect(page.locator('.row').filter({ hasText: 'Critical chance' })).toContainText('56%');
});

test('build calculates Strun Wraith with Incarnon evolutions', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0');
  await expect(page.getByRole('heading', { name: 'Mod autobuild', level: 1 })).toBeVisible();
  await expect(page.locator('#incEvo2')).toHaveValue(/Blazing Barrel/);
  await expect(page.locator('#incEvo3')).toHaveValue(/Rapid Reinforcement/);
  await expect(page.locator('#incEvo4')).toHaveValue(/Elemental Balance/);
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
  await pickCombo(page, 'attackSel', '1');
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
  await btn.evaluate((el) => (el as HTMLButtonElement).click());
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

test('turning Force mods off stays off after Simular', async ({ page }) => {
  await page.goto('/build?weapon=Vesper%2077&slot=Secondary&weak=50');
  const fmSwitch = page.locator('#fmSwitch');
  await page.getByText('Force mods', { exact: true }).click();
  await expect(fmSwitch).toBeChecked();
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(fmSwitch).toBeChecked();
  await page.getByText('Force mods', { exact: true }).click();
  await expect(fmSwitch).not.toBeChecked();
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(fmSwitch).not.toBeChecked();
});

test('wiki links are stored and shown for weapons, mods, arcanes, factions and sources', async ({ page }) => {
  await page.goto('/detail?weapon=Haalvu&slot=Primary');
  await expect(page.getByRole('link', { name: /Haalvu on WARFRAME Wiki/ })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Haalvu');
  await expect(page.locator('.weapon-head').getByRole('link', { name: 'Wiki ↗' })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Haalvu');
  await page.goto('/build?weapon=Vesper%2077&slot=Secondary&weak=50&arc=Secondary%20Enervate&fm=Leaded%20Gas');
  await expect(page.locator('#enemyHint a.wiki-link').first()).toHaveAttribute('href', 'https://wiki.warframe.com/w/Grineer');
  await expect(page.locator('#enemyHint a.wiki-link').nth(1)).toHaveAttribute('href', 'https://wiki.warframe.com/w/Damage/Grineer');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  const leaded = page.locator('.slots .slot').filter({ hasText: 'Leaded Gas' }).first();
  await expect(leaded.getByRole('link', { name: 'Leaded Gas' })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Leaded_Gas');
  await expect(page.locator('.arcane-slot a.wiki-link')).toHaveAttribute('href', 'https://wiki.warframe.com/w/Secondary_Enervate');
  await page.locator('details.how').last().locator('summary').click();
  await expect(page.locator('details.how .lib a.wiki-link').filter({ hasText: 'Galvanized Shot' }).first()).toHaveAttribute('href', 'https://wiki.warframe.com/w/Galvanized_Shot');
  await page.goto('/info');
  await expect(page.getByRole('link', { name: 'Update 45: Tau ↗' })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Update_45:_Tau');
  await expect(page.getByRole('link', { name: 'Arcane Enhancement ↗' })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Arcane_Enhancement');
  const info = page.locator('.info-page');
  await expect(info.locator('.info-tag-link[href="https://wiki.warframe.com/w/Primary_Frostbite"]')).toHaveText(/Primary Frostbite/);
  await expect(info.locator('.info-tag-link[href="https://wiki.warframe.com/w/Embedded_Catalyzer"]')).toHaveText(/Embedded Catalyzer/);
  await expect(info.getByRole('link', { name: 'Primary Darkshot', exact: true }).first()).toHaveAttribute('href', 'https://wiki.warframe.com/w/Primary_Darkshot');
  await expect(info.getByText('Secondary Surge:')).toBeVisible();
  await expect(info.getByText('Secondary Outburst:')).toBeVisible();
  await expect(info.getByRole('link', { name: 'Secondary Shiver', exact: true }).first()).toHaveAttribute('href', 'https://wiki.warframe.com/w/Secondary_Shiver');
  await expect(info.getByRole('link', { name: 'Cascadia Flare', exact: true })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Cascadia_Flare');
  await expect(info.getByRole('link', { name: 'Dabormu', exact: true })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Dabormu');
  await expect(info.getByRole('link', { name: 'Fornax Drowners', exact: true })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Fornax_Drowners');
});

test('Kinbound set shows its enhanced values on both mods', async ({ page }) => {
  await page.goto('/build?weapon=Vesper%2077&slot=Secondary&weak=50&fm=' + encodeURIComponent('Kinbound Hornet Strike,Kinbound Gunslinger'));
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  const slots = page.locator('.slots');
  const hs = slots.locator('.slot').filter({ hasText: 'Kinbound Hornet Strike' });
  const gs = slots.locator('.slot').filter({ hasText: 'Kinbound Gunslinger' });
  await expect(hs).toContainText('+275% damage');
  await expect(hs).toContainText('×1.70 damage to Sentient');
  await expect(gs).toContainText('+165% fire rate');
  await expect(gs).toContainText('×1.70 damage to Sentient');
  await expect(page.locator('.panel').filter({ hasText: 'Kinbound set' })).toContainText('2 of 2 pieces');
  await expect(page.locator('.panel').filter({ hasText: 'Kinbound set' })).toContainText('+275% damage / +165% fire rate');
});

test('all secondary arcanes are available and show modelled info', async ({ page }) => {
  await page.goto('/build?weapon=Afuris&slot=Secondary&arc=Secondary%20Encumber');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await page.locator('#arcSel').click();
  await expect(page.locator('.listbox:not([hidden]) [data-opt-value]')).toHaveCount(21);
  await page.keyboard.press('Escape');
  await expect(page.locator('.arcane-slot .fx')).toContainText('24% chance per status effect');
  await page.goto('/build?weapon=Lex%20Prime&slot=Secondary&arc=Cascadia%20Overcharge');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await page.locator('#arcSel').click();
  const list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value]')).toHaveCount(20);
  const surge = list.locator('[data-opt-value="Secondary Surge"]');
  const outburst = list.locator('[data-opt-value="Secondary Outburst"]');
  await expect(surge).toHaveClass(/opt-disabled/);
  await expect(surge).toHaveAttribute('aria-disabled', 'true');
  await expect(surge).toHaveAttribute('title', /unrealistic/);
  await expect(outburst).toHaveClass(/opt-disabled/);
  await expect(outburst).toHaveAttribute('title', /unrealistic/);
  await surge.click({ force: true }); // disabled: does not select or close the list
  await expect(page.locator('#arcSel')).not.toHaveValue('Secondary Surge');
  await expect(page.locator('.arcane-slot .fx')).toContainText('Additive with critical chance mods');
  await list.locator('[data-opt-value="Secondary Targe"]').click();
  await expect(page.locator('.arcane-slot .fx')).toContainText('Defensive effect only');
  await pickCombo(page, 'arcSel', 'Cascadia Overcharge');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
});

test('all dropdowns use searchable comboboxes', async ({ page }) => {
  await page.goto('/weapons?slot=Secondary');
  await page.locator('#classSel').click();
  const list = page.locator('.listbox:not([hidden])');
  await expect(list).toBeVisible();
  const firstClass = list.locator('[data-opt-value]:not([data-opt-value=""])').first();
  const cls = await firstClass.getAttribute('data-opt-value');
  expect(cls).toBeTruthy();
  await firstClass.click();
  await expect(page).toHaveURL(/class=/);
  await expect(page.locator('#classSel')).toHaveValue(cls!);
});

test('conditional arcanes start on and numeric conditions start at max', async ({ page }) => {
  await page.goto('/build?weapon=Lex%20Prime&slot=Secondary&arc=Cascadia%20Overcharge');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('#arcOverchargeChk')).toBeChecked();
  await expect(page.locator('.arcane-slot .fx')).toContainText('currently on');
  await page.locator('.arcane-slot').getByText('Overshields active', { exact: true }).click();
  await expect(page.locator('#arcOverchargeChk')).not.toBeChecked();
  await expect(page).toHaveURL(/overcharge=0/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('currently off');
  await page.locator('.arcane-slot').getByText('Overshields active', { exact: true }).click();
  await expect(page.locator('#arcOverchargeChk')).toBeChecked();
  await expect(page).not.toHaveURL(/overcharge=0/);
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.arcane-slot')).toContainText('% DPS');

  await pickCombo(page, 'arcSel', 'Cascadia Accuracy');
  await expect(page.locator('#arcAccuracyChk')).toBeChecked();
  await page.locator('.arcane-slot').getByText('Roll buff active (4 s)', { exact: true }).click();
  await expect(page.locator('#arcAccuracyChk')).not.toBeChecked();
  await expect(page).toHaveURL(/accuracy=0/);

  await pickCombo(page, 'arcSel', 'Secondary Kinship');
  await expect(page.locator('#arcKinshipBuffs')).toHaveValue('3');
  await expect(page.locator('.arcane-slot .fx')).toContainText('3 active buffs');
  await expect(page.locator('.arcane-slot .fx')).toContainText('60.12%');
  await page.locator('#arcKinshipBuffs').fill('5');
  await expect(page.locator('#arcKinshipBuffs')).toHaveValue('5');
  await expect(page).toHaveURL(/buffs=5/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('5 active buffs');
  await expect(page.locator('.arcane-slot .fx')).toContainText('100.20%');
  // Manual Kinship is still usable: simulate with the chosen buff count.
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('100.20%');
  await expect(page.locator('.arcane-slot')).toContainText('% DPS');

  await pickCombo(page, 'arcSel', 'Secondary Dauntless');
  await expect(page.locator('#arcDauntlessChk')).toBeChecked();
  await page.locator('.arcane-slot').getByText('Overguard available', { exact: true }).click();
  await expect(page.locator('#arcDauntlessChk')).not.toBeChecked();
  await expect(page).toHaveURL(/dauntless=0/);

  await page.goto('/build?weapon=Afuris&slot=Secondary&arc=Akimbo%20Slip%20Shot');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('#arcAkimboChk')).toBeChecked();
  await page.locator('.arcane-slot').getByText('Sliding / aim gliding', { exact: true }).click();
  await expect(page.locator('#arcAkimboChk')).not.toBeChecked();
  await expect(page).toHaveURL(/akimbo=0/);

  await page.goto('/build?weapon=Skana&slot=Melee&arc=Melee%20Scourge');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('#arcScourgeChk')).toBeChecked();
  await page.locator('.arcane-slot').getByText('Combo below 6×', { exact: true }).click();
  await expect(page.locator('#arcScourgeChk')).not.toBeChecked();
  await expect(page).toHaveURL(/scourge=0/);
});

test('Auto arcanes searches conditional arcanes with their defaults on and at max', async ({ page }) => {
  // Melee has two candidates: none and Melee Scourge. With its condition on by default, Auto arcanes can pick it;
  // with the condition off it would tie with none and stay empty.
  await page.goto('/build?weapon=Skana&slot=Melee&autoarc=1');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('#arcSel')).toHaveValue('Melee Scourge');
  await expect(page.locator('#arcScourgeChk')).toBeChecked();
});

test('disabled arcanes and mods are red and show their reason on hover', async ({ page }) => {
  await page.goto('/build?weapon=Lex%20Prime&slot=Secondary&arc=Cascadia%20Overcharge');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await page.locator('#arcSel').click();
  const arcList = page.locator('.listbox:not([hidden])');
  const surge = arcList.locator('[data-opt-value="Secondary Surge"]');
  await expect(surge).toHaveClass(/opt-disabled/);
  await expect(surge).toHaveAttribute('title', /unrealistic/);
  await expect(surge).toHaveCSS('color', 'rgb(255, 81, 81)');
  await page.keyboard.press('Escape');

  await page.getByText('Force mods', { exact: true }).click();
  const pick = page.getByRole('combobox', { name: 'Forced mod #1' });
  await pick.click();
  const modList = page.getByRole('listbox', { name: 'Forced mod #1' });
  const disabledMod = modList.locator('[data-opt-value="Embedded Catalyzer"]');
  await expect(disabledMod).toHaveClass(/opt-disabled/);
  await expect(disabledMod).toHaveAttribute('title', /Not modeled/);
  await expect(disabledMod).toHaveCSS('color', 'rgb(255, 81, 81)');
  await disabledMod.click({ force: true });
  await expect(pick).not.toHaveValue('Embedded Catalyzer');
  await page.keyboard.press('Escape');

  await page.locator('details.how').last().locator('summary').click();
  const row = page.locator('details.how .lib tr').filter({ hasText: 'Embedded Catalyzer' }).first();
  await expect(row).toHaveClass(/row-disabled/);
  await expect(row).toHaveAttribute('title', /Disabled/);
});

test('forced mods search by name and all 8 stay in the build', async ({ page }) => {
  const six = ['Pistol Acuity', 'Primed Target Cracker', 'Galvanized Diffusion', 'Galvanized Crosshairs', 'Pistol Pestilence', 'Crack Shot'];
  await page.goto('/build?weapon=Vesper%2077&slot=Secondary&weak=50&fm=' + encodeURIComponent(six.join(',')));
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();

  const pick7 = page.getByRole('combobox', { name: 'Forced mod #7' });
  await pick7.click();
  await pick7.fill('Primed');
  const list7 = page.getByRole('listbox', { name: 'Forced mod #7' });
  const options7 = list7.getByRole('option');
  await expect(options7.first()).toBeVisible();
  const count7 = await options7.count();
  expect(count7).toBeGreaterThan(1);
  for (let i = 0; i < count7; i++) await expect(options7.nth(i)).toContainText(/Primed/i);
  await expect(list7.getByRole('option', { name: /Primed Target Cracker/ })).toHaveCount(0);
  await list7.getByRole('option', { name: /Primed Heated Charge/ }).click();
  await expect(pick7).toHaveValue('Primed Heated Charge');

  const pick8 = page.getByRole('combobox', { name: 'Forced mod #8' });
  await pick8.click();
  await pick8.fill('Kinbound');
  const list8 = page.getByRole('listbox', { name: 'Forced mod #8' });
  const options8 = list8.getByRole('option');
  await expect(options8.first()).toBeVisible();
  const count8 = await options8.count();
  for (let i = 0; i < count8; i++) await expect(options8.nth(i)).toContainText(/Kinbound/i);
  await list8.getByRole('option', { name: 'Kinbound Gunslinger' }).click();
  await expect(pick8).toHaveValue('Kinbound Gunslinger');
  await expect(page.getByText('8 / 8 forced mods')).toBeVisible();

  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  const names = cleanSlotNames(await page.locator('.slots .slot .name').allInnerTexts());
  expect(names).toHaveLength(8);
  expect(new Set(names).size).toBe(8);
  for (const name of [...six, 'Primed Heated Charge', 'Kinbound Gunslinger']) expect(names).toContain(name);
});

test('a forced Pistol Acuity is searched once and never duplicated', async ({ page }) => {
  await page.goto('/build?weapon=Vesper%2077&slot=Secondary&weak=50');
  await page.getByText('Force mods', { exact: true }).click();
  const pick1 = page.getByRole('combobox', { name: 'Forced mod #1' });
  await pick1.click();
  await pick1.fill('Acuity');
  const list1 = page.getByRole('listbox', { name: 'Forced mod #1' });
  await expect(list1.getByRole('option')).toHaveCount(1);
  await expect(list1.getByRole('option').first()).toContainText('Pistol Acuity');
  await list1.getByRole('option').first().click();
  await expect(pick1).toHaveValue('Pistol Acuity');

  const pick2 = page.getByRole('combobox', { name: 'Forced mod #2' });
  await pick2.click();
  await pick2.fill('Acuity');
  await expect(page.getByRole('listbox', { name: 'Forced mod #2' })).toContainText('No mods match');
  await page.keyboard.press('Escape');

  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  const names = cleanSlotNames(await page.locator('.slots .slot .name').allInnerTexts());
  expect(names).toHaveLength(8);
  expect(new Set(names).size).toBe(8);
  expect(names.filter((n) => n === 'Pistol Acuity')).toHaveLength(1);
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
  await pickCombo(page, 'cFaction', 'Fornax Drowners');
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
  await expect(page.getByText('Primary Darkshot:')).toBeVisible();
  await expect(page.getByText('Secondary Surge:')).toBeVisible();
  await expect(page.getByText('Secondary Outburst:')).toBeVisible();
  await expect(page.locator('.info-list').filter({ hasText: 'laser sight passive' })).toContainText('Leaded Gas');
});

test('header history button opens the changelog', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Changelog and version history' }).click();
  await expect(page).toHaveURL(/\/changelog$/);
  await expect(page.getByRole('heading', { name: 'Changelog', level: 1 })).toBeVisible();
  await expect(page.locator('.changelog-list')).toContainText('Secondary Kinship starts at 3 buffs for everyone');
  await expect(page.locator('.changelog-list')).toContainText('2112260600');
});

test('changing attack mode waits for the Simular button', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await pickCombo(page, 'attackSel', '1');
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
