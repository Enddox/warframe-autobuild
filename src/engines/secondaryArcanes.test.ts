import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { ARCANES_DATA } from '../data';
import { byKey } from '../lib/catalog';
import { arcaneOptions, autoArcConditionState, currentArcane, arcaneInfo, DEFAULT_ARC_STATE } from '../lib/build/model';
import { buildParams, parseBuildState } from '../lib/build/state';
import type { ArcaneState } from '../lib/build/types';
import type { Mod } from '../types/warframe';

const ast = (patch: Partial<ArcaneState> = {}): ArcaneState => ({ ...DEFAULT_ARC_STATE, ...patch });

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
    expect(currentArcane(lex, 'Cascadia Overcharge')).toMatchObject({ kind: 'conditionalCrit', bonus: 3, active: true });
    expect(currentArcane(lex, 'Cascadia Overcharge', ast({ overcharge: false }))).toMatchObject({ kind: 'conditionalCrit', bonus: 0, active: false });
    expect(currentArcane(lex, 'Cascadia Accuracy')).toMatchObject({ kind: 'weakCrit', bonus: 3, active: true });
    expect(currentArcane(lex, 'Cascadia Accuracy', ast({ accuracy: false }))).toMatchObject({ kind: 'weakCrit', bonus: 0, active: false });
    expect(currentArcane(lex, 'Secondary Kinship')).toMatchObject({ kind: 'buffCrit', buffs: 3 });
    expect(currentArcane(lex, 'Secondary Kinship').bonus).toBeCloseTo(0.2004 * 3, 10);
    expect(currentArcane(lex, 'Secondary Kinship', ast({ kinshipBuffs: 0 }))).toMatchObject({ kind: 'buffCrit', buffs: 0, bonus: 0 });
    expect(currentArcane(lex, 'Secondary Kinship', ast({ kinshipBuffs: 5 }))).toMatchObject({ kind: 'buffCrit', buffs: 5 });
    expect(currentArcane(lex, 'Secondary Kinship', ast({ kinshipBuffs: 99 }))).toMatchObject({ kind: 'buffCrit', buffs: 99 });
    expect(currentArcane(lex, 'Secondary Dauntless')).toMatchObject({ kind: 'baseDamage', flatBase: 36, active: true });
    expect(currentArcane(lex, 'Secondary Dauntless', ast({ dauntless: false }))).toMatchObject({ kind: 'baseDamage', flatBase: 0, active: false });
    expect(currentArcane(byKey.get('Secondary|Afuris')!, 'Akimbo Slip Shot')).toMatchObject({ kind: 'ammoEfficiency', ammoEff: 0.65, active: true });
    expect(currentArcane(byKey.get('Secondary|Afuris')!, 'Akimbo Slip Shot', ast({ akimbo: false }))).toMatchObject({ kind: 'ammoEfficiency', ammoEff: 0, active: false });
    expect(currentArcane(byKey.get('Melee|Skana')!, 'Melee Scourge')).toMatchObject({ kind: 'randomStatus', chance: 0.15, active: true });
    expect(currentArcane(byKey.get('Melee|Skana')!, 'Melee Scourge', ast({ scourge: false }))).toMatchObject({ kind: 'randomStatus', chance: 0, active: false });
    expect(currentArcane(lex, 'Secondary Encumber')).toMatchObject({ kind: 'encumber', chance: 0.24 });
    expect(currentArcane(lex, 'Secondary Surge')).toMatchObject({ kind: 'unmodeled', modeled: false });
    expect(arcaneInfo(lex, 'Secondary Surge')).toContain('Not modeled');
    expect(arcaneInfo(lex, 'Secondary Surge')).toContain('unrealistic');
    expect(currentArcane(lex, 'Secondary Outburst')).toMatchObject({ kind: 'unmodeled', modeled: false });
    expect(arcaneInfo(lex, 'Secondary Outburst')).toContain('Not modeled');
    expect(arcaneInfo(lex, 'Secondary Outburst')).toContain('unrealistic');
    expect(currentArcane(lex, 'Secondary Shiver')).toMatchObject({ kind: 'shiver', mult: false });
    const epitaph = byKey.get('Secondary|Epitaph')!;
    const epitaphPrime = byKey.get('Secondary|Epitaph Prime')!;
    expect(currentArcane(epitaph, 'Secondary Shiver')).toMatchObject({ kind: 'shiver', mult: true });
    expect(currentArcane(epitaphPrime, 'Secondary Shiver')).toMatchObject({ kind: 'shiver', mult: true });
    expect(arcaneInfo(epitaph, 'Secondary Shiver')).toContain('multiplicatively');
    expect(currentArcane(lex, 'Secondary Targe')).not.toHaveProperty('modeled', false);
    expect(arcaneInfo(lex, 'Secondary Kinship')).toContain('20.04%');
    expect(arcaneInfo(lex, 'Secondary Kinship', ast({ kinshipBuffs: 5 }))).toContain('5 active buffs');
    expect(arcaneInfo(lex, 'Secondary Kinship', ast({ kinshipBuffs: 5 }))).toContain((0.2004 * 5 * 100).toFixed(2) + '%');
    expect(arcaneInfo(lex, 'Secondary Kinship')).toContain('3 active buffs');
    expect(arcaneInfo(lex, 'Secondary Kinship')).toContain('60.12%');
    expect(arcaneInfo(lex, 'Secondary Kinship', ast({ kinshipBuffs: 0 }))).toContain('0 active buffs');
    expect(arcaneInfo(lex, 'Secondary Kinship', ast({ kinshipBuffs: 0 }))).toContain('0.00%');
    expect(arcaneInfo(lex, 'Secondary Kinship', ast({ kinshipBuffs: 99 }))).toContain('99 active buffs');
    expect(arcaneInfo(lex, 'Cascadia Overcharge')).toContain('currently on');
    expect(arcaneInfo(lex, 'Cascadia Overcharge', ast({ overcharge: false }))).toContain('currently off');
    expect(arcaneInfo(lex, 'Secondary Targe')).toContain('Shield Break');
  });
});

describe('arcane condition state defaults and URL persistence', () => {
  it('starts conditional arcanes on and Kinship at the 3-buff wiki example', () => {
    expect(DEFAULT_ARC_STATE).toEqual({
      overcharge: true, accuracy: true, akimbo: true, dauntless: true, scourge: true, kinshipBuffs: 3,
      primaryOverchargeActive: true, primaryOverchargeEnergy: 1000, warframeArmor: 1500,
      vendettaClose: true, fractalResetActive: true, meleeExposureStacks: 4,
      retaliationShields: 2800, retaliationOvershields: 1600,
    });
    const st = parseBuildState(new URLSearchParams('weapon=Lex%20Prime&slot=Secondary'));
    expect(st.arcState).toEqual(DEFAULT_ARC_STATE);
    // Old "=1" URLs remain active, while "=0" disables the condition.
    const off = parseBuildState(new URLSearchParams('weapon=Lex%20Prime&slot=Secondary&overcharge=0&accuracy=0&akimbo=0&dauntless=0&scourge=0&buffs=5'));
    expect(off.arcState).toEqual({
      ...DEFAULT_ARC_STATE, overcharge: false, accuracy: false, akimbo: false, dauntless: false, scourge: false, kinshipBuffs: 5,
    });
    const on = parseBuildState(new URLSearchParams('weapon=Lex%20Prime&slot=Secondary&overcharge=1&buffs=99'));
    expect(on.arcState).toEqual({ ...DEFAULT_ARC_STATE, kinshipBuffs: 99 });
    const zero = parseBuildState(new URLSearchParams('weapon=Lex%20Prime&slot=Secondary&buffs=0'));
    expect(zero.arcState).toEqual({ ...DEFAULT_ARC_STATE, kinshipBuffs: 0 });
    // Defaults omit URL params; only explicit deviations are serialized.
    expect(buildParams(st).has('overcharge')).toBe(false);
    expect(buildParams(st).has('buffs')).toBe(false);
    expect(buildParams(off).get('overcharge')).toBe('0');
    expect(buildParams(off).get('buffs')).toBe('5');
    expect(parseBuildState(buildParams(off)).arcState).toEqual(off.arcState);
    expect(buildParams(on).get('buffs')).toBe('99');
    expect(parseBuildState(buildParams(on)).arcState.kinshipBuffs).toBe(99);
    expect(buildParams(zero).get('buffs')).toBe('0');
    expect(parseBuildState(buildParams(zero)).arcState.kinshipBuffs).toBe(0);
  });

  it('Auto arcanes evaluates Kinship at 3 buffs, while manual Kinship uses the chosen count', () => {
    const lex = byKey.get('Secondary|Lex Prime')!;
    const manual = ast({ overcharge: true, accuracy: true, akimbo: true, dauntless: true, scourge: true, kinshipBuffs: 99 });
    // Manually selecting Kinship keeps the user's count.
    expect(currentArcane(lex, 'Secondary Kinship', manual)).toMatchObject({ kind: 'buffCrit', buffs: 99 });
    expect(currentArcane(lex, 'Secondary Kinship', manual).bonus).toBeCloseTo(0.2004 * 99, 10);
    // Auto arcanes searches Kinship with the 3-buff wiki example, without changing the other conditions.
    const auto = autoArcConditionState(manual);
    expect(auto).toEqual({ ...manual, kinshipBuffs: 3 });
    expect(currentArcane(lex, 'Secondary Kinship', auto)).toMatchObject({ kind: 'buffCrit', buffs: 3 });
    expect(currentArcane(lex, 'Secondary Kinship', auto).bonus).toBeCloseTo(0.2004 * 3, 10);
    expect(autoArcConditionState({ ...DEFAULT_ARC_STATE, overcharge: false, accuracy: false, kinshipBuffs: 12 })).toEqual({ ...DEFAULT_ARC_STATE, overcharge: false, accuracy: false, kinshipBuffs: 3 });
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

  it('Secondary Encumber uses the exact per-shot formula for >100% status and fractional multishot', () => {
    const b = base({ sc0: 0.5, ms0: 3, rate0: 1 });
    const c = S.configure(b, [], { arcane: arc('encumber', { chance: 0.24 }) });
    const pShot = 1 - Math.pow(1 - 0.24 * 0.5, 3);
    expect(pShot).toBeCloseTo(S.encumberPerShot(0.5, 3, 0.24), 12);
    expect(c.arcEncumber.perShot).toBeCloseTo(pShot, 12);
    expect(c.lam).toBeCloseTo(3 * 0.5 + pShot, 12);
    expect(c.lamT.Heat).toBeCloseTo(pShot / S.RANDOM_STATUS.length, 12);
    expect(c.lamT.Tau || 0).toBe(0);
    expect(c.lamT.Radiation).toBeCloseTo(pShot / S.RANDOM_STATUS.length, 12);
    // 250% status with 3 pellets: each pellet has 2 guaranteed procs + Bernoulli(0.5), not capped at 100%.
    const over = S.configure(base({ sc0: 2.5, ms0: 3, rate0: 1 }), [], { arcane: arc('encumber', { chance: 0.24 }) });
    const noPellet = Math.pow(1 - 0.24, 2) * (1 - 0.24 * 0.5);
    const expectedOver = 1 - Math.pow(noPellet, 3);
    expect(over.arcEncumber.perShot).toBeCloseTo(expectedOver, 12);
    expect(over.arcEncumber.perShot).toBeGreaterThan(1 - Math.pow(1 - 0.24, 3));
    // Fractional multishot 2.5 = 2 guaranteed pellets + one extra pellet with 50% chance.
    expect(S.encumberPerShot(0.5, 2.5, 0.24)).toBeCloseTo(1 - Math.pow(1 - 0.12, 2) * (1 - 0.5 * 0.12), 12);
    expect(S.encumberPerShot(2.5, 2.5, 0.24)).toBeCloseTo(1 - Math.pow(noPellet, 2) * (1 - 0.5 * (1 - noPellet)), 12);
    expect(S.encumberPerShot(0, 3, 0.24)).toBe(0);
  });

  it('Secondary Cryogenic adds 3 Cold stacks per Puncture proc and models batch arrivals with cap and expiry', () => {
    const b = base({ share: { Puncture: 1 }, sc0: 1, rate0: 1 });
    const c = S.configure(b, [], { arcane: arc('punctureCold', { stacks: 3, radius: 15 }) });
    expect(c.lamT.Puncture).toBeCloseTo(1, 12);
    expect(c.lamT.Cold).toBeCloseTo(3, 12);
    expect(c.lam).toBeCloseTo(4, 12);
    // Direct compound-Poisson check: 1 Puncture/s over a 6 s window, batches of 3, cap 10.
    const mu = 6, batch = 3, cap = 10;
    const pmf = (k: number, lam: number) => { let p = Math.exp(-lam); for (let i = 1; i <= k; i++) p *= lam / i; return p; };
    let expectStacks = 0, less = 0;
    for (let n = 0; n < cap; n++) {
      // Only Puncture batches add Cold when the weapon has no Cold damage.
      const prob = n % batch === 0 ? pmf(n / batch, mu) : 0;
      expectStacks += prob * n; less += prob;
    }
    expectStacks += (1 - less) * cap;
    const direct = S.batchStackExpectation(0, mu, batch, cap, (n) => n);
    expect(direct).toBeCloseTo(expectStacks, 12);
    expect(S.batchStackExpectation(0, 0, batch, cap, (n) => n)).toBe(0);
    // A low Puncture rate shows the batch effect: batches are not spread out like independent 1-stack procs.
    const baseC = base({ share: { Puncture: 1 }, sc0: 1, rate0: 0.2 });
    const cryo = S.configure(baseC, [], { arcane: arc('punctureCold', { stacks: 3, radius: 15 }) });
    const steady = S.evaluate(cryo, { detail: true }).steady;
    expect(steady.state.coldStacks).toBeCloseTo(S.batchStackExpectation(0, 0.2 * 6, 3, 10, (n) => n), 10);
    expect(steady.state.coldStacks).not.toBeCloseTo(S.expMin(3 * 0.2 * 6, 10, (n) => n), 3);
  });

  it('Secondary Shiver scales with active Cold stacks and applies the multiplicative wiki exceptions', () => {
    const b = base({ share: { Cold: 1 }, sc0: 1, rate0: 1, mag0: null });
    const e = enemy();
    const plain = S.configure(b, [], { weakRate: 0 });
    const shiver = S.configure(b, [], { weakRate: 0, arcane: arc('shiver', { per: 0.45 }) });
    const r0 = F.layerRates(plain, e, 10).hNon;
    const r1 = F.layerRates(shiver, e, 10).hNon;
    const stacks = S.expMin(1 * Math.min(10, 6), 10, (n) => n);
    expect(r1 / r0).toBeCloseTo(1 + 0.45 * stacks, 10);
    // With Hornet Strike the wiki exceptions (e.g. Epitaph) multiply instead of adding to damage mods.
    const hs: Mod = { name: 'Hornet Strike', dmg: 2.2 };
    const plainH = S.configure(b, [hs], { weakRate: 0 });
    const addH = S.configure(b, [hs], { weakRate: 0, arcane: arc('shiver', { per: 0.45 }) });
    const mulH = S.configure(b, [hs], { weakRate: 0, arcane: arc('shiver', { per: 0.45, mult: true }) });
    const baseH = F.layerRates(plainH, e, 10).hNon;
    expect(F.layerRates(addH, e, 10).hNon / baseH).toBeCloseTo(1 + (0.45 * stacks) / 3.2, 10);
    expect(F.layerRates(mulH, e, 10).hNon / baseH).toBeCloseTo(1 + 0.45 * stacks, 10);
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

  it('Shotgun Chipflip uses exact stationary shot uptime analytically and real 5 s timers in the simulation', () => {
    const arcane = { kind: 'chipflip', pellets: 3, critChance: 1.5, critDamage: 1.5, dur: 5 };
    const b = base({ B0: 10, share: { Impact: 1 }, ms0: 3, cc0: 0.2, cm0: 2, sc0: 0, rate0: 2, mag0: null });
    const c = S.configure(b, [], { arcane, weakRate: 0.5 });
    const p = 0.125; // 3 pellets, 50% weak: P(3 weak) = P(3 body) = 0.5^3
    const shots = 9; // 2 shots/s over 5 s: 9 later shots fit in the window
    expect(c.arcChip.pHead).toBeCloseTo(p, 12);
    expect(c.arcChip.pTail).toBeCloseTo(p, 12);
    expect(c.arcChip.shots).toBe(shots);
    expect(c.arcChip.upHead).toBeCloseTo(1 - Math.pow(1 - p, shots), 12);
    expect(c.arcChip.upTail).toBeCloseTo(1 - Math.pow(1 - p, shots), 12);
    expect(c.cc).toBeCloseTo(0.2 + 0.2 * 1.5 * (1 - Math.pow(1 - p, shots)), 12);
    expect(c.cm).toBeCloseTo(2 + 2 * 1.5 * (1 - Math.pow(1 - p, shots)), 12);
    // If the fire interval is longer than the 5 s buff, a trigger never reaches the next shot:
    // the simulation matches the unbuffed build exactly (no average-uptime shortcut).
    const slow = base({ B0: 10, share: { Impact: 1 }, ms0: 3, cc0: 0.2, cm0: 2, sc0: 0, rate0: 0.1, mag0: null });
    const plainC = S.configure(slow, [], { weakRate: 0.5 });
    const chipC = S.configure(slow, [], { weakRate: 0.5, arcane });
    expect(chipC.arcChip.shots).toBe(0);
    expect(chipC.arcChip.upHead).toBe(0);
    const health = { ...enemy(), health: 1e9 };
    const plainSim = F.fightSim(plainC, health, { T: 35 }, 2, 11);
    const chipSim = F.fightSim(chipC, health, { T: 35 }, 2, 11);
    expect(chipSim.kills).toBeCloseTo(plainSim.kills, 12);
    expect(chipSim.dmgPerSec.reduce((a, b2) => a + b2, 0)).toBeCloseTo(plainSim.dmgPerSec.reduce((a, b2) => a + b2, 0), 9);
  });

  it('Secondary Enervate groups pellets from one shot as one hit and caps activations at 30/s in simulation', () => {
    const b = base({ B0: 10, share: { Impact: 1 }, ms0: 3, cc0: 0.2, cm0: 2, sc0: 0, rate0: 1, mag0: null });
    const arcane = currentArcane(byKey.get('Secondary|Lex Prime')!, 'Secondary Enervate');
    expect(arcane).toMatchObject({ kind: 'critStacks', bonus: 0.1, reset: 6 });
    const cfg = S.configure(b, [], { arcane });
    const e = { ...enemy(), health: 1e9 };
    const slow = F.fightSim(cfg, e, { T: 4 }, 1, 3);
    expect(slow.changedStats?.enS?.max).toBe(4); // 4 shots, 12 pellets: still only 4 stacks
    const fastBase = base({ B0: 10, share: { Impact: 1 }, ms0: 3, cc0: 0.2, cm0: 2, sc0: 0, rate0: 60, mag0: null });
    const fastCfg = S.configure(fastBase, [], { arcane });
    const fast = F.fightSim(fastCfg, e, { T: 1 }, 1, 5);
    expect(fast.changedStats?.enS?.max).toBeLessThanOrEqual(30); // 60 shots/s capped at 30 activations/s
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
