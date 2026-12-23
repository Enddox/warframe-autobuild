import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { horizonForRate, raceMonteCarlo } from './precision';

function cfgFor(B0: number, o: Record<string, unknown> = {}) {
  const base = Object.assign({
    B0, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0, rate0: 1, mag0: null, reload0: null,
    melee: true, primary: false, isBow: false, battery: false, noMagBonus: false,
  }, o);
  return S.configure(base, [], {});
}
const enemy = (health: number) => ({ overguard: 0, shield: 0, health, armor: 0, mods: {}, bonusGroup: null, weakMult: 3, level: 1 });

describe('precision Monte Carlo ranking', () => {
  it('picks a simulation horizon long enough for a meaningful sample of kills', () => {
    expect(horizonForRate(1)).toBe(60);
    expect(horizonForRate(0.5)).toBe(60);
    expect(horizonForRate(0.2)).toBe(180);
    expect(horizonForRate(0.11)).toBe(300);
    expect(horizonForRate(0)).toBe(300);
    expect(horizonForRate(Infinity)).toBe(300);
  });

  it('exposes steady-state samples after warm-up kills in fightSim', () => {
    const cfg = cfgFor(100);
    const e = enemy(250); // three shots per enemy -> 3 s between kills (melee rate 1)
    const sim = F.fightSim(cfg, e, { T: 60, warmupKills: 5, trace: false }, 4, 7);
    expect(sim.steadySamples.length).toBe(4);
    expect(sim.runs).toBe(4);
    expect(sim.trace).toBeNull();
    expect(sim.steadyTtk).toBeGreaterThan(2.9);
    expect(sim.steadyTtk).toBeLessThan(3.1);
    expect(sim.steadyRate).toBeCloseTo(1 / (sim.steadyTtk as number), 12);
    // Without warm-up the existing simulated TTK/cards are untouched and samples still exist.
    const plain = F.fightSim(cfg, e, { T: 60, trace: false }, 2, 7);
    expect(plain.ttk).not.toBeNull();
    expect(plain.steadySamples.length).toBe(2);
    expect(plain.steadyTtk).not.toBeNull();
  });

  it('races real simulations and ranks faster configs first', () => {
    const e = enemy(150); // 100 dmg needs 2 shots, 60 dmg needs 3 shots, 20 dmg needs 8 shots
    const fast = cfgFor(100), mid = cfgFor(60), slow = cfgFor(20);
    const race = raceMonteCarlo([
      { id: 'slow', cfg: slow, T: 60 },
      { id: 'fast', cfg: fast, T: 60 },
      { id: 'mid', cfg: mid, T: 60 },
    ], { enemy: e, initialRuns: 12, batchRuns: 12, maxRuns: 48, warmupKills: 5, seed: 3 });
    expect(race.map((r) => r.id)).toEqual(['fast', 'mid', 'slow']);
    expect(race[0].mean).toBeLessThan(race[1].mean);
    expect(race[1].mean).toBeLessThan(race[2].mean);
    for (const r of race) { expect(r.runs).toBeLessThanOrEqual(48); expect(r.runs).toBeGreaterThanOrEqual(12); expect(r.finite).toBe(true); }
  });

  it('stops early for behaviourally identical candidates (same seed, same samples)', () => {
    const e = enemy(150), cfg = cfgFor(100);
    const race = raceMonteCarlo([
      { id: 'a', cfg, T: 60 },
      { id: 'b', cfg, T: 60 },
    ], { enemy: e, initialRuns: 24, batchRuns: 24, maxRuns: 96, warmupKills: 5, seed: 1 });
    expect(race.length).toBe(2);
    expect(race.every((r) => r.runs === 24)).toBe(true);
    expect(race[0].mean).toBeCloseTo(race[1].mean, 12);
  });

  it('respects the run cap and reports finite rates', () => {
    const e = enemy(150);
    const race = raceMonteCarlo([{ id: 'x', cfg: cfgFor(100), T: 60 }], { enemy: e, initialRuns: 60, batchRuns: 24, maxRuns: 72, warmupKills: 5, seed: 2 });
    expect(race[0].runs).toBe(60); // single candidate has no rival to race
    expect(race[0].finite).toBe(true);
    expect(race[0].rate).toBeCloseTo(1 / race[0].mean, 12);
  });
});
