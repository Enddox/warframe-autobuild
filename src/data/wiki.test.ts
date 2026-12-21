import { describe, expect, it } from 'vitest';
import { all } from '../lib/catalog';
import { ARCANES_DATA, ENEMIES_DATA, MODS_DATA, WIKI_DATA } from './index';
import { MISSING_ARCANES } from '../pages/ModelInfoPage';

const wikiUrl = /^https:\/\/wiki\.warframe\.com\/w\//;

describe('stored wiki links', () => {
  it('has a wiki URL for every weapon, including special page names', () => {
    expect(all.length).toBeGreaterThan(0);
    for (const w of all) expect(w.wiki, w.name).toMatch(wikiUrl);
    expect(all.find((w) => w.name === 'Vinquibus (Primary)')?.wiki).toBe('https://wiki.warframe.com/w/Vinquibus');
    expect(all.find((w) => w.name === 'Vinquibus (Melee)')?.wiki).toBe('https://wiki.warframe.com/w/Vinquibus');
    expect(all.find((w) => w.name === 'Dark Split-Sword (Heavy Blade)')?.wiki).toBe('https://wiki.warframe.com/w/Dark_Split-Sword');
    expect(all.find((w) => w.name === 'Dark Split-Sword (Dual Swords)')?.wiki).toBe('https://wiki.warframe.com/w/Dark_Split-Sword');
    expect(all.find((w) => w.name === 'Rain & Shine')?.wiki).toBe('https://wiki.warframe.com/w/Rain_%26_Shine');
  });

  it('has a wiki URL for every mod, set, arcane and faction', () => {
    for (const family of Object.values(MODS_DATA.families)) {
      for (const m of family.mods) expect(m.wiki, m.name).toMatch(wikiUrl);
    }
    for (const [name, set] of Object.entries(MODS_DATA.sets)) expect(set.wiki, name).toMatch(wikiUrl);
    for (const a of ARCANES_DATA.arcanes) expect(a.wiki, a.name).toMatch(wikiUrl);
    for (const [name, f] of Object.entries(ENEMIES_DATA.factions)) {
      expect(f.wiki, name).toMatch(wikiUrl);
      expect(f.wikiDamage, name).toMatch(wikiUrl);
    }
  });

  it('keeps canonical names for apostrophes, factions and shared wiki sources', () => {
    const hells = Object.values(MODS_DATA.families).flatMap((f) => f.mods).find((m) => m.name === 'Hell’s Chamber');
    expect(hells?.wiki).toBe("https://wiki.warframe.com/w/Hell's_Chamber");
    expect(MODS_DATA.sets.Kinbound.wiki).toBe('https://wiki.warframe.com/w/Kinbound_Set');
    expect(ENEMIES_DATA.factions.Sentient.wiki).toBe('https://wiki.warframe.com/w/Sentient');
    expect(ENEMIES_DATA.factions.Sentient.wikiDamage).toBe('https://wiki.warframe.com/w/Damage/Sentient');
    expect(ENEMIES_DATA.factions['Fornax Drowners'].wikiDamage).toBe('https://wiki.warframe.com/w/Damage/Fornax_Drowners');
    expect(WIKI_DATA.home).toBe('https://wiki.warframe.com/');
    expect(WIKI_DATA.sources['Update 45: Tau']).toBe('https://wiki.warframe.com/w/Update_45:_Tau');
    for (const url of Object.values(WIKI_DATA.sources)) expect(url).toMatch(wikiUrl);
    expect(MISSING_ARCANES).toHaveLength(0);
    expect(Object.keys(WIKI_DATA.missingArcanes)).toHaveLength(0);
    expect(ARCANES_DATA.arcanes).toHaveLength(51);
    expect(ARCANES_DATA.arcanes.filter((a) => a.modeled === false).map((a) => a.name).sort()).toEqual(['Primary Compression', 'Primary Darkshot', 'Primary Debilitate', 'Secondary Outburst', 'Secondary Surge']);
    for (const a of ARCANES_DATA.arcanes.filter((x) => x.modeled === false)) {
      expect(a.effect, a.name).toBeTruthy();
      expect(a.disabledReason, a.name).toBeTruthy();
      expect(a.note, a.name).toContain('Not modeled');
    }
    for (const name of ['Primary Frostbite', 'Primary Plated Round', 'Melee Duplicate', 'Melee Doughty', 'Longbow Sharpshot', 'Shotgun Vendetta']) {
      const a = ARCANES_DATA.arcanes.find((x) => x.name === name)!;
      expect(a.wiki, name).toBe('https://wiki.warframe.com/w/' + name.replace(/ /g, '_'));
    }
  });
});
