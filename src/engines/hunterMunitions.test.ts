import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { MODS_DATA } from '../data';
import { without } from '../lib/build/model';

const allMods = Object.values(MODS_DATA.families).flatMap((f) => f.mods);
const mod = (name: string) => {
  const m = allMods.find((x) => x.name === name);
  if (!m) throw new Error('missing mod ' + name);
  return m;
};
function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 100, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0, rate0: 1, mag0: null, reload0: null,
    melee: false, primary: true, isBow: false, battery: false, noMagBonus: false,
  }, o);
}
function beamBase(o: Record<string, unknown> = {}) {
  return Object.assign(base(o), {
    ms0: 2, ammoBase: 1,
    beam: { rampStart: 1, rampTime: 0.6, decayDelay: 0.8, decayTime: 2, ammoPerTick: 1, microwave: false },
  });
}
const enemy = (o: Record<string, unknown> = {}) => Object.assign({ overguard: 0, shield: 0, health: 1e9, armor: 0, mods: {} }, o);

// With B0=100, Slash ticks deal 0.35 × base damage per tick for 6 ticks.
const SLASH_DOT_PER_CRIT_X2 = 0.35 * 100 * 6 * 2; // 420

describe('Hunter Munitions: conditional crit multiplier and forced-proc dedup', () => {
  it('uses the critical multiplier conditioned on crit for forced Slash (expected and analytic engines)', () => {
    const cfg = S.configure(base({ cc0: 0.5, cm0: 2 }), [mod('Hunter Munitions')], {});
    expect(cfg.pCrit).toBeCloseTo(0.5, 12);
    expect(cfg.lamT.Slash).toBeCloseTo(0.15, 12); // 50% crit × 30% HM, independent of status
    expect(S.ratesAt(cfg, 100).Slash).toBeCloseTo(0.15, 12);
    // Proc-rate × crit multiplier: forced procs only come from critical hits, so the conditional multiplier is 2.
    expect(S.weightedCritRates(cfg, 100, 0, 1.5).Slash).toBeCloseTo(0.3, 12);

    const ev = S.evaluate(cfg, { armor: 0, T: 100, steps: 48, detail: true });
    expect(ev.steady.state.critE).toBeCloseTo(1.5, 12); // unconditional average crit multiplier
    expect(ev.steady.perType.Slash.dps).toBeCloseTo(0.15 * SLASH_DOT_PER_CRIT_X2, 9); // 63, not 47.25
    expect(F.layerRateParts(cfg, enemy(), 100).dot.hNon).toBeCloseTo(63, 9);

    // Deterministic expected engine: first shot at t=0 deals 150 expected direct damage; Slash ticks at
    // t=1..6 deal 10.5 each (0.15 × crit 2), so 183 HP dies on the 4th tick (old unconditional critE died at 5).
    const hm = S.configure(base({ cc0: 0.5, cm0: 2, rate0: 0.1 }), [mod('Hunter Munitions')], {});
    expect(F.engageDiscreteOnce(hm, enemy({ health: 183 }), { T: 100, maxT: 100 }).ttk).toBeCloseTo(4, 6);
    expect(F.engageDiscreteOnce(hm, enemy({ health: 193 }), { T: 100, maxT: 100 }).ttk).toBeCloseTo(5, 6);
  });

  it('applies Hunter Munitions once per merged beam tick with the conditional multiplier', () => {
    const cfg = S.configure(beamBase({ cc0: 0.5, cm0: 2, rate0: 1 }), [mod('Hunter Munitions')], {});
    expect(cfg.P).toBe(2);
    expect(cfg.dotMult).toBe(2);
    expect(cfg.lamT.Slash).toBeCloseTo(0.15, 12); // once per tick, not once per beam
    expect(S.ratesAt(cfg, 100).Slash).toBeCloseTo(0.15, 12);
    // Merged tick base = 200, crit conditional ×2: 0.15 procs/s × 0.35 × 200 × 2 × 6 ticks = 126 DPS.
    expect(S.evaluate(cfg, { armor: 0, T: 100, steps: 48, detail: true }).steady.perType.Slash.dps).toBeCloseTo(126, 9);
    expect(F.layerRateParts(cfg, enemy(), 100).dot.hNon).toBeCloseTo(126, 9);

    // Deterministic beam engine: first tick at t=0 deals 300 expected direct; DoT ticks deal 21 each,
    // so 384 HP dies at t=4 (385 HP needs the fifth tick).
    const slow = S.configure(beamBase({ cc0: 0.5, cm0: 2, rate0: 0.1 }), [mod('Hunter Munitions')], {});
    expect(F.engageDiscreteOnce(slow, enemy({ health: 384 }), { T: 100, maxT: 100 }).ttk).toBeCloseTo(4, 6);
    expect(F.engageDiscreteOnce(slow, enemy({ health: 385 }), { T: 100, maxT: 100 }).ttk).toBeCloseTo(5, 6);
  });

  it('deduplicates Hunter Munitions and Internal Bleeding into one forced Slash (54.5% / 79%)', () => {
    const fast = S.configure(base({ cc0: 1, cm0: 2, sc0: 1, rate0: 3 }), [mod('Hunter Munitions'), mod('Internal Bleeding')], {});
    expect(fast.conv).toEqual({ from: 'Impact', to: 'Slash', chance: 0.35 });
    expect(fast.lamT.Slash / fast.h).toBeCloseTo(0.545, 12); // 0.30 + 0.35 − 0.30×0.35, not 0.65
    expect(S.ratesAt(fast, 100).Slash / fast.h).toBeCloseTo(0.545, 12);
    // 3 hits/s × 0.545 procs × 420 damage per x2 crit Slash proc = 686.7 DPS.
    const expectedFast = 3 * 0.545 * SLASH_DOT_PER_CRIT_X2;
    expect(S.evaluate(fast, { armor: 0, T: 100, steps: 48, detail: true }).steady.perType.Slash.dps).toBeCloseTo(expectedFast, 8);
    expect(F.layerRateParts(fast, enemy(), 100).dot.hNon).toBeCloseTo(expectedFast, 8);

    const slow = S.configure(base({ cc0: 1, cm0: 2, sc0: 1, rate0: 1 }), [mod('Hunter Munitions'), mod('Internal Bleeding')], {});
    expect(slow.conv).toEqual({ from: 'Impact', to: 'Slash', chance: 0.7 });
    expect(slow.lamT.Slash / slow.h).toBeCloseTo(0.79, 12); // 0.30 + 0.70 − 0.30×0.70, not 1.00
    expect(S.ratesAt(slow, 100).Slash / slow.h).toBeCloseTo(0.79, 12);

    // Deterministic expected engine at slow cadence: first shot deals 200 expected direct; expected Slash
    // ticks are 55.3 (0.79 × x2 crit), so 500 HP needs 6 ticks (summing 1.00 would kill at 5).
    const deterministic = S.configure(base({ cc0: 1, cm0: 2, sc0: 1, rate0: 0.1 }), [mod('Hunter Munitions'), mod('Internal Bleeding')], {});
    expect(F.engageDiscreteOnce(deterministic, enemy({ health: 500 }), { T: 100, maxT: 100 }).ttk).toBeCloseTo(6, 6);
  });

  it('weights mixed forced/conversion Slash by critical and non-critical components', () => {
    const cfg = S.configure(base({ cc0: 0.5, cm0: 2, sc0: 1, rate0: 3 }), [mod('Hunter Munitions'), mod('Internal Bleeding')], {});
    // Per hit: HM on crit a=0.15, conversion b=0.35, union = 0.15 + 0.35 − 0.0525 = 0.4475.
    // Critical component pCrit×(0.30 + 0.35 − 0.105) = 0.2725 (×2); non-critical conversion 0.5×0.35 = 0.175 (×1).
    const union = 0.4475, partCrit = 0.2725, partNon = 0.175;
    const avgCrit = (partCrit * 2 + partNon) / union; // 1.6089385...
    expect(cfg.lamT.Slash / cfg.h).toBeCloseTo(union, 12);
    expect(S.ratesAt(cfg, 100).Slash / cfg.h).toBeCloseTo(union, 12);
    const weighted = S.weightedCritRates(cfg, 100, 0, 1.5).Slash;
    expect(weighted / S.ratesAt(cfg, 100).Slash).toBeCloseTo(avgCrit, 12);
    const expectedDps = 3 * union * (avgCrit / 2) * SLASH_DOT_PER_CRIT_X2; // 453.6
    expect(expectedDps).toBeCloseTo(453.6, 9);
    expect(S.evaluate(cfg, { armor: 0, T: 100, steps: 48, detail: true }).steady.perType.Slash.dps).toBeCloseTo(expectedDps, 8);
    expect(F.layerRateParts(cfg, enemy(), 100).dot.hNon).toBeCloseTo(expectedDps, 8);

    // Conversion alone (no HM) keeps the unconditional average critical multiplier, because it fires on crits and non-crits.
    const convOnly = S.configure(base({ cc0: 0.5, cm0: 2, sc0: 1, rate0: 3 }), [mod('Internal Bleeding')], {});
    expect(convOnly.lamT.Slash / convOnly.h).toBeCloseTo(0.35, 12);
    expect(S.weightedCritRates(convOnly, 100, 0, 1.5).Slash / S.ratesAt(convOnly, 100).Slash).toBeCloseTo(1.5, 12);
    expect(S.evaluate(convOnly, { armor: 0, T: 100, steps: 48, detail: true }).steady.perType.Slash.dps).toBeCloseTo(3 * 0.35 * 1.5 * 0.35 * 100 * 6, 8); // 330.75
  });

  it('deduplicates mixed beam ticks (P=2, 70% slow conversion) and keeps them once per tick', () => {
    const cfg = S.configure(beamBase({ cc0: 1, cm0: 2, sc0: 1, rate0: 1 }), [mod('Hunter Munitions'), mod('Internal Bleeding')], {});
    expect(cfg.P).toBe(2);
    expect(cfg.conv).toEqual({ from: 'Impact', to: 'Slash', chance: 0.7 });
    // Two merged Impact procs at 70% conversion: 1 − 0.3² = 0.91. With HM 0.30: union = 0.30 + 0.91 − 0.273 = 0.937.
    expect(cfg.convPerHit.Slash).toBeCloseTo(0.91, 12);
    expect(cfg.lamT.Slash).toBeCloseTo(0.937, 12);
    expect(S.ratesAt(cfg, 100).Slash).toBeCloseTo(0.937, 12);
    // 0.937 ticks/s × 0.35 × merged 200 × crit 2 × 6 ticks = 787.08 DPS (summing to 1.21 would give 1016.4).
    expect(S.evaluate(cfg, { armor: 0, T: 100, steps: 48, detail: true }).steady.perType.Slash.dps).toBeCloseTo(787.08, 8);
    expect(F.layerRateParts(cfg, enemy(), 100).dot.hNon).toBeCloseTo(787.08, 8);

    // Stochastic check: real rolls also dedup both forced sources (54.5% per hit, 420 damage per x2 Slash proc).
    const stochastic = S.configure(base({ cc0: 1, cm0: 2, sc0: 1, rate0: 3 }), [mod('Hunter Munitions'), mod('Internal Bleeding')], {});
    const sim = F.fightSim(stochastic, enemy({ health: 1e9 }), { T: 120, trace: false }, 20, 7);
    expect(sim.procs.Slash / stochastic.h).toBeCloseTo(0.545, 2);
  });

  it('removes forced/conversion sources with their type for leave-one-out contributions', () => {
    const cfg = S.configure(base({ cc0: 0.5, cm0: 2, sc0: 1, rate0: 3 }), [mod('Hunter Munitions'), mod('Internal Bleeding')], {});
    const noSlash = without(cfg, 'Slash');
    expect(S.ratesAt(noSlash, 100).Slash).toBe(0);
    expect(S.weightedCritRates(noSlash, 100, 0, 1.5).Slash).toBe(0);
    expect(S.ratesAt(noSlash, 100).Impact).toBeGreaterThan(0);
    // Removing Impact also removes the Impact→Slash conversion, but HM's 30% on crit remains (0.5 × 0.3 = 0.15/hit).
    const noImpact = without(cfg, 'Impact');
    expect(S.ratesAt(noImpact, 100).Impact).toBe(0);
    expect(S.ratesAt(noImpact, 100).Slash / noImpact.h).toBeCloseTo(0.15, 12);
  });
});
