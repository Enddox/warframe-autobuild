import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const routes: Array<[string, string]> = [
  ['/', 'Warframe Autobuild'],
  ['/weapons?slot=Primary&q=strun', 'Weapon table'],
  ['/detail?weapon=Strun%20Wraith&slot=Primary', 'Strun Wraith'],
  ['/build?weapon=Strun%20Wraith&slot=Primary&inc=1,0,0', 'Mod autobuild'],
  ['/riven-compare', 'Compare two Rivens'],
  ['/info', 'What’s modeled and what isn’t'],
  ['/changelog', 'Changelog'],
];

for (const [path, heading] of routes) {
  test(`${path} has no serious accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, exact: true, level: path === '/detail?weapon=Strun%20Wraith&slot=Primary' ? 2 : 1 })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    const summary = blocking.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 5),
    }));
    expect(blocking, JSON.stringify(summary, null, 2)).toEqual([]);
  });
}
