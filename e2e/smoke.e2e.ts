import { expect, test, type Page } from '@playwright/test';

async function pickCombo(page: Page, id: string, value: string) {
  await page.locator('#' + id).click();
  const list = page.locator('.listbox:not([hidden])');
  await expect(list).toBeVisible();
  await list.locator(`[data-opt-value="${value.replace(/"/g, '\\"')}"]`).click();
  await expect(list).toBeHidden();
}

async function openBuild(page: Page, query: string) {
  await page.goto('/build?' + query);
  await expect(page.locator('#simBtn')).toBeVisible();
  await page.locator('#simBtn').click();
  await expect(page.locator('.arcane-slot')).toBeVisible();
  await expect(page.locator('.cmp')).toBeVisible();
}

function cleanSlotNames(texts: string[]) {
  return texts.map((t) => t.replace(/≈/g, '').replace(/\s*\([^)]*% DPS[^)]*\)\s*$/, '').trim());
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
  await expect(cmp).toContainText('79,005');
  await expect(cmp).toContainText('66%');
  await expect(cmp).toContainText('5.13');
  await expect(page.locator('.slots')).toContainText('Galvanized Hell');
  await expect(page.locator('.slots')).toContainText('Galvanized Savvy');
  await expect(page.locator('.slots')).toContainText('Repeater Clip');
  await expect(page.locator('.slots')).toContainText('Primed Ammo Stock');
  await expect(page.locator('svg.chart')).toBeVisible();
  await expect(page.locator('.simstats').filter({ hasText: 'Kills in 60 s' })).toBeVisible();
});

test('faction choice restricts enemy stats to the faction', async ({ page }) => {
  await page.goto('/build?weapon=Skana&slot=Melee');
  await expect(page.locator('#cShield')).toBeDisabled();
  await expect(page.locator('#cShield')).toHaveValue('0');
  await expect(page.locator('#enemyHint')).toContainText('Regular Grineer units use health and armor and have no shields');
  await pickCombo(page, 'cFaction', 'Infested');
  await expect(page.locator('#cShield')).toBeDisabled();
  await expect(page.locator('#cArmor')).toBeEnabled();
  await pickCombo(page, 'cFaction', 'Corpus');
  await expect(page.locator('#cShield')).toBeEnabled();
  await page.locator('#cShield').fill('120');
  await expect(page).toHaveURL(/cs=120/);
  await expect(page.locator('#enemyHint')).toContainText('armor is valid only on armored exceptions');
  await pickCombo(page, 'cFaction', 'Grineer');
  await expect(page.locator('#cShield')).toBeDisabled();
  await expect(page.locator('#cShield')).toHaveValue('0');
  await expect(page).not.toHaveURL(/cs=120/);
  await expect(page).toHaveURL(/cs=0/);
  await pickCombo(page, 'cFaction', 'Sentient');
  await expect(page.locator('#cShield')).toBeEnabled();
  await expect(page.locator('#cArmor')).toBeEnabled();
  await expect(page.locator('#enemyHint')).toContainText('Eidolons');
  await page.goto('/build?weapon=Skana&slot=Melee&cf=The%20Murmur&cs=300&ca=200');
  await expect(page.locator('#cShield')).toBeDisabled();
  await expect(page.locator('#cShield')).toHaveValue('0');
  await expect(page.locator('#cArmor')).toHaveValue('200');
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
  await expect(page.locator('.cmp')).toContainText('489.6%');
});

test('build supports a stack arcane and shows simulation stats', async ({ page }) => {
  await page.goto('/build?weapon=Lex%20Prime&slot=Secondary&arc=Secondary%20Enervate');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toContainText('18,783');
  await expect(page.locator('.slots')).toContainText('Condition: On Kill: +30% multishot for 20 s, stacks up to 4x');
  await expect(page.locator('.slots')).toContainText('+110% multishot is always active');
  await expect(page.locator('.slots')).toContainText('Condition: On Kill: +40% direct damage per unique status type for 14 s');
  await expect(page.locator('.stackstats')).toContainText(/Stacks reached during simulation \(all \d+ runs\):/);
  await expect(page.locator('.stackstats')).toContainText('Secondary Enervate:');
  await expect(page.locator('.stackstats')).toContainText('Galvanized Shot:');
  await expect(page.locator('.stackstats')).toContainText('Direct damage per unique status type');
  await expect(page.locator('.stackstats')).toContainText('/ 3 stacks');
  await expect(page.locator('.stackstats .stack').filter({ hasText: 'Galvanized Shot:' })).toHaveAttribute('title', /per unique status type/);
  await expect(page.locator('svg.chart')).toBeVisible();
  await expect(page.locator('.chart-tabs')).toContainText('Representative run #1');
  await page.locator('.chart-tabs .seg').filter({ hasText: 'Statuses' }).click();
  await expect(page.locator('svg.chart')).toBeVisible();
  await page.locator('.chart-tabs .seg').filter({ hasText: 'Buffs' }).click();
  await expect(page.locator('svg.chart')).toBeVisible();
  await expect(page.locator('.legend')).toContainText('Secondary Enervate');
});

test('enemy shield gate switch is optional, updates the URL and drives the simulation', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&cf=Corpus&ch=300&cs=500&ca=0&cb=8&level=60');
  const sw = page.locator('#shieldMechSwitch');
  await expect(sw).not.toBeChecked();
  await expect(page).not.toHaveURL(/sg=1/);
  await page.getByText('Enemy shield gate & recharge (approx.)', { exact: true }).click();
  await expect(sw).toBeChecked();
  await expect(page).toHaveURL(/sg=1/);
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  const panel = page.locator('.panel').filter({ hasText: 'Fight simulation' });
  await expect(panel).toContainText('shield gate and recharge switch is on', { timeout: 45000 });
  await page.reload();
  await expect(page.locator('#shieldMechSwitch')).toBeChecked();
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

test('slot % DPS is a simulated paired marginal and the Riven shows it too', async ({ page }) => {
  await page.goto('/build?weapon=Lex%20Prime&slot=Secondary&rv=1&rvsc=145&rvms=191');
  await page.locator('#simBtn').click();
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('.slot.riven-slot')).toContainText('Your Riven');
  // Wait until the paired simulation finishes refining every slot (async, precision-first).
  await expect(page.locator('.slots')).toHaveAttribute('data-marginal', 'done', { timeout: 90000 });
  const rivenName = page.locator('.slot.riven-slot .name');
  await expect(rivenName).toContainText(/\(\+[\d.]+% DPS ±[\d.]+\)/);
  await expect(rivenName.locator('.slot-pct')).toHaveAttribute('title', /Simulated paired marginal/);
  // A normal mod slot shows the same simulated format (no longer the old stock-normalized analytic count).
  const modName = page.locator('.slots .slot').filter({ hasText: 'Galvanized Shot' }).locator('.name');
  await expect(modName).toContainText(/\(\+[\d.]+% DPS ±[\d.]+\)/);
  await expect(page.locator('.slot-pct-note')).toContainText('paired simulated marginal');
  await expect(page.locator('.slot-pct-note')).toContainText('not additive across slots');
});

test('Riven compare page chooses a weapon, compares two Rivens and reports the winner', async ({ page }) => {
  await page.goto('/riven-compare');
  await expect(page.getByRole('heading', { name: 'Compare two Rivens', level: 1 })).toBeVisible();
  await expect(page.locator('#compareBtn')).toBeDisabled();
  await expect(page.locator('#compareHint')).toContainText('Choose a weapon first');
  await page.locator('#cmpWeaponSearch').fill('Lex Prime');
  await page.locator('.listbox:not([hidden]) li').filter({ hasText: 'Lex Prime' }).first().click();
  await expect(page.locator('#cmpWeaponSearch')).toHaveValue('Lex Prime');
  await expect(page.locator('#compareBtn')).toBeDisabled();
  // The player chooses the arcane here (same selector and conditional controls as Mod autobuild).
  await expect(page.locator('.compare-arcane-slot')).toBeVisible();
  await pickCombo(page, 'arcSel', 'Cascadia Overcharge');
  await expect(page.locator('#arcOverchargeChk')).toBeChecked();
  await expect(page.locator('.compare-arcane-slot .fx')).toContainText('currently on');
  await page.locator('.compare-arcane-slot').getByText('Overshields active', { exact: true }).click();
  await expect(page.locator('#arcOverchargeChk')).not.toBeChecked();
  await expect(page).toHaveURL(/overcharge=0/);
  await pickCombo(page, 'arcSel', 'Secondary Enervate');
  await expect(page.locator('.compare-arcane-slot .fx')).toContainText('reset after 6');
  await expect(page).toHaveURL(/arc=Secondary\+Enervate/);
  await page.locator('#arvsc').fill('145');
  await page.locator('#arvms').fill('191');
  await page.locator('#brvcc').fill('120');
  await page.locator('#brvcd').fill('80');
  await expect(page.locator('#compareBtn')).toBeEnabled();
  await page.locator('#compareBtn').click();
  await expect(page.locator('.compare-verdict')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('.compare-verdict')).toContainText('Riven A wins');
  await expect(page.locator('.compare-verdict')).toContainText(/DPS ±\d/);
  await expect(page.locator('.compare-target')).toContainText('Grineer · level 60');
  await expect(page.locator('.compare-card[data-riven="a"]')).toContainText('Winner');
  await expect(page.locator('.compare-card[data-riven="a"]')).toContainText('Effective DPS vs this enemy');
  await expect(page.locator('.compare-card[data-riven="a"] .slot-pct')).toContainText(/% DPS ±/);
  await expect(page.locator('.compare-card[data-riven="b"] .slot-pct')).toContainText(/% DPS ±/);
  await expect(page.locator('.compare-card[data-riven="a"] .compare-build')).toContainText('Your Riven');
  await expect(page.locator('.compare-card[data-riven="b"] .compare-build')).toContainText('Your Riven');
  await expect(page.locator('.compare-method')).toContainText('precision-first autobuild');
  await expect(page.locator('.compare-method')).toContainText('Both builds use the selected arcane Secondary Enervate');
  await expect(page).toHaveURL(/riven-compare\?.*weapon=Lex\+Prime.*arc=Secondary\+Enervate.*overcharge=0.*arvsc=145.*arvms=191.*brvcc=120.*brvcd=80/);
});

test('Riven compare shows the Incarnon Genesis buffs for Strun variants and uses them', async ({ page }) => {
  await page.goto('/riven-compare?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0&arvsc=145&arvms=191&brvsc=100&brvms=150');
  await expect(page.getByRole('heading', { name: 'Incarnon Genesis · Strun Wraith' })).toBeVisible();
  await expect(page.locator('#incEvo2')).toHaveValue(/Blazing Barrel/);
  await expect(page.locator('#incEvo3')).toHaveValue(/Rapid Reinforcement/);
  await expect(page.locator('#incEvo4')).toHaveValue(/Elemental Balance/);
  await expect(page.locator('.panel').filter({ hasText: 'Incarnon Genesis · Strun Wraith' })).toContainText('EVO4 base critical chance applies to both forms');
  await expect(page).toHaveURL(/inc=1%2C0%2C0/);
  await page.locator('#compareBtn').click();
  await expect(page.locator('.compare-verdict')).toBeVisible({ timeout: 90000 });
  await expect(page.locator('.compare-verdict')).toContainText(/Riven [AB] wins/);
  await expect(page.locator('.compare-card[data-riven="a"] .slot-pct')).toContainText(/% DPS ±/);
  await expect(page.locator('.compare-card[data-riven="b"] .slot-pct')).toContainText(/% DPS ±/);
  await expect(page.locator('.compare-card[data-riven="a"]')).toContainText('Effective DPS vs this enemy');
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
  await expect(info.getByRole('link', { name: 'Primary Frostbite', exact: true })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Primary_Frostbite');
  await expect(info.getByRole('link', { name: 'Melee Doughty', exact: true })).toHaveAttribute('href', 'https://wiki.warframe.com/w/Melee_Doughty');
  await expect(info.locator('.info-tag-link[href="https://wiki.warframe.com/w/Synth_Charge"]')).toHaveText(/Synth Charge/);
  await expect(info.locator('.info-tag-disabled[href="https://wiki.warframe.com/w/Combo_Fury"]')).toHaveAttribute('title', /Disabled: not modeled.*Glaive/);
  await expect(info.locator('.info-tag-disabled[href="https://wiki.warframe.com/w/Guided_Ordnance"]')).toBeVisible();
  await expect(info).toContainText('ignore magazine capacity bonuses');
  const disabled = info.locator('#disabled-arcanes');
  await expect(disabled.getByRole('heading', { name: 'Disabled weapon arcanes' })).toBeVisible();
  await expect(disabled.locator('.info-disabled-card')).toHaveCount(5);
  await expect(disabled).toContainText('show up in red in the dropdown');
  const expectedDisabled: Array<[string, string, RegExp]> = [
    ['Secondary Outburst', 'Secondary', /no melee combo count/],
    ['Secondary Surge', 'Secondary', /Energy/],
    ['Primary Darkshot', 'Primary', /invisibility/],
    ['Primary Debilitate', 'Primary', /stack caps/],
    ['Primary Compression', 'Primary', /explosion radius/],
  ];
  for (const [name, slot, why] of expectedDisabled) {
    const card = disabled.locator('.info-disabled-card').filter({ hasText: name });
    await expect(card, name).toHaveCount(1);
    await expect(card.getByRole('link', { name, exact: true })).toHaveAttribute('href', 'https://wiki.warframe.com/w/' + name.replace(/ /g, '_'));
    await expect(card.locator('.info-slot-tag')).toHaveText(slot);
    await expect(card).toContainText('Rank 5 effect');
    await expect(card).toContainText('Why it is disabled');
    await expect(card.locator('.info-disabled-facts')).toContainText(why);
  }
  await expect(info.getByRole('link', { name: 'Weapon arcane coverage' }).first()).toHaveAttribute('href', '#weapon-arcane-coverage');
  await expect(info.getByText('0 weapon arcanes not in the app yet')).toBeVisible();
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
  await expect(hs).toContainText('+275% base damage');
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
  await expect(page.locator('.arcane-slot')).toContainText('% DPS ±');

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
  await expect(page.locator('.arcane-slot')).toContainText('% DPS ±');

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

test('all primary, longbow, shotgun and melee arcanes are in the selector', async ({ page }) => {
  const primary = ['Primary Frostbite', 'Primary Plated Round', 'Primary Exhilarate', 'Primary Obstruct', 'Primary Blight', 'Primary Crux', 'Primary Bulwark', 'Primary Debilitate', 'Primary Overcharge', 'Primary Compression', 'Primary Deadhead', 'Primary Dexterity', 'Primary Merciless', 'Fractalized Reset'];
  const melee = ['Melee Afflictions', 'Melee Doughty', 'Melee Careen', 'Melee Assimilation', 'Melee Animosity', 'Melee Crescendo', 'Melee Duplicate', 'Melee Exposure', 'Melee Fortification', 'Melee Influence', 'Melee Retaliation', 'Melee Vortex', 'Melee Scourge'];

  await openBuild(page, 'weapon=Soma%20Prime&slot=Primary&arc=Primary%20Frostbite');
  await page.locator('#arcSel').click();
  let list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value]')).toHaveCount(16);
  for (const name of primary) await expect(list.locator(`[data-opt-value="${name}"]`), name).toBeVisible();
  await expect(list.locator('[data-opt-value="Primary Darkshot"]')).toBeVisible();
  const debilitate = list.locator('[data-opt-value="Primary Debilitate"]');
  await expect(debilitate).toHaveClass(/opt-disabled/);
  await expect(debilitate).toHaveAttribute('aria-disabled', 'true');
  await expect(debilitate).toHaveAttribute('title', /Not modeled/);
  await expect(debilitate).toHaveCSS('color', 'rgb(255, 81, 81)');
  await debilitate.click({ force: true });
  await expect(page.locator('#arcSel')).toHaveValue('Primary Frostbite');
  await expect(list.locator('[data-opt-value="Primary Compression"]')).toHaveClass(/opt-disabled/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.arcane-slot .fx')).toContainText('On applying a Cold status effect');
  await expect(page.locator('.arcane-slot a.wiki-link')).toHaveAttribute('href', 'https://wiki.warframe.com/w/Primary_Frostbite');

  // Longbow Sharpshot fits Bows only, not crossbows.
  await openBuild(page, 'weapon=Paris%20Prime&slot=Primary&arc=Longbow%20Sharpshot');
  await page.locator('#arcSel').click();
  list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value]')).toHaveCount(17);
  await expect(list.locator('[data-opt-value="Longbow Sharpshot"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.arcane-slot .fx')).toContainText('next shot deals +300% damage');

  await openBuild(page, 'weapon=Zhuge%20Prime&slot=Primary');
  await page.locator('#arcSel').click();
  list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value]')).toHaveCount(16);
  await expect(list.locator('[data-opt-value="Longbow Sharpshot"]')).toHaveCount(0);
  await expect(list.locator('[data-opt-value="Shotgun Vendetta"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await openBuild(page, 'weapon=Strun%20Wraith&slot=Primary&arc=Shotgun%20Vendetta');
  await page.locator('#arcSel').click();
  list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value]')).toHaveCount(18);
  await expect(list.locator('[data-opt-value="Shotgun Vendetta"]')).toBeVisible();
  await expect(list.locator('[data-opt-value="Longbow Sharpshot"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.arcane-slot .fx')).toContainText('within 5 m with a shotgun');
  await expect(page.locator('.arcane-slot a.wiki-link')).toHaveAttribute('href', 'https://wiki.warframe.com/w/Shotgun_Vendetta');

  await openBuild(page, 'weapon=Skana&slot=Melee&arc=Melee%20Exposure');
  await page.locator('#arcSel').click();
  list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value]')).toHaveCount(14);
  for (const name of melee) await expect(list.locator(`[data-opt-value="${name}"]`), name).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.arcane-slot .fx')).toContainText('Corrosive Damage per stack');
  await pickCombo(page, 'arcSel', 'Melee Doughty');
  await expect(page.locator('.arcane-slot .fx')).toContainText('Puncture share');
  await expect(page.locator('.arcane-slot a.wiki-link')).toHaveAttribute('href', 'https://wiki.warframe.com/w/Melee_Doughty');
});

test('new conditional arcanes start on and at max, and the URL stores only deviations', async ({ page }) => {
  await openBuild(page, 'weapon=Soma%20Prime&slot=Primary&arc=Primary%20Overcharge');
  await expect(page.locator('#arcPrimaryOverchargeChk')).toBeChecked();
  await expect(page.locator('#arcPrimaryOverchargeEnergy')).toHaveValue('1000');
  await expect(page.locator('.arcane-slot .fx')).toContainText('+350% Multishot');
  await page.locator('.arcane-slot').getByText('Energy above 90%', { exact: true }).click();
  await expect(page.locator('#arcPrimaryOverchargeChk')).not.toBeChecked();
  await expect(page).toHaveURL(/primaryovercharge=0/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('+0% Multishot');
  await page.locator('#arcPrimaryOverchargeEnergy').fill('500');
  await expect(page).toHaveURL(/maxenergy=500/);
  await page.locator('.arcane-slot').getByText('Energy above 90%', { exact: true }).click();
  await expect(page.locator('#arcPrimaryOverchargeChk')).toBeChecked();
  await expect(page.locator('.arcane-slot .fx')).toContainText('+175% Multishot');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/, { timeout: 15000 });
  await expect(page.locator('.cmp')).toBeVisible();

  await openBuild(page, 'weapon=Soma%20Prime&slot=Primary&arc=Primary%20Bulwark');
  await expect(page.locator('#arcBulwarkArmor')).toHaveValue('1500');
  await expect(page.locator('.arcane-slot .fx')).toContainText('+500% damage');
  await page.locator('#arcBulwarkArmor').fill('1200');
  await expect(page).toHaveURL(/wfarmor=1200/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('+200% damage');
  await page.locator('#arcBulwarkArmor').fill('1000');
  await expect(page.locator('.arcane-slot .fx')).toContainText('+0% damage');

  await openBuild(page, 'weapon=Soma%20Prime&slot=Primary&arc=Fractalized%20Reset');
  await expect(page.locator('#arcFractalChk')).toBeChecked();
  await expect(page.locator('.arcane-slot .fx')).toContainText('currently on');
  await page.locator('.arcane-slot').getByText('Ability cast in last 5 s', { exact: true }).click();
  await expect(page.locator('#arcFractalChk')).not.toBeChecked();
  await expect(page).toHaveURL(/fractal=0/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('currently off');

  await openBuild(page, 'weapon=Strun%20Wraith&slot=Primary&arc=Shotgun%20Vendetta');
  await expect(page.locator('#arcVendettaChk')).toBeChecked();
  await expect(page.locator('.arcane-slot .fx')).toContainText('currently on');
  await page.locator('.arcane-slot').getByText('Kill within 5 m (sustained)', { exact: true }).click();
  await expect(page.locator('#arcVendettaChk')).not.toBeChecked();
  await expect(page).toHaveURL(/vendetta=0/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('currently off');

  await openBuild(page, 'weapon=Skana&slot=Melee&arc=Melee%20Exposure');
  await expect(page.locator('#arcExposureStacks')).toHaveValue('4');
  await expect(page.locator('.arcane-slot .fx')).toContainText('+240% Corrosive');
  await page.locator('#arcExposureStacks').fill('2');
  await expect(page).toHaveURL(/exposure=2/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('+120% Corrosive');

  await openBuild(page, 'weapon=Skana&slot=Melee&arc=Melee%20Retaliation');
  await expect(page.locator('#arcRetaliationShields')).toHaveValue('2800');
  await expect(page.locator('#arcRetaliationOvershields')).toHaveValue('1600');
  await expect(page.locator('.arcane-slot .fx')).toContainText('+540% damage');
  await page.locator('#arcRetaliationShields').fill('700');
  await page.locator('#arcRetaliationOvershields').fill('300');
  await expect(page).toHaveURL(/shields=700/);
  await expect(page).toHaveURL(/overshields=300/);
  await expect(page.locator('.arcane-slot .fx')).toContainText('+105% damage');
});

test('magazine capacity mods are active and Combo Fury stays disabled', async ({ page }) => {
  await openBuild(page, 'weapon=Lex%20Prime&slot=Secondary');
  await page.locator('details.how').last().locator('summary').click();
  let lib = page.locator('details.how').last();
  const rowByHref = (root: typeof lib, href: string) => root.locator('tr').filter({ has: page.locator(`a.wiki-link[href="${href}"]`) });
  const slip = rowByHref(lib, 'https://wiki.warframe.com/w/Slip_Magazine');
  await expect(slip).toHaveCount(1);
  await expect(slip).not.toHaveClass(/row-disabled/);
  await expect(slip).toContainText('+30% magazine capacity');
  await expect(slip).toContainText('Checked');
  const primedSlip = rowByHref(lib, 'https://wiki.warframe.com/w/Primed_Slip_Magazine');
  await expect(primedSlip).not.toHaveClass(/row-disabled/);
  await expect(primedSlip).toContainText('+55% magazine capacity');
  await expect(primedSlip).toContainText('Primed Slip Magazine');

  await openBuild(page, 'weapon=Paris%20Prime&slot=Primary');
  await page.locator('details.how').last().locator('summary').click();
  lib = page.locator('details.how').last();
  const tainted = rowByHref(lib, 'https://wiki.warframe.com/w/Tainted_Mag');
  await expect(tainted).toContainText('Not usable on this weapon');
  const warp = rowByHref(lib, 'https://wiki.warframe.com/w/Magazine_Warp');
  await expect(warp).toContainText('I don’t have this');
  await expect(warp).toContainText('+30% magazine capacity');

  await openBuild(page, 'weapon=Skana&slot=Melee');
  await page.locator('details.how').last().locator('summary').click();
  lib = page.locator('details.how').last();
  const combo = rowByHref(lib, 'https://wiki.warframe.com/w/Combo_Fury');
  await expect(combo).toHaveClass(/row-disabled/);
  await expect(combo).toHaveAttribute('title', /Disabled: not modeled/);
  await expect(combo).toContainText('Glaive mod');
});

test('Strun and Strun Prime use their own Incarnon Genesis evolutions', async ({ page }) => {
  await page.goto('/build?weapon=Strun%20Prime&slot=Primary&inc=0,0,1');
  await expect(page.getByRole('heading', { name: 'Incarnon Genesis · Strun Prime' })).toBeVisible();
  await expect(page.locator('#incEvo2')).toHaveValue(/Tenno Targeting · \+2 dmg\/pellet/);
  await expect(page.locator('#incEvo4')).toHaveValue(/Commodore's Fortune · \+12% base crit/);
  await expect(page.locator('.panel').filter({ hasText: 'Incarnon Genesis · Strun Prime' })).toContainText('EVO4 base critical chance applies to both forms');
  await page.goto('/build?weapon=Strun&slot=Primary&inc=0,0,0');
  await expect(page.getByRole('heading', { name: 'Incarnon Genesis · Strun' })).toBeVisible();
  await expect(page.locator('#incEvo2')).toHaveValue(/Tenno Targeting · \+54 dmg\/pellet/);
  await expect(page.locator('#incEvo3')).toHaveValue(/Rapid Reinforcement · \+60% reload/);
  await page.goto('/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,2');
  await expect(page.locator('#incEvo2')).toHaveValue(/Blazing Barrel · \+24 dmg\/pellet, \+0.25 multishot/);
});

test('primary mod tree is in the library and Exilus slot', async ({ page }) => {
  await openBuild(page, 'weapon=Braton&slot=Primary');
  await page.locator('details.how').last().locator('summary').click();
  let lib = page.locator('details.how').last();
  const rowByHref = (root: typeof lib, href: string) => root.locator('tr').filter({ has: page.locator(`a.wiki-link[href="${href}"]`) });
  const apt = rowByHref(lib, 'https://wiki.warframe.com/w/Galvanized_Aptitude');
  await expect(apt).toHaveCount(1);
  await expect(apt).not.toHaveClass(/row-disabled/);
  await expect(apt).toContainText('+80% status chance');
  const heavy = rowByHref(lib, 'https://wiki.warframe.com/w/Heavy_Caliber');
  await expect(heavy).not.toHaveClass(/row-disabled/);
  await expect(heavy).toContainText('+165% base damage');
  await expect(lib).not.toContainText('Apex Predator');
  await page.locator('#exilusSel').click();
  let list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value="Terminal Velocity"]')).toBeVisible();
  await expect(list.locator('[data-opt-value="Stabilizer"]')).toBeVisible();
  await page.keyboard.press('Escape');

  await openBuild(page, 'weapon=Strun%20Wraith&slot=Primary');
  await page.locator('details.how').last().locator('summary').click();
  lib = page.locator('details.how').last();
  const blaze = rowByHref(lib, 'https://wiki.warframe.com/w/Blaze');
  await expect(blaze).not.toHaveClass(/row-disabled/);
  await expect(blaze).toContainText('+60% base damage');
  const galvHell = rowByHref(lib, 'https://wiki.warframe.com/w/Galvanized_Hell');
  await expect(galvHell).not.toHaveClass(/row-disabled/);
  await expect(galvHell).toContainText('+110% multishot');

  await openBuild(page, 'weapon=Paris%20Prime&slot=Primary');
  await page.locator('details.how').last().locator('summary').click();
  lib = page.locator('details.how').last();
  const split = rowByHref(lib, 'https://wiki.warframe.com/w/Split_Flights');
  await expect(split).not.toHaveClass(/row-disabled/);
  await expect(split).toContainText('+100% multishot');
  await page.locator('#exilusSel').click();
  list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value="Arrow Mutation"]')).toBeVisible();
  await expect(list.locator('[data-opt-value="Terminal Velocity"]')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('melee mod tree is in the library and Exilus slot', async ({ page }) => {
  await openBuild(page, 'weapon=Skana&slot=Melee');
  await page.locator('details.how').last().locator('summary').click();
  let lib = page.locator('details.how').last();
  const rowByHref = (root: typeof lib, href: string) => root.locator('tr').filter({ has: page.locator(`a.wiki-link[href="${href}"]`) });
  const co = rowByHref(lib, 'https://wiki.warframe.com/w/Condition_Overload');
  await expect(co).toHaveCount(1);
  await expect(co).not.toHaveClass(/row-disabled/);
  await expect(co).toContainText('+80% direct damage per unique status type');
  const steel = rowByHref(lib, 'https://wiki.warframe.com/w/Sacrificial_Steel');
  await expect(steel).not.toHaveClass(/row-disabled/);
  await expect(steel).toContainText('+220% critical chance');
  await expect(steel).toContainText('×1.33 damage to Sentient');
  const blood = rowByHref(lib, 'https://wiki.warframe.com/w/Blood_Rush');
  await expect(blood).not.toHaveClass(/row-disabled/);
  await expect(blood).toContainText('+440% critical chance');
  await expect(blood).toContainText('12x Melee Combo');
  const reach = rowByHref(lib, 'https://wiki.warframe.com/w/Reach');
  await expect(reach).toHaveClass(/row-disabled/);
  await expect(reach).toContainText('Range does not change single-target time to kill');
  const amar = rowByHref(lib, "https://wiki.warframe.com/w/Amar's_Contempt");
  await expect(amar).toContainText('Not usable on this weapon');
  await expect(lib).not.toContainText('Counterweight');
  await page.locator('#exilusSel').click();
  let list = page.locator('.listbox:not([hidden])');
  const parry = list.locator('[data-opt-value="Parry"]');
  await expect(parry).toBeVisible();
  await expect(parry).toHaveAttribute('aria-disabled', 'true');
  await expect(list.locator('[data-opt-value="Whirlwind"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await openBuild(page, 'weapon=Glaive&slot=Melee');
  await page.locator('#exilusSel').click();
  list = page.locator('.listbox:not([hidden])');
  await expect(list.locator('[data-opt-value="Whirlwind"]')).toBeVisible();
  await page.keyboard.press('Escape');

  await openBuild(page, 'weapon=Skana&slot=Melee&fm=' + encodeURIComponent('Sacrificial Pressure,Sacrificial Steel'));
  await expect(page.locator('.slots')).toContainText('+138% base damage');
  await expect(page.locator('.slots')).toContainText('+275% critical chance');
  await expect(page.locator('.slots')).toContainText('×1.41 damage to Sentient');
  await expect(page.locator('section.panel').filter({ hasText: 'Sacrificial set' })).toContainText('2 of 2 pieces on this weapon');
  await expect(page.locator('section.panel').filter({ hasText: 'Sacrificial set' })).toContainText('This bonus is included in the calculation');
});

test('Auto arcanes searches conditional arcanes with their defaults on and at max', async ({ page }) => {
  // Skana's best melee arcane is Melee Retaliation with its shields/overshields conditions at their default maximums.
  await page.goto('/build?weapon=Skana&slot=Melee&autoarc=1');
  await page.locator('#simBtn').click();
  await expect(page.locator('#simBtn')).not.toHaveClass(/sim-loading|pending/);
  await expect(page.locator('.cmp')).toBeVisible();
  await expect(page.locator('#arcSel')).toHaveValue('Melee Retaliation');
  await expect(page.locator('#arcRetaliationShields')).toHaveValue('2800');
  await expect(page.locator('#arcRetaliationOvershields')).toHaveValue('1600');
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
  const disabledMod = modList.locator('[data-opt-value="Synth Charge"]');
  await expect(disabledMod).toHaveClass(/opt-disabled/);
  await expect(disabledMod).toHaveAttribute('title', /Not modeled/);
  await expect(disabledMod).toHaveCSS('color', 'rgb(255, 81, 81)');
  await disabledMod.click({ force: true });
  await expect(pick).not.toHaveValue('Synth Charge');
  await page.keyboard.press('Escape');

  await page.locator('details.how').last().locator('summary').click();
  const row = page.locator('details.how .lib tr').filter({ hasText: 'Synth Charge' }).first();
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
  await expect(page.locator('.notice.ok')).toContainText('Exhaustive search.', { timeout: 45000 });
  await expect(page.locator('.notice.ok')).toContainText('pick a larger budget');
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
  await expect(page.locator('.stackstats')).toContainText('Shotgun Chipflip (Heads):');
  await expect(page.locator('.stackstats')).toContainText('Shotgun Chipflip (Tails):');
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
  const disabled = page.locator('#disabled-arcanes');
  await expect(disabled.getByRole('heading', { name: 'Disabled weapon arcanes' })).toBeVisible();
  for (const name of ['Primary Darkshot', 'Secondary Surge', 'Secondary Outburst', 'Primary Debilitate', 'Primary Compression']) {
    const card = disabled.locator('.info-disabled-card').filter({ hasText: name });
    await expect(card.getByRole('heading', { level: 4, name })).toBeVisible();
    await expect(card).toContainText('Rank 5 effect');
    await expect(card).toContainText('Why it is disabled');
  }
  await expect(page.locator('.info-list').filter({ hasText: 'laser sight passive' })).toContainText('Leaded Gas');
});

test('header history button opens the changelog', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Changelog and version history' }).click();
  await expect(page).toHaveURL(/\/changelog$/);
  await expect(page.getByRole('heading', { name: 'Changelog', level: 1 })).toBeVisible();
  await expect(page.locator('.changelog-list')).toContainText('Hunter Munitions precision: conditional crit damage and conversion dedup');
  await expect(page.locator('.changelog-list')).toContainText('2612250428');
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
