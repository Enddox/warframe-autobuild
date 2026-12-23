import { describe, expect, it } from 'vitest';
import { MODS_DATA } from '../../data';
import type { Mod } from '../../types/warframe';
import { fxText } from './model';

function allMods(): Array<{ fam: string; m: Mod }> {
  const out: Array<{ fam: string; m: Mod }> = [];
  for (const [fam, f] of Object.entries(MODS_DATA.families)) {
    for (const m of f.mods as Mod[]) out.push({ fam, m });
  }
  return out;
}
const byName = (name: string) => allMods().find((x) => x.m.name === name)!.m;

describe('mod descriptions and conditions', () => {
  it('every mod has a concrete description (fx text or note) and condition restrictions are explicit', () => {
    const mods = allMods();
    expect(mods.length).toBeGreaterThan(400);
    for (const { fam, m } of mods) {
      const text = fxText(m, fam === 'melee');
      expect((text || m.note || '').trim().length, m.name + ' has no description').toBeGreaterThan(0);
    }
    for (const { fam, m } of mods) {
      if (m.conditional) {
        expect(m.condition, m.name + ' is conditional but has no condition text').toBeTruthy();
        expect((m.condition || '').length, m.name + ' condition is too vague').toBeGreaterThan(12);
        expect(fxText(m, fam === 'melee'), m.name + ' fx text hides its condition').toContain('Condition: ' + m.condition);
      }
    }
  });

  it('Galvanized Diffusion states the On Kill condition and stack limit in its slot text', () => {
    const m = byName('Galvanized Diffusion');
    expect(m.conditional).toBe(true);
    const text = fxText(m);
    expect(text).toContain('+230% multishot');
    expect(text).toContain('Condition:');
    expect(text).toContain('On Kill: +30% multishot for 20 s, stacks up to 4x');
    expect(text).toContain('+110% multishot is always active');
  });

  it('states conditions for all conditional families (weapons, warframes, arcanes, focus, melee)', () => {
    for (const name of [
      'Argon Scope', 'Catalyzer Link', 'Galvanized Chamber', 'Spectral Serration', 'Split Flights',
      'Galvanized Hell', 'Motus Setup', 'Leaded Gas', 'Galvanized Crosshairs', 'Embedded Catalyzer',
      'Galvanized Shot', 'Pressurized Magazine', 'Blood Rush', 'Condition Overload', 'Galvanized Steel',
      'Proton Snap', 'Strain Infection', 'Weeping Wounds',
    ]) {
      const m = byName(name);
      expect(m.conditional, name).toBe(true);
      expect(fxText(m), name).toContain('Condition:');
    }
  });

  it('shows non-conditional restrictions too (trigger, weapon class, weak point requirement)', () => {
    expect(fxText(byName('Semi-Rifle Cannonade'))).toContain('Semi-Auto trigger only');
    expect(fxText(byName('Semi-Pistol Cannonade'))).toContain('Semi-Auto triggers only');
    expect(fxText(byName('Primary Acuity'))).toContain('Weak point hits is above 0%');
    expect(fxText(byName('Target Acquired'))).toContain('Sniper Rifles only');
    expect(fxText(byName('Amalgam Daikyu Target Acquired'))).toContain('Daikyu and Daikyu Prime only');
    expect(fxText(byName('Spring-Loaded Broadhead'))).toContain('15 m or farther');
    expect(fxText(byName('Tainted Mag'))).toContain('Cannot be equipped on Bows');
    expect(fxText(byName('Charged Chamber'))).toContain('first shot from a full magazine');
  });

  it('uses clear stat labels instead of vague abbreviations', () => {
    expect(fxText(byName('Serration'))).toBe('+165% base damage');
    expect(fxText(byName('Point Strike'))).toBe('+150% critical chance');
    expect(fxText(byName('Vital Sense'))).toBe('+120% critical damage');
    expect(fxText(byName('Primary Acuity'))).toContain('+350% weak point critical chance');
    expect(fxText(byName('Primary Acuity'))).toContain('multishot cannot be modified');
  });
});
