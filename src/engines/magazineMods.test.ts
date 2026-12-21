import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { MODS_DATA } from '../data';
import { byKey } from '../lib/catalog';
import { applicable, conflicts, context, forcedModChoices, forcedModOptions } from '../lib/build/model';
import { parseBuildState } from '../lib/build/state';
import type { Mod } from '../types/warframe';

const allMods = Object.values(MODS_DATA.families).flatMap((f) => f.mods);
const mod = (name: string): Mod => {
  const m = allMods.find((x) => x.name === name);
  if (!m) throw new Error('missing mod ' + name);
  return m;
};
const enemy = (o: Record<string, unknown> = {}) => Object.assign({ overguard: 0, shield: 0, health: 1e6, armor: 0, mods: {} }, o);
function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 10, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0.2, rate0: 1, mag0: 20, reload0: 2,
    melee: false, primary: true, isBow: false, battery: false, noMagBonus: false,
  }, o);
}

const EXPECTED: Array<[string, string, Record<string, unknown>]> = [
  ['Magazine Warp', 'rifle', { mag: 0.3 }],
  ['Primed Magazine Warp', 'rifle', { mag: 0.55 }],
  ['Wildfire', 'rifle', { mag: 0.2, elem: 0.6, element: 'Heat' }],
  ['Tainted Mag', 'rifle', { mag: 0.66, rl: -0.33 }],
  ['Magnetic Capacity', 'rifle', { mag: 0.4, elem: 0.6, element: 'Magnetic' }],
  ['Ammo Stock', 'shotgun', { mag: 0.6 }],
  ['Primed Ammo Stock', 'shotgun', { mag: 1.1 }],
  ['Atomic Fallout', 'shotgun', { mag: 0.4, elem: 0.6, element: 'Radiation' }],
  ['Shotgun Elementalist', 'shotgun', { mag: 0.6, sdmg: 0.9 }],
  ['Burdened Magazine', 'shotgun', { mag: 0.6, rl: -0.18 }],
  ['Slip Magazine', 'pistol', { mag: 0.3 }],
  ['Primed Slip Magazine', 'pistol', { mag: 0.55 }],
  ['Ice Storm', 'pistol', { mag: 0.4, elem: 0.4, element: 'Cold' }],
  ['Tainted Clip', 'pistol', { mag: 0.6, rl: -0.3 }],
  ['Stockpiled Blight', 'pistol', { mag: 2 }],
];

describe('magazine capacity mods verified against the wiki', () => {
  it('stores every magazine capacity mod with its max-rank values, wiki link and verification', () => {
    for (const [name, fam, fields] of EXPECTED) {
      const m = MODS_DATA.families[fam].mods.find((x) => x.name === name);
      expect(m, name).toBeTruthy();
      expect(m!.verified, name).toBe(true);
      expect(m!.modeled, name).not.toBe(false);
      expect(m!.wiki, name).toBe('https://wiki.warframe.com/w/' + name.replace(/ /g, '_'));
      for (const [k, v] of Object.entries(fields)) expect(m![k], name + '.' + k).toBe(v);
    }
    const cf = mod('Combo Fury');
    expect(cf.modeled).toBe(false);
    expect(cf.verified).toBe(true);
    expect(cf.onlyClasses).toEqual(['Glaive']);
    expect(cf.wiki).toBe('https://wiki.warframe.com/w/Combo_Fury');
    expect(String(cf.note)).toMatch(/Glaive/);
    expect(MODS_DATA.families.melee.mods.some((m) => m.name === 'Combo Fury')).toBe(true);
    expect(MODS_DATA.families.pistol.mods.find((m) => m.name === 'Stockpiled Blight')!.requiresWeapons).toEqual(['Kunai', 'Mk1-Kunai']);
    expect(MODS_DATA.families.rifle.mods.find((m) => m.name === 'Tainted Mag')!.excludeClasses).toEqual(['Bow', 'Crossbow', 'Sniper Rifle']);
  });

  it('marks the normal/Primed pairs as mutually exclusive', () => {
    for (const [a, b] of [['Magazine Warp', 'Primed Magazine Warp'], ['Ammo Stock', 'Primed Ammo Stock'], ['Slip Magazine', 'Primed Slip Magazine']]) {
      expect(conflicts(mod(a), [mod(b)]), a + ' / ' + b).toBe(true);
      expect(conflicts(mod(b), [mod(a)]), b + ' / ' + a).toBe(true);
    }
    expect(conflicts(mod('Magazine Warp'), [mod('Wildfire')])).toBe(false);
    expect(conflicts(mod('Tainted Mag'), [mod('Magazine Warp')])).toBe(false);
    expect(conflicts(mod('Ammo Stock'), [mod('Burdened Magazine')])).toBe(false);
    expect(conflicts(mod('Stockpiled Blight'), [mod('Ice Storm'), mod('Slip Magazine')])).toBe(false);
  });
});

describe('magazine capacity math', () => {
  it('rounds the magazine to whole rounds and uses that same rounded size for sustained DPS', () => {
    const b = base({ mag0: 5, reload0: 2, rate0: 2 });
    const plain = S.configure(b, [], {});
    expect(plain.mag).toBe(5);
    expect(plain.r).toBeCloseTo(5 / (5 / 2 + 2), 10);

    const warp = S.configure(b, [mod('Magazine Warp')], {});
    expect(warp.mag).toBe(7); // 5 * 1.30 = 6.5 -> 7
    expect(warp.reload).toBeCloseTo(2, 10);
    expect(warp.r).toBeCloseTo(7 / (7 / 2 + 2), 10);
    expect(warp.r).toBeGreaterThan(plain.r);

    const primed = S.configure(b, [mod('Primed Magazine Warp')], {});
    expect(primed.mag).toBe(8); // 5 * 1.55 = 7.75 -> 8
    expect(S.configure(base({ mag0: 45 }), [mod('Magazine Warp')], {}).mag).toBe(59); // 45 * 1.30 = 58.5 -> 59

    const all = S.configure(b, [mod('Magazine Warp'), mod('Wildfire'), mod('Tainted Mag')], {});
    expect(all.mag).toBe(11); // 5 * (1 + 0.30 + 0.20 + 0.66) = 10.8 -> 11
    expect(all.reload).toBeCloseTo(2 / (1 - 0.33), 10);
    expect(all.r).toBeCloseTo(11 / (11 / 2 + 2 / 0.67), 10);
    expect(all.A.Heat).toBeCloseTo(6, 10); // +60% Heat on a 10 base damage weapon
  });

  it('applies each shotgun and pistol magazine mod value and the reload-speed penalties', () => {
    const b = base({ mag0: 6, reload0: 3, rate0: 1 });
    expect(S.configure(b, [mod('Ammo Stock')], {}).mag).toBe(10); // 6 * 1.60 = 9.6 -> 10
    expect(S.configure(b, [mod('Primed Ammo Stock')], {}).mag).toBe(13); // 6 * 2.10 = 12.6 -> 13
    const burden = S.configure(b, [mod('Burdened Magazine')], {});
    expect(burden.mag).toBe(10);
    expect(burden.reload).toBeCloseTo(3 / (1 - 0.18), 10);
    const atomic = S.configure(b, [mod('Atomic Fallout')], {});
    expect(atomic.mag).toBe(8); // 6 * 1.40 = 8.4 -> 8
    expect(atomic.A.Radiation).toBeCloseTo(6, 10); // +60% of 10 base damage

    const p = base({ mag0: 10, reload0: 2, rate0: 1 });
    expect(S.configure(p, [mod('Slip Magazine')], {}).mag).toBe(13);
    expect(S.configure(p, [mod('Primed Slip Magazine')], {}).mag).toBe(16); // 10 * 1.55 = 15.5 -> 16
    const clip = S.configure(p, [mod('Tainted Clip')], {});
    expect(clip.mag).toBe(16);
    expect(clip.reload).toBeCloseTo(2 / 0.7, 10);
    const ice = S.configure(p, [mod('Ice Storm')], {});
    expect(ice.mag).toBe(14);
    expect(ice.A.Cold).toBeCloseTo(4, 10); // +40% Cold
    const magnetic = S.configure(base({ mag0: 10, reload0: 2, rate0: 1 }), [mod('Magnetic Capacity')], {});
    expect(magnetic.mag).toBe(14);
    expect(magnetic.A.Magnetic).toBeCloseTo(6, 10);
  });

  it('uses rounded magazines in the shot-by-shot simulation too', () => {
    const b = base({ mag0: 1, reload0: 2, rate0: 1, B0: 10 });
    const plain = S.configure(b, [], { reload: true });
    const exergis = S.configure(b, [mod('Ammo Stock')], { reload: true });
    expect(exergis.mag).toBe(2); // 1 * 1.60 = 1.6 -> 2
    const e = enemy({ health: 10000 });
    const simPlain = F.fightSim(plain, e, { T: 5 }, 1, 2);
    const sim = F.fightSim(exergis, e, { T: 5 }, 1, 2);
    expect(Number.isFinite(sim.mean[0])).toBe(true);
    // With a 1-round magazine every shot reloads; with 2 rounds the first reload starts one shot later.
    expect(sim.reloadEvents.length).toBeLessThan(simPlain.reloadEvents.length);
    expect(sim.reloadEvents[0].start).toBeGreaterThan(simPlain.reloadEvents[0].start);
  });

  it('Shotgun Elementalist applies +90% status damage as well as +60% magazine capacity', () => {
    const b = base({ B0: 10, share: { Slash: 1 }, sc0: 1, rate0: 1, mag0: 20, reload0: 2 });
    const magOnly = S.configure(b, [{ mag: 0.6 }], {});
    const se = S.configure(b, [mod('Shotgun Elementalist')], {});
    expect(se.mag).toBe(32);
    expect(se.r).toBeCloseTo(magOnly.r, 12);
    expect(se.sdmg).toBeCloseTo(0.9, 12);
    const e = enemy({ health: 5000 });
    expect(F.engage(se, e, { maxT: 60 }).rate).toBeGreaterThan(F.engage(magOnly, e, { maxT: 60 }).rate);
  });

  it('does not apply magazine capacity bonuses to Bows, Epitaph or Incarnon forms', () => {
    const paris = byKey.get('Primary|Paris Prime')!;
    const parisBase = S.prepare(paris.main as unknown as Record<string, unknown>, paris.m, paris.slot);
    const parisPlain = S.configure(parisBase, [], {});
    const parisMod = S.configure(parisBase, [mod('Magazine Warp'), mod('Primed Magazine Warp'), mod('Wildfire'), mod('Magnetic Capacity')], {});
    expect(parisMod.mag).toBe(parisPlain.mag);
    expect(parisMod.mag).toBe(1);

    for (const name of ['Epitaph', 'Epitaph Prime']) {
      const w = byKey.get('Secondary|' + name)!;
      const wb = S.prepare(w.main as unknown as Record<string, unknown>, w.m, w.slot);
      const plain = S.configure(wb, [], {});
      const modded = S.configure(wb, [mod('Slip Magazine'), mod('Primed Slip Magazine'), mod('Ice Storm'), mod('Tainted Clip')], {});
      // Slip + Primed Slip conflict in the game; test each and the other magazine mods explicitly.
      expect(S.configure(wb, [mod('Slip Magazine')], {}).mag).toBe(plain.mag);
      expect(S.configure(wb, [mod('Primed Slip Magazine')], {}).mag).toBe(plain.mag);
      expect(S.configure(wb, [mod('Ice Storm')], {}).mag).toBe(plain.mag);
      expect(modded.mag).toBe(plain.mag);
      expect(plain.mag).toBe(1);
    }

    const inc = S.prepare(
      { Name: 'Test Incarnon', Class: 'Rifle', AttackName: 'Incarnon Form', AmmoType: 'Primary' },
      { baseShot: 10, cc: 0, cm: 1, sc: 0.2, rate: 1, mag: 20, reload: 2 }, 'Primary',
    );
    expect(S.configure(inc, [], {}).mag).toBe(20);
    expect(S.configure(inc, [mod('Magazine Warp')], {}).mag).toBe(20);
    expect(S.configure(inc, [{ mag: 1 }], {}).mag).toBe(20);
  });

  it('Stockpiled Blight matches the wiki Kunai examples and only fits Kunai and Mk1-Kunai', () => {
    const kunai = byKey.get('Secondary|Kunai')!;
    const mk1 = byKey.get('Secondary|Mk1-Kunai')!;
    const b = S.prepare(kunai.main as unknown as Record<string, unknown>, kunai.m, kunai.slot);
    expect(S.configure(b, [mod('Stockpiled Blight')], {}).mag).toBe(30); // 10 * (1 + 2.00)
    expect(S.configure(b, [mod('Stockpiled Blight'), mod('Ice Storm'), mod('Slip Magazine')], {}).mag).toBe(37); // +270%
    expect(applicable(mod('Stockpiled Blight'), kunai.main)).toBe(true);
    expect(applicable(mod('Stockpiled Blight'), mk1.main)).toBe(true);
    expect(applicable(mod('Stockpiled Blight'), byKey.get('Secondary|Lex Prime')!.main)).toBe(false);
    expect(forcedModOptions(kunai)).toContain('Stockpiled Blight');
    expect(forcedModOptions(mk1)).toContain('Stockpiled Blight');
    expect(forcedModOptions(byKey.get('Secondary|Lex Prime')!)).not.toContain('Stockpiled Blight');
    expect(forcedModChoices(byKey.get('Secondary|Lex Prime')!).some((x) => x.name === 'Stockpiled Blight')).toBe(false);
  });
});

describe('mod family and weapon restrictions', () => {
  it('Tainted Mag fits rifles, launchers and semi-auto rifles, but not Bows, Crossbows or Sniper Rifles', () => {
    const tm = mod('Tainted Mag');
    expect(applicable(tm, byKey.get('Primary|Braton')!.main)).toBe(true);
    expect(applicable(tm, byKey.get('Primary|Latron')!.main)).toBe(true);
    expect(applicable(tm, byKey.get('Primary|Tonkor')!.main)).toBe(true);
    expect(applicable(tm, byKey.get('Primary|Paris Prime')!.main)).toBe(false);
    expect(applicable(tm, byKey.get('Primary|Zhuge Prime')!.main)).toBe(false);
    expect(applicable(tm, byKey.get('Primary|Vectis')!.main)).toBe(false);

    const parisState = parseBuildState(new URLSearchParams('weapon=Paris%20Prime&slot=Primary'));
    const parisCtx = context(parisState.w!, parisState.idx, parisState);
    expect(parisCtx.lib.some((m) => m.name === 'Tainted Mag')).toBe(false);
    expect(parisCtx.lib.some((m) => m.name === 'Magazine Warp')).toBe(true);
    const bratonState = parseBuildState(new URLSearchParams('weapon=Braton&slot=Primary'));
    const bratonCtx = context(bratonState.w!, bratonState.idx, bratonState);
    expect(bratonCtx.lib.some((m) => m.name === 'Tainted Mag')).toBe(true);
  });

  it('Combo Fury is listed as disabled on Glaives and does not enter any build', () => {
    const cf = mod('Combo Fury');
    const glaive = byKey.get('Melee|Glaive')!;
    const skana = byKey.get('Melee|Skana')!;
    expect(applicable(cf, glaive.main)).toBe(true);
    expect(applicable(cf, skana.main)).toBe(false);
    expect(forcedModOptions(glaive)).not.toContain('Combo Fury');
    expect(forcedModChoices(glaive).find((x) => x.name === 'Combo Fury')).toMatchObject({ disabled: true });
    expect(forcedModChoices(glaive).find((x) => x.name === 'Combo Fury')!.reason).toMatch(/Not modeled/);
    expect(forcedModChoices(skana).some((x) => x.name === 'Combo Fury')).toBe(false);
    const state = parseBuildState(new URLSearchParams('weapon=Glaive&slot=Melee'));
    const ctx = context(state.w!, state.idx, state);
    expect(ctx.lib.some((m) => m.name === 'Combo Fury')).toBe(false);
    expect(ctx.modelled.some((m) => m.name === 'Combo Fury')).toBe(false);
    expect(state.w!.name).toBe('Glaive');
  });
});
