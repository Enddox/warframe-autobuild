import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { ARCANES_DATA } from '../data';
import { byKey } from '../lib/catalog';
import { arcaneInfo, arcaneOptions, currentArcane, DEFAULT_ARC_STATE } from '../lib/build/model';
import { buildParams, parseBuildState } from '../lib/build/state';
import type { ArcaneState } from '../lib/build/types';

const ast = (patch: Partial<ArcaneState> = {}): ArcaneState => ({ ...DEFAULT_ARC_STATE, ...patch });
function base(o: Record<string, unknown> = {}) {
  return Object.assign({ B0: 10, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0.2, rate0: 1, mag0: null, reload0: null, melee: false, primary: true, isBow: false }, o);
}
function enemy(o: Record<string, unknown> = {}) {
  return Object.assign({ overguard: 0, shield: 0, health: 1e6, armor: 0, mods: {} }, o);
}
const arc = (kind: string, extra: Record<string, unknown> = {}) => ({ kind, ...extra });

const NEW_ARCANES = [
  'Primary Frostbite', 'Primary Plated Round', 'Primary Exhilarate', 'Primary Obstruct', 'Primary Blight', 'Primary Crux',
  'Primary Bulwark', 'Primary Debilitate', 'Primary Overcharge', 'Primary Compression', 'Primary Deadhead', 'Primary Dexterity',
  'Primary Merciless', 'Fractalized Reset', 'Longbow Sharpshot', 'Shotgun Vendetta',
  'Melee Afflictions', 'Melee Doughty', 'Melee Careen', 'Melee Assimilation', 'Melee Animosity', 'Melee Crescendo',
  'Melee Duplicate', 'Melee Exposure', 'Melee Fortification', 'Melee Influence', 'Melee Retaliation', 'Melee Vortex',
];

describe('all missing weapon arcanes added and verified against the wiki', () => {
  it('stores all 28 new arcanes with wiki links and only lists the truly unmodeled ones as disabled', () => {
    for (const name of NEW_ARCANES) {
      const a = ARCANES_DATA.arcanes.find((x) => x.name === name);
      expect(a, name).toBeTruthy();
      expect(a!.verified, name).toBe(true);
      expect(a!.wiki, name).toBe('https://wiki.warframe.com/w/' + name.replace(/ /g, '_'));
      if (['Primary Debilitate', 'Primary Compression'].includes(name)) expect(a!.modeled, name).toBe(false);
      else expect(a!.modeled, name).not.toBe(false);
    }
    expect(ARCANES_DATA.arcanes).toHaveLength(51);
    const lexi = byKey.get('Secondary|Lex Prime')!;
    const soma = byKey.get('Primary|Soma Prime')!;
    const strun = byKey.get('Primary|Strun Wraith')!;
    const paris = byKey.get('Primary|Paris Prime')!;
    const zhuge = byKey.get('Primary|Zhuge Prime')!;
    const skana = byKey.get('Melee|Skana')!;
    expect(arcaneOptions(soma).map((a) => a.name)).toContain('Primary Frostbite');
    expect(arcaneOptions(soma).map((a) => a.name)).not.toContain('Longbow Sharpshot');
    expect(arcaneOptions(soma).map((a) => a.name)).not.toContain('Shotgun Vendetta');
    expect(arcaneOptions(paris).map((a) => a.name)).toContain('Longbow Sharpshot');
    expect(arcaneOptions(zhuge).map((a) => a.name)).not.toContain('Longbow Sharpshot');
    expect(arcaneOptions(strun).map((a) => a.name)).toEqual(expect.arrayContaining(['Primary Frostbite', 'Shotgun Vendetta', 'Shotgun Chipflip']));
    expect(arcaneOptions(strun).map((a) => a.name)).not.toContain('Longbow Sharpshot');
    expect(arcaneOptions(skana).map((a) => a.name)).toContain('Melee Doughty');
    expect(arcaneOptions(lexi).map((a) => a.name)).not.toContain('Primary Frostbite');
    expect(currentArcane(paris, 'Longbow Sharpshot')).toMatchObject({ kind: 'nextShotWeak', bonus: 3 });
    expect(currentArcane(zhuge, 'Longbow Sharpshot')).toBeNull();
    expect(arcaneInfo(soma, 'Primary Debilitate')).toContain('Not modeled');
    expect(arcaneInfo(soma, 'Primary Compression')).toContain('Not modeled');
    expect(arcaneInfo(paris, 'Longbow Sharpshot')).toContain('next shot');
    expect(arcaneInfo(skana, 'Melee Doughty')).toContain('Puncture share');
  });

  it('runs analytic and simulated fights for every new arcane without errors', () => {
    const cases = [
      ['Primary|Soma Prime', NEW_ARCANES.filter((n) => !n.startsWith('Melee') && n !== 'Longbow Sharpshot' && n !== 'Shotgun Vendetta')],
      ['Primary|Paris Prime', ['Longbow Sharpshot']],
      ['Primary|Strun Wraith', ['Shotgun Vendetta']],
      ['Melee|Skana', NEW_ARCANES.filter((n) => n.startsWith('Melee'))],
    ] as const;
    const e = enemy({ overguard: 100, shield: 100, health: 5000 });
    for (const [key, names] of cases) {
      const w = byKey.get(key)!;
      const b = S.prepare(w.main as unknown as Record<string, unknown>, w.m, w.slot);
      for (const name of names) {
        const norm = currentArcane(w, name);
        expect(norm, name).toBeTruthy();
        expect(typeof arcaneInfo(w, name), name).toBe('string');
        const cfg = S.configure(b, [], { reload: true, weakRate: 50, weakMult: 3, arcane: norm });
        expect(Number.isFinite(cfg.lam), name).toBe(true);
        const ev = F.engage(cfg, e, { maxT: 30 });
        expect(Number.isFinite(ev.rate), name).toBe(true);
        expect(ev.rate, name).toBeGreaterThanOrEqual(0);
        const sim = F.fightSim(cfg, e, { T: 1 }, 1, 3);
        expect(sim.mean.length, name).toBeGreaterThan(0);
      }
    }
  });

  it('serializes only deviations for the new arcane conditions and clamps numeric ranges', () => {
    const dflt = parseBuildState(new URLSearchParams('weapon=Soma%20Prime&slot=Primary&arc=Primary%20Overcharge'));
    expect(dflt.arcState).toEqual(DEFAULT_ARC_STATE);
    const baseParams = buildParams(dflt);
    for (const k of ['primaryovercharge', 'maxenergy', 'wfarmor', 'vendetta', 'fractal', 'exposure', 'shields', 'overshields']) {
      expect(baseParams.has(k), k).toBe(false);
    }
    const spec = parseBuildState(new URLSearchParams('weapon=Soma%20Prime&slot=Primary&arc=Primary%20Overcharge&primaryovercharge=0&maxenergy=500&wfarmor=1200&vendetta=0&fractal=0&exposure=2&shields=700&overshields=300'));
    expect(spec.arcState).toEqual({
      ...DEFAULT_ARC_STATE, primaryOverchargeActive: false, primaryOverchargeEnergy: 500, warframeArmor: 1200,
      vendettaClose: false, fractalResetActive: false, meleeExposureStacks: 2, retaliationShields: 700, retaliationOvershields: 300,
    });
    const p = buildParams(spec);
    expect(p.get('primaryovercharge')).toBe('0');
    expect(p.get('maxenergy')).toBe('500');
    expect(p.get('wfarmor')).toBe('1200');
    expect(p.get('vendetta')).toBe('0');
    expect(p.get('fractal')).toBe('0');
    expect(p.get('exposure')).toBe('2');
    expect(p.get('shields')).toBe('700');
    expect(p.get('overshields')).toBe('300');
    expect(parseBuildState(p).arcState).toEqual(spec.arcState);
    const clamped = parseBuildState(new URLSearchParams('weapon=Soma%20Prime&slot=Primary&maxenergy=9999&wfarmor=9999&exposure=99&shields=9999&overshields=9999'));
    expect(clamped.arcState).toMatchObject({ primaryOverchargeEnergy: 1000, warframeArmor: 1500, meleeExposureStacks: 4, retaliationShields: 2800, retaliationOvershields: 1600 });
  });
});

describe('new primary arcane mechanics', () => {
  it('Primary Merciless and Primary Deadhead map kill stacks, reload and headshot passives', () => {
    const b = base({ B0: 100, share: { Impact: 1 }, cc0: 0.2, cm0: 2, mag0: 20, reload0: 2 });
    const merc = S.configure(b, [], { arcane: arc('killStacks', { per: 0.3, max: 12, dur: 4, rl: 0.3 }) });
    expect(merc.arc).toMatchObject({ per: 0.3, max: 12, dur: 4 });
    const plain = S.configure(b, [], {});
    expect(merc.reload!).toBeLessThan(plain.reload!);
    const dead = S.configure(b, [], { weakRate: 1, weakMult: 3, arcane: arc('killStacks', { per: 1.2, max: 3, dur: 24, weakOnly: true, headshotBonus: 0.3 }) });
    expect(dead.wpMult).toBeCloseTo(3.9, 12);
    expect(dead.arc).toMatchObject({ per: 1.2, max: 3, dur: 24, weakOnly: true });
  });

  it('Primary Plated Round uses 15*sqrt(5*magazine) and the magazine-time overlap', () => {
    const b = base({ B0: 10, mag0: 80, reload0: 2, rate0: 1 });
    const c = S.configure(b, [], { arcane: arc('platedRound', { dur: 10 }) });
    expect(c.arcPlated.magSize).toBe(80);
    expect(c.arcPlated.full).toBeCloseTo(3.0, 12);
    expect(c.arcPlated.overlap).toBeCloseTo(10 / 80, 12);
    expect(c.arcPlated.avg).toBeCloseTo(0.375, 12);
    expect(c.modBase).toBeCloseTo(10, 12); // Plated Round is applied as a dynamic additive damage bonus, not baked into modBase
    const one = S.configure(base({ B0: 10, mag0: 1, reload0: 2, rate0: 1 }), [], { arcane: arc('platedRound', { dur: 10 }) });
    expect(one.arcPlated.full).toBeCloseTo(15 * Math.sqrt(5) / 100, 12);
    // Bows and battery weapons (AmmoType None) cannot trigger Plated Round.
    for (const off of [{ isBow: true }, { battery: true }]) {
      const c0 = S.configure(base({ B0: 10, mag0: 80, reload0: 2, rate0: 1, ...off }), [], { arcane: arc('platedRound', { dur: 10 }) });
      expect(c0.arcPlated.avg).toBe(0);
      expect(c0.modBase).toBeCloseTo(10, 12);
    }
  });

  it('Primary Bulwark adds armor above 1000 as additive damage (cap 500%)', () => {
    const soma = byKey.get('Primary|Soma Prime')!;
    const b = base({ B0: 10 });
    const plain = S.configure(b, [], {});
    const armor1200 = currentArcane(soma, 'Primary Bulwark', ast({ warframeArmor: 1200 }));
    expect(armor1200).toMatchObject({ kind: 'warframeArmorDamage', armor: 1200 });
    const c = S.configure(b, [], { arcane: armor1200 });
    expect(c.modBase).toBeCloseTo(30, 12);
    const max = S.configure(b, [], { arcane: currentArcane(soma, 'Primary Bulwark', ast({ warframeArmor: 1500 })) });
    expect(max.modBase).toBeCloseTo(60, 12);
    const low = S.configure(b, [], { arcane: currentArcane(soma, 'Primary Bulwark', ast({ warframeArmor: 1000 })) });
    expect(low.modBase).toBeCloseTo(plain.modBase, 12);
    expect(arcaneInfo(soma, 'Primary Bulwark', ast({ warframeArmor: 1200 }))).toContain('+200% damage');
    expect(arcaneInfo(soma, 'Primary Bulwark')).toContain('1500');
  });

  it('Primary Overcharge scales additive multishot with max energy while active', () => {
    const soma = byKey.get('Primary|Soma Prime')!;
    const b = base({ B0: 10, ms0: 1 });
    const max = S.configure(b, [], { arcane: currentArcane(soma, 'Primary Overcharge') });
    expect(max.P).toBeCloseTo(4.5, 12);
    const half = S.configure(b, [], { arcane: currentArcane(soma, 'Primary Overcharge', ast({ primaryOverchargeEnergy: 500 })) });
    expect(half.P).toBeCloseTo(2.75, 12);
    const off = S.configure(b, [], { arcane: currentArcane(soma, 'Primary Overcharge', ast({ primaryOverchargeActive: false })) });
    expect(off.P).toBeCloseTo(1, 12);
    expect(arcaneInfo(soma, 'Primary Overcharge', ast({ primaryOverchargeEnergy: 500 }))).toContain('+175% Multishot');
  });

  it('Fractalized Reset and Shotgun Vendetta apply conditional reload/multishot only while enabled', () => {
    const soma = byKey.get('Primary|Soma Prime')!;
    const strun = byKey.get('Primary|Strun Wraith')!;
    const b = base({ B0: 10, ms0: 1, mag0: 10, reload0: 2 });
    const fractal = S.configure(b, [], { arcane: currentArcane(soma, 'Fractalized Reset') });
    expect(fractal.reload).toBeCloseTo(2 / 3.4, 10);
    const fractalOff = S.configure(b, [], { arcane: currentArcane(soma, 'Fractalized Reset', ast({ fractalResetActive: false })) });
    expect(fractalOff.reload).toBeCloseTo(2, 10);
    const vend = S.configure(b, [], { arcane: currentArcane(strun, 'Shotgun Vendetta') });
    expect(vend.P).toBeCloseTo(2.8, 12);
    expect(vend.reload).toBeCloseTo(2 / 1.75, 10);
    const vendOff = S.configure(b, [], { arcane: currentArcane(strun, 'Shotgun Vendetta', ast({ vendettaClose: false })) });
    expect(vendOff.P).toBeCloseTo(1, 12);
    expect(vendOff.reload).toBeCloseTo(2, 10);
    expect(arcaneInfo(strun, 'Shotgun Vendetta')).toContain('Kill within 5 m');
  });

  it('Primary Frostbite and Primary Blight solve shared proc stacks, crit damage and multishot feedback', () => {
    const b = base({ B0: 10, share: { Cold: 1 }, sc0: 0.5, rate0: 1, ms0: 1 });
    const c = S.configure(b, [], { arcane: arc('procStacks', { trigger: 'Cold', perCd: 0.03, perMs: 0.0225, dur: 12, cap: 40 }) });
    let P = 1, stacks = 0;
    for (let i = 0; i < 50; i++) {
      const stk = S.sharedStacks(1 * P * 0.5, 12, 40);
      const nextP = 1 + stk * 0.0225;
      if (Math.abs(nextP - P) < 1e-12 && Math.abs(stk - stacks) < 1e-12) break;
      stacks = stk; P = nextP;
    }
    expect(c.arcProcSet.stacks).toBeCloseTo(stacks, 10);
    expect(c.P).toBeCloseTo(P, 10);
    expect(c.cm).toBeCloseTo(1 + c.arcProcSet.stacks * 0.03, 10);
    const noCold = S.configure(base({ B0: 10, share: { Impact: 1 }, sc0: 0.5 }), [], { arcane: arc('procStacks', { trigger: 'Cold', perCd: 0.03, perMs: 0.0225, dur: 12, cap: 40 }) });
    expect(noCold.arcProcSet.stacks).toBe(0);
    expect(noCold.cm).toBe(1);
    const blight = S.configure(base({ B0: 10, share: { Toxin: 1 }, sc0: 0.5 }), [], { arcane: arc('procStacks', { trigger: 'Toxin', perCd: 0.036, perMs: 0.018, dur: 12, cap: 40 }) });
    expect(blight.arcProcSet.stacks).toBeGreaterThan(0);
    expect(blight.cm).toBeCloseTo(1 + blight.arcProcSet.stacks * 0.036, 10);
  });

  it('Primary Crux stacks from weak-point hits into additive status chance and ammo efficiency', () => {
    const c = S.configure(base({ B0: 10, share: { Impact: 1 }, sc0: 0.2, ms0: 1, rate0: 1 }), [], { weakRate: 1, arcane: arc('crux', { perSc: 0.3, perAmmo: 0.06, dur: 10, cap: 10 }) });
    const stk = S.sharedStacks(1, 10, 10);
    expect(c.arcCrux.stacks).toBeCloseTo(stk, 10);
    expect(c.sc).toBeCloseTo(0.2 * (1 + stk * 0.3), 10);
    expect(c.arcCrux.ammoEff).toBeCloseTo(Math.min(0.75, stk * 0.06), 10);
    const none = S.configure(base({ B0: 10, sc0: 0.2 }), [], { weakRate: 0, arcane: arc('crux', { perSc: 0.3, perAmmo: 0.06, dur: 10, cap: 10 }) });
    expect(none.arcCrux.stacks).toBe(0);
    expect(none.sc).toBeCloseTo(0.2, 12);
  });

  it('Longbow Sharpshot applies the expected next-shot factor from weak-point hit probability', () => {
    const b = base({ B0: 10, ms0: 1 });
    const c = S.configure(b, [], { weakRate: 0.5, arcane: arc('nextShotWeak', { bonus: 3 }) });
    expect(c.arcNextShot.pWeakShot).toBeCloseTo(0.5, 12);
    expect(c.arcOutputMult).toBeCloseTo(2.5, 12);
    const plain = S.configure(b, [], { weakRate: 0.5 });
    expect(F.layerRates(c, enemy(), 1).hNon / F.layerRates(plain, enemy(), 1).hNon).toBeCloseTo(2.5, 10);
    const noWeak = S.configure(b, [], { weakRate: 0, arcane: arc('nextShotWeak', { bonus: 3 }) });
    expect(noWeak.arcOutputMult).toBeCloseTo(1, 12);
  });
});

describe('new melee arcane mechanics', () => {
  it('Melee Doughty adds the rounded Puncture-share * status-chance crit multiplier', () => {
    const c = S.configure(base({ B0: 10, share: { Puncture: 0.5, Slash: 0.5 }, sc0: 0.2, cm0: 2, melee: true, primary: false }), [], { arcane: arc('doughty', { bonus: 1 }) });
    expect(c.arcDoughty).toBeCloseTo(1.0, 10); // 0.5 * 20 * 0.1 * 1.0 = 1.0
    expect(c.cm).toBeCloseTo(3.0, 10);
    const full = S.configure(base({ B0: 10, share: { Puncture: 1 }, sc0: 0.2, cm0: 2, melee: true, primary: false }), [], { arcane: arc('doughty', { bonus: 1 }) });
    expect(full.arcDoughty).toBeCloseTo(2.0, 10);
    const noPuncture = S.configure(base({ B0: 10, share: { Slash: 1 }, sc0: 0.2, cm0: 2, melee: true, primary: false }), [], { arcane: arc('doughty', { bonus: 1 }) });
    expect(noPuncture.arcDoughty).toBe(0);
    expect(noPuncture.cm).toBeCloseTo(2, 12);
  });

  it('Melee Careen multiplies damage by 2.5 only for frozen targets (10 Cold stacks)', () => {
    const b = base({ B0: 10, share: { Cold: 1 }, sc0: 1, rate0: 1, melee: true, primary: false });
    const e = enemy();
    const plain = S.configure(b, [], { weakRate: 0 });
    const careen = S.configure(b, [], { weakRate: 0, arcane: arc('frozenDamageMult', { mult: 2.5 }) });
    const pFrozen = S.poissonAtLeast(1 * 6, 10);
    expect(F.layerRates(careen, e, 10).hNon / F.layerRates(plain, e, 10).hNon).toBeCloseTo(1 + 1.5 * pFrozen, 10);
    const noCold = S.configure(base({ B0: 10, share: { Impact: 1 }, sc0: 1, rate0: 1, melee: true, primary: false }), [], { arcane: arc('frozenDamageMult', { mult: 2.5 }) });
    const noColdPlain = S.configure(base({ B0: 10, share: { Impact: 1 }, sc0: 1, rate0: 1, melee: true, primary: false }), [], {});
    expect(F.layerRates(noCold, e, 10).hNon).toBeCloseTo(F.layerRates(noColdPlain, e, 10).hNon, 10);
  });

  it('Melee Duplicate adds a direct-damage multiplier from the tier-1 crit probability', () => {
    const mk = (cc0: number, arcane: any) => S.configure(base({ B0: 10, share: { Impact: 1 }, cc0, cm0: 2, melee: true, primary: false }), [], { arcane });
    expect(mk(0.5, arc('duplicateCrit', { chance: 1 })).arcOutputMult).toBeCloseTo(1.5, 12);
    expect(mk(1.3, arc('duplicateCrit', { chance: 1 })).arcOutputMult).toBeCloseTo(1.7, 12);
    expect(mk(2.0, arc('duplicateCrit', { chance: 1 })).arcOutputMult).toBeCloseTo(1.0, 12);
    const plain = mk(0.5, null);
    expect(F.layerRates(mk(0.5, arc('duplicateCrit', { chance: 1 })), enemy(), 1).hNon / F.layerRates(plain, enemy(), 1).hNon).toBeCloseTo(1.5, 10);
  });

  it('Melee Exposure adds direct Corrosive damage and Melee Retaliation adds shield-based additive damage', () => {
    const melee = byKey.get('Melee|Skana')!;
    const b = base({ B0: 10, share: { Impact: 1 }, melee: true, primary: false });
    const exp = S.configure(b, [], { arcane: currentArcane(melee, 'Melee Exposure') });
    expect(exp.A.Corrosive).toBeCloseTo(24, 10);
    const exp0 = S.configure(b, [], { arcane: currentArcane(melee, 'Melee Exposure', ast({ meleeExposureStacks: 0 })) });
    expect(exp0.A.Corrosive || 0).toBe(0);
    const ret = S.configure(b, [], { arcane: currentArcane(melee, 'Melee Retaliation') });
    expect(ret.modBase).toBeCloseTo(10 * (1 + 5.4), 10);
    const ret2 = S.configure(b, [], { arcane: currentArcane(melee, 'Melee Retaliation', ast({ retaliationShields: 700, retaliationOvershields: 300 })) });
    expect(ret2.modBase).toBeCloseTo(10 * (1 + 1.05), 10);
    expect(arcaneInfo(melee, 'Melee Retaliation', ast({ retaliationShields: 700, retaliationOvershields: 300 }))).toContain('+105% damage');
  });

  it('utility arcanes are stored and do not change damage', () => {
    const b = base({ B0: 10, share: { Impact: 1 } });
    const plain = S.configure(b, [], {});
    for (const name of ['Primary Exhilarate', 'Primary Obstruct', 'Primary Dexterity', 'Melee Afflictions', 'Melee Assimilation', 'Melee Animosity', 'Melee Crescendo', 'Melee Fortification', 'Melee Influence', 'Melee Vortex']) {
      const w = name.startsWith('Melee') ? byKey.get('Melee|Skana')! : byKey.get('Primary|Soma Prime')!;
      const norm = currentArcane(w, name);
      expect(norm, name).toMatchObject({ kind: 'utility' });
      const cfg = S.configure(b, [], { arcane: norm });
      expect(cfg.modBase, name).toBeCloseTo(plain.modBase, 12);
      expect(F.layerRates(cfg, enemy(), 1).hNon, name).toBeCloseTo(F.layerRates(plain, enemy(), 1).hNon, 10);
      expect(arcaneInfo(w, name).length, name).toBeGreaterThan(10);
    }
  });
});
