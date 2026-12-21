import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { ARCANES_DATA } from '../data';
import { byKey } from '../lib/catalog';
import { arcaneOptions, currentArcane, arcaneInfo } from '../lib/build/model';
import type { Mod } from '../types/warframe';

function base(o: Record<string, unknown> = {}) {
  return Object.assign({ B0: 10, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0.2, rate0: 1, mag0: null, reload0: null, melee: false, primary: false, isBow: false }, o);
}
function enemy(o: Record<string, unknown> = {}) {
  return Object.assign({ overguard: 0, shield: 0, health: 1e6, armor: 0, mods: {} }, o);
}
const arc = (kind: string, extra: Record<string, unknown> = {}) => ({ kind, ...extra });

const SECONDARY_ARCANES = [
  'Secondary Merciless', 'Secondary Enervate', 'Cascadia Empowered', 'Cascadia Flare', 'Cascadia Overcharge',
  'Cascadia Accuracy', 'Akimbo Slip Shot', 'Secondary Encumber', 'Conjunction Voltage', 'Secondary Shiver',
  'Secondary Deadhead', 'Secondary Dexterity', 'Secondary Outburst', 'Secondary Kinship', 'Secondary Surge',
  'Secondary Fortifier', 'Secondary Irradiate', 'Secondary Cryogenic', 'Secondary Dauntless', 'Secondary Targe',
];

describe('all secondary weapon arcanes are stored and verified', () => {
  it('contains every secondary arcane with a wiki link and only Secondary Outburst and Secondary Surge left unmodeled', () => {
    const lex = byKey.get('Secondary|Lex Prime')!;
    const names = new Set(ARCANES_DATA.arcanes.filter((a) => a.slot === 'Secondary').map((a) => a.name));
    for (const name of SECONDARY_ARCANES) {
      expect(names.has(name), name).toBe(true);
      const a = ARCANES_DATA.arcanes.find((x) => x.name === name)!;
      expect(a.wiki, name).toMatch(/^https:\/\/wiki\.warframe\.com\/w\//);
      expect(a.verified, name).toBe(true);
      if (name === 'Secondary Outburst' || name === 'Secondary Surge') expect(a.modeled, name).toBe(false);
      else expect(a.modeled, name).not.toBe(false);
    }
    expect(ARCANES_DATA.arcanes.filter((a) => a.slot === 'Secondary' && a.modeled === false).map((a) => a.name)).toEqual(['Secondary Outburst', 'Secondary Surge']);
    // Akimbo Slip Shot is restricted to dual-wielded secondaries and cannot go on a single pistol or Exalted weapons.
    expect(arcaneOptions(lex).some((a) => a.name === 'Akimbo Slip Shot')).toBe(false);
    expect(currentArcane(lex, 'Akimbo Slip Shot')).toBeNull();
    expect(arcaneOptions(byKey.get('Secondary|Afuris')!).some((a) => a.name === 'Akimbo Slip Shot')).toBe(true);
    expect(arcaneOptions(byKey.get('Secondary|Dex Pixia')!).some((a) => a.name === 'Akimbo Slip Shot')).toBe(false);
    expect(arcaneOptions(lex).filter((a) => a.slot === 'Secondary')).toHaveLength(SECONDARY_ARCANES.length - 1);
    expect(currentArcane(lex, 'Cascadia Overcharge')).toMatchObject({ kind: 'conditionalCrit', bonus: 3 });
    expect(currentArcane(lex, 'Secondary Encumber')).toMatchObject({ kind: 'encumber', chance: 0.24 });
    expect(currentArcane(lex, 'Secondary Surge')).toMatchObject({ kind: 'unmodeled', modeled: false });
    expect(arcaneInfo(lex, 'Secondary Surge')).toContain('Not modeled');
    expect(arcaneInfo(lex, 'Secondary Surge')).toContain('unrealistic');
    expect(currentArcane(lex, 'Secondary Outburst')).toMatchObject({ kind: 'unmodeled', modeled: false });
    expect(arcaneInfo(lex, 'Secondary Outburst')).toContain('Not modeled');
    expect(arcaneInfo(lex, 'Secondary Outburst')).toContain('unrealistic');
    expect(currentArcane(lex, 'Secondary Targe')).toMatchObject({ kind: 'utility' });
    expect(currentArcane(lex, 'Secondary Targe')).not.toHaveProperty('modeled', false);
    expect(arcaneInfo(lex, 'Secondary Kinship')).toContain('20.04%');
    expect(arcaneInfo(lex, 'Secondary Targe')).toContain('Shield Break');
  });
});

describe('verified secondary arcane mechanics', () => {
  it('Cascadia Overcharge is additive with crit mods, not multiplicative', () => {
    const b = base({ cc0: 0.25 });
    const gambit: Mod = { name: 'Pistol Gambit', cc: 1.2 };
    const c = S.configure(b, [gambit], { arcane: arc('conditionalCrit', { bonus: 3 }) });
    expect(c.cc).toBeCloseTo(0.25 * (1 + 1.2 + 3), 12);
    expect(c.ccWp).toBeCloseTo(0.25 * (1 + 1.2 + 3), 12);
  });

  it('Cascadia Accuracy adds weak-point crit chance only, additive with mods', () => {
    const b = base({ cc0: 0.25 });
    const gambit: Mod = { name: 'Pistol Gambit', cc: 1.2 };
    const acuity: Mod = { name: 'Pistol Acuity', wpcc: 3.5 };
    const c = S.configure(b, [gambit, acuity], { arcane: arc('weakCrit', { bonus: 3 }) });
    expect(c.cc).toBeCloseTo(0.25 * (1 + 1.2), 12);
    expect(c.ccWp).toBeCloseTo(0.25 * (1 + 1.2 + 3.5 + 3), 12);
  });

  it('Secondary Kinship adds crit chance into the mod pool', () => {
    const b = base({ cc0: 0.25 });
    const mods: Mod[] = [{ name: 'Pistol Gambit', cc: 1.2 }];
    const kin = S.configure(b, mods, { arcane: arc('buffCrit', { bonus: 0.2004 * 3 }) });
    expect(kin.cc).toBeCloseTo(0.25 * (1 + 1.2 + 0.6012), 10);
  });

  it('Secondary Outburst is disabled (unmodeled) and does not change crit or damage', () => {
    const lex = byKey.get('Secondary|Lex Prime')!;
    const out = currentArcane(lex, 'Secondary Outburst');
    expect(out).toMatchObject({ kind: 'unmodeled', modeled: false });
    const b = base({ B0: 10, cc0: 0.25, cm0: 2, share: { Impact: 1 } });
    const mods: Mod[] = [{ name: 'Pistol Gambit', cc: 1.2 }, { name: 'Target Cracker', cd: 0.6 }];
    const plain = S.configure(b, mods, {});
    const withOut = S.configure(b, mods, { arcane: out });
    expect(withOut.cc).toBeCloseTo(plain.cc, 12);
    expect(withOut.cm).toBeCloseTo(plain.cm, 12);
    expect(F.layerRates(withOut, enemy(), 1).hNon).toBeCloseTo(F.layerRates(plain, enemy(), 1).hNon, 12);
  });

  it('Secondary Deadhead uses weak point kill stacks and the +30% headshot multiplier passive', () => {
    const b = base({ B0: 100, cc0: 0.2, cm0: 2, rate0: 1 });
    const e = enemy();
    const plain = S.configure(b, [], { weakRate: 0 });
    const dead = S.configure(b, [], { weakRate: 1, weakMult: 3, arcane: arc('killStacks', { per: 1.2, max: 3, dur: 24, weakOnly: true, headshotBonus: 0.3 }) });
    const dead0 = S.configure(b, [], { weakRate: 0, weakMult: 3, arcane: arc('killStacks', { per: 1.2, max: 3, dur: 24, weakOnly: true, headshotBonus: 0.3 }) });
    expect(dead.wpMult).toBeCloseTo(3.9, 12);
    expect(F.engage(dead, e).ttk).toBeLessThan(F.engage(plain, e).ttk);
    expect(F.engage(dead0, e).ttk).toBeCloseTo(F.engage(plain, e).ttk, 9);
  });

  it('Secondary Encumber uses the per-shot cap formula and the 13-type pool', () => {
    const b = base({ sc0: 0.5, ms0: 3, rate0: 1 });
    const c = S.configure(b, [], { arcane: arc('encumber', { chance: 0.24 }) });
    const pShot = 1 - Math.pow(1 - 0.24 * 0.5, 3);
    expect(c.arcEncumber.perShot).toBeCloseTo(pShot, 12);
    expect(c.lam).toBeCloseTo(3 * 0.5 + pShot, 12);
    expect(c.lamT.Heat).toBeCloseTo(pShot / S.RANDOM_STATUS.length, 12);
    expect(c.lamT.Tau || 0).toBe(0);
    expect(c.lamT.Radiation).toBeCloseTo(pShot / S.RANDOM_STATUS.length, 12);
    const over = S.configure(base({ sc0: 2.5, ms0: 3, rate0: 1 }), [], { arcane: arc('encumber', { chance: 0.24 }) });
    expect(over.arcEncumber.perShot).toBeCloseTo(1 - Math.pow(1 - 0.24, 3), 12);
  });

  it('Secondary Cryogenic adds 3 Cold stacks per Puncture proc', () => {
    const b = base({ share: { Puncture: 1 }, sc0: 1, rate0: 1 });
    const c = S.configure(b, [], { arcane: arc('punctureCold', { stacks: 3, radius: 15 }) });
    expect(c.lamT.Puncture).toBeCloseTo(1, 12);
    expect(c.lamT.Cold).toBeCloseTo(3, 12);
    expect(c.lam).toBeCloseTo(4, 12);
  });

  it('Secondary Shiver scales with active Cold stacks', () => {
    const b = base({ share: { Cold: 1 }, sc0: 1, rate0: 1, mag0: null });
    const e = enemy();
    const plain = S.configure(b, [], { weakRate: 0 });
    const shiver = S.configure(b, [], { weakRate: 0, arcane: arc('shiver', { per: 0.45 }) });
    const r0 = F.layerRates(plain, e, 10).hNon;
    const r1 = F.layerRates(shiver, e, 10).hNon;
    const stacks = S.expMin(1 * Math.min(10, 6), 10, (n) => n);
    expect(r1 / r0).toBeCloseTo(1 + 0.45 * stacks, 10);
  });

  it('Conjunction Voltage solves its Electricity-stack multishot/reload feedback and uses shared stacks', () => {
    const b = base({ share: { Electricity: 1 }, sc0: 0.5, rate0: 2, mag0: 8, reload0: 2 });
    const c = S.configure(b, [], { reload: true, arcane: arc('conjVoltage', { rlPer: 0.015, msPer: 0.03, dur: 12, max: 40 }) });
    const stacks = S.sharedStacks(c.r * c.P * c.p * c.w.Electricity, 12, 40);
    expect(c.arcVoltage.stacks).toBeCloseTo(stacks, 8);
    expect(c.P).toBeCloseTo(1 + 0.03 * stacks, 8);
    expect(c.reload).toBeCloseTo(2 / (1 + 0.015 * stacks), 8);
  });

  it('Cascadia Flare uses the exact shared-timer expectation (small-rate limit is λτ) and one stack per shot', () => {
    expect(S.sharedStacks(1e-6, 10, 40)).toBeCloseTo(1e-5, 9);
    expect(S.sharedStacks(100, 10, 40)).toBeCloseTo(40, 10);
    const b = base({ share: { Heat: 1 }, sc0: 1, rate0: 1 });
    const c = S.configure(b, [], { arcane: arc('flareStacks', { per: 0.12, max: 40, dur: 10 }) });
    expect(c.arcFlare.triggerRate).toBeCloseTo(1, 12);
    expect(c.arcFlarePct).toBeCloseTo(S.sharedStacks(1, 10, 40) * 0.12, 12);
    // Multishot/over-100% status cannot create multiple Flare stacks in one shot.
    const multi = S.configure(base({ share: { Heat: 1 }, sc0: 1, ms0: 3, rate0: 1 }), [], { arcane: arc('flareStacks', { per: 0.12, max: 40, dur: 10 }) });
    expect(multi.lamT.Heat).toBeCloseTo(3, 12);
    expect(multi.arcFlare.triggerRate).toBeCloseTo(1, 12);
  });

  it('Secondary Fortifier deals x8 damage to Overguard only', () => {
    const b = base({ B0: 100, share: { Impact: 1 }, sc0: 0 });
    const e = enemy({ overguard: 1000 });
    const plain = S.configure(b, [], {});
    const fort = S.configure(b, [], { arcane: arc('overguardDamage', { mult: 8 }) });
    expect(F.layerRates(fort, e, 1).o).toBeCloseTo(F.layerRates(plain, e, 1).o * 8, 10);
    expect(F.layerRates(fort, e, 1).hNon).toBeCloseTo(F.layerRates(plain, e, 1).hNon, 10);
  });

  it('Secondary Dauntless adds +36 base damage before mods', () => {
    const b = base({ B0: 10, share: { Impact: 1 } });
    const serration: Mod = { name: 'Hornet Strike', dmg: 2.2 };
    const d = S.configure(b, [serration], { arcane: arc('baseDamage', { flatBase: 36 }) });
    expect(d.B0).toBeCloseTo(46, 12);
    expect(d.A.Impact).toBeCloseTo(46 * 3.2, 10);
  });

  it('Secondary Surge is disabled (unmodeled) and does not change damage', () => {
    const lex = byKey.get('Secondary|Lex Prime')!;
    const surge = currentArcane(lex, 'Secondary Surge');
    expect(surge).toMatchObject({ kind: 'unmodeled', modeled: false });
    const b = base({ B0: 10, share: { Impact: 1 } });
    const serration: Mod = { name: 'Hornet Strike', dmg: 2.2 };
    const plain = S.configure(b, [serration], {});
    const withSurge = S.configure(b, [serration], { arcane: surge });
    expect(withSurge.lam).toBeCloseTo(plain.lam, 12);
    const e = enemy();
    expect(F.layerRates(withSurge, e, 1).hNon).toBeCloseTo(F.layerRates(plain, e, 1).hNon, 12);
  });

  it('Cascadia Empowered applies flat damage on each proc in both analytic and simulated fights', () => {
    const b = base({ B0: 10, share: { Impact: 1 }, sc0: 1, rate0: 1 });
    const e = enemy();
    const plain = S.configure(b, [], {});
    const em = S.configure(b, [], { arcane: arc('flatOnProc', { flat: 750 }) });
    expect(F.layerRates(em, e, 1).hNon - F.layerRates(plain, e, 1).hNon).toBeCloseTo(750, 9);
    const sim = F.fightSim(em, { ...e, health: 1000 }, { T: 3 }, 2, 7);
    expect(sim.kills).toBeGreaterThan(0);
  });

  it('runs analytic and simulated fights for every secondary arcane without errors', () => {
    const afuris = byKey.get('Secondary|Afuris')!;
    const b = S.prepare(afuris.main as unknown as Record<string, unknown>, afuris.m, afuris.slot);
    const e = enemy({ overguard: 200, shield: 100, health: 5000 });
    for (const name of SECONDARY_ARCANES) {
      const norm = currentArcane(afuris, name);
      expect(norm, name).toBeTruthy();
      const cfg = S.configure(b, [], { reload: true, weakRate: 50, weakMult: 3, arcane: norm });
      expect(Number.isFinite(cfg.lam), name).toBe(true);
      const ev = F.engage(cfg, e, { maxT: 30 });
      expect(Number.isFinite(ev.rate), name).toBe(true);
      expect(ev.rate, name).toBeGreaterThanOrEqual(0);
      const sim = F.fightSim(cfg, e, { T: 1 }, 1, 3);
      expect(sim.mean.length, name).toBeGreaterThan(0);
      expect(typeof arcaneInfo(afuris, name), name).toBe('string');
    }
  });
});
