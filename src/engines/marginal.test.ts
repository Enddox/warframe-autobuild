import { describe, expect, it } from 'vitest';
import * as S from './sim';
import { runFightSim } from './combat';
import { marginalTolerance, pairedGain, runMarginalStudy, steadySummary, type MarginalEstimate } from './marginal';

function enemy(o: Record<string, unknown> = {}) {
  return Object.assign({ overguard: 0, shield: 0, health: 100, armor: 0, mods: {}, bonusGroup: null, weakMult: 3 }, o);
}
function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 10, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0, rate0: 4, mag0: null, reload0: null,
    melee: false, primary: true, isBow: false, battery: false, noMagBonus: false,
  }, o);
}

describe('paired simulated % DPS marginal', () => {
  it('computes the paired mean, confidence interval and missing-run counts', () => {
    const g = pairedGain([2, 2, 2, 2], [3, 4, 2, 3]);
    expect(g.valid).toBe(4);
    expect(g.runs).toBe(4);
    expect(g.gain).toBeCloseTo(50, 12);
    // ratios: 0.5, 1, 0, 0.5 -> sample sd 0.408248, se 0.204124, 95% half-width 40.0 pp
    expect(g.ci).toBeCloseTo(40.0081, 3);
    expect(pairedGain([1], [2]).ci).toBeNull();
    expect(pairedGain([1, 0, 1, 1], [2, 2, null, 3])).toMatchObject({
      runs: 4, valid: 2, missingFull: 1, missingVariant: 1,
    });
    const none = pairedGain([null, 1], [1, null]);
    expect(none).toMatchObject({ gain: null, ci: null, valid: 0, missingFull: 1, missingVariant: 1 });
  });

  it('uses an absolute floor and a relative tolerance scaled by the measured gain', () => {
    expect(marginalTolerance(10)).toBeCloseTo(0.5, 12);
    expect(marginalTolerance(100)).toBeCloseTo(2, 12);
    expect(marginalTolerance(-200)).toBeCloseTo(4, 12);
    expect(marginalTolerance(30, 1, 0.01)).toBeCloseTo(1, 12);
  });

  it('stops after the initial paired batch when the confidence interval already meets the tolerance', async () => {
    const calls: Array<{ id: string; runs: number; seed: number }> = [];
    const runner = (cfg: any, _enemy: any, _env: any, runs: number, seed: number) => {
      calls.push({ id: cfg.id, runs, seed });
      const values = new Array(runs).fill(cfg.id === 'full' ? 2 : 3);
      return { steadyPerRun: values, steadySamples: values } as any;
    };
    let yields = 0;
    const progress: Array<{ fullRuns: number; done: boolean }> = [];
    const res = await runMarginalStudy({
      fullCfg: { id: 'full' }, enemy: enemy(), variants: [{ key: 'mod', cfg: { id: 'without' } }],
      T: 60, initialRuns: 4, batchRuns: 2, maxRuns: 8, seed: 1,
      runner,
      yieldControl: async () => { yields++; },
      onProgress: (_e, info) => { progress.push(info); },
    });
    expect(res).not.toBeNull();
    expect(res!.mod.gain).toBeCloseTo(50, 12);
    expect(res!.mod.ci).toBeCloseTo(0, 12);
    expect(res!.mod.converged).toBe(true);
    expect(res!.mod.atMax).toBe(false);
    expect(res!.mod.runs).toBe(4);
    expect(calls).toEqual([{ id: 'full', runs: 4, seed: 1 }, { id: 'without', runs: 4, seed: 1 }]);
    expect(yields).toBeGreaterThan(0);
    expect(progress).toEqual([{ fullRuns: 4, done: true }]);
  });

  it('adds batches to the full build and every active variant with shared seed offsets until maxRuns', async () => {
    const logs: Array<{ id: string; runs: number; seed: number }> = [];
    const calls: Array<{ id: string; runs: number; seed: number; env: any }> = [];
    const runner = (cfg: any, _enemy: any, env: any, runs: number, seed: number) => {
      logs.push({ id: cfg.id, runs, seed });
      calls.push({ id: cfg.id, runs, seed, env });
      const start = Math.round((((seed >>> 0) - 1) >>> 0) / 7919);
      const values: number[] = [];
      for (let j = 0; j < runs; j++) {
        const i = start + j;
        // Deterministic but noisy relative gains so the CI never reaches zero.
        values.push(cfg.id === 'full' ? 2 : 2 * (1 + ((i % 2) ? 0.42 : 0.17)));
      }
      return { steadyPerRun: values, steadySamples: values.filter((_, k) => values[k] != null) } as any;
    };
    const progress: Array<{ fullRuns: number; done: boolean }> = [];
    const res = await runMarginalStudy({
      fullCfg: { id: 'full' }, enemy: enemy(), variants: [{ key: 'mod', cfg: { id: 'without' } }],
      T: 90, warmupKills: 3, initialRuns: 4, batchRuns: 2, maxRuns: 8, seed: 1,
      absTol: 0, relTol: 0,
      env: { shieldMech: true },
      runner,
      yieldControl: async () => {},
      onProgress: (_e, info) => { progress.push(info); },
    });
    expect(res!.mod.atMax).toBe(true);
    expect(res!.mod.converged).toBe(false);
    expect(res!.mod.runs).toBe(8);
    expect(res!.mod.valid).toBe(8);
    const off4 = (1 + 4 * 7919) >>> 0, off6 = (1 + 6 * 7919) >>> 0;
    expect(logs).toEqual([
      { id: 'full', runs: 4, seed: 1 }, { id: 'without', runs: 4, seed: 1 },
      { id: 'full', runs: 2, seed: off4 }, { id: 'without', runs: 2, seed: off4 },
      { id: 'full', runs: 2, seed: off6 }, { id: 'without', runs: 2, seed: off6 },
    ]);
    for (const c of calls) {
      expect(c.env.T).toBe(90);
      expect(c.env.warmupKills).toBe(3);
      expect(c.env.trace).toBe(false);
      expect(c.env.shieldMech).toBe(true);
    }
    expect(progress.map((p) => p.fullRuns)).toEqual([4, 6, 8]);
    expect(progress.map((p) => p.done)).toEqual([false, false, true]);
  });

  it('stops a variant while another variant keeps refining, keeping the stopped estimate paired to its own runs', async () => {
    const logs: Array<{ id: string; runs: number; seed: number }> = [];
    const runner = (cfg: any, _enemy: any, _env: any, runs: number, seed: number) => {
      logs.push({ id: cfg.id, runs, seed });
      const start = Math.round((((seed >>> 0) - 1) >>> 0) / 7919);
      const values: number[] = [];
      for (let j = 0; j < runs; j++) {
        const i = start + j;
        if (cfg.id === 'full') values.push(2);
        else if (cfg.id === 'steady') values.push(3); // exact 50%, converges immediately
        else values.push(2 * (1 + ((i % 2) ? 0.42 : 0.17)));
      }
      return { steadyPerRun: values, steadySamples: values } as any;
    };
    const progress: Array<Record<string, MarginalEstimate>> = [];
    const res = await runMarginalStudy({
      fullCfg: { id: 'full' }, enemy: enemy(), variants: [
        { key: 'steady', cfg: { id: 'steady' } }, { key: 'noisy', cfg: { id: 'noisy' } },
      ],
      T: 60, initialRuns: 4, batchRuns: 2, maxRuns: 8, seed: 1, absTol: 0, relTol: 0,
      runner, yieldControl: async () => {},
      onProgress: (e) => { progress.push(e); },
    });
    expect(res!.steady).toMatchObject({ converged: true, atMax: false, runs: 4 });
    expect(res!.noisy).toMatchObject({ converged: false, atMax: true, runs: 8 });
    expect(logs.filter((l) => l.id === 'steady')).toHaveLength(1);
    expect(logs.filter((l) => l.id === 'noisy')).toHaveLength(3);
    // The steady variant's final estimate still reports its 4 paired runs, not the full build's 8.
    expect(res!.steady.runs).toBe(4);
    expect(progress[progress.length - 1].steady.runs).toBe(4);
  });

  it('honours cancellation before doing work or after a call', async () => {
    let called = 0;
    const baseOpts = {
      fullCfg: { id: 'full' }, enemy: enemy(), variants: [{ key: 'mod', cfg: { id: 'without' } }],
      T: 60, initialRuns: 4, batchRuns: 2, maxRuns: 4, seed: 1,
      runner: () => { called++; return { steadyPerRun: [2, 2, 2, 2], steadySamples: [2, 2, 2, 2] } as any; },
      yieldControl: async () => {},
    };
    expect(await runMarginalStudy({ ...baseOpts, isCancelled: () => true })).toBeNull();
    expect(called).toBe(0);
    expect(await runMarginalStudy({ ...baseOpts, isCancelled: () => called >= 1 })).toBeNull();
    expect(called).toBe(1);
  });

  it('summarizes simulated full-build DPS and exposes the paired full samples', async () => {
    const sum = steadySummary([2, 4, null, 3], 90);
    expect(sum.valid).toBe(3);
    expect(sum.runs).toBe(4);
    expect(sum.ttk).toBeCloseTo(3, 12);
    expect(sum.dps).toBeCloseTo(30, 12);
    expect(sum.kpm).toBeCloseTo(20, 12);
    expect(steadySummary([null, null], 90)).toMatchObject({ valid: 0, ttk: null, dps: null, kpm: null });

    let captured: Array<number | null> = [];
    let fullCalls = 0;
    const runner = (cfg: any, _enemy: any, _env: any, runs: number, seed: number) => {
      if (cfg.id === 'full') fullCalls++;
      const start = Math.round((((seed >>> 0) - 1) >>> 0) / 7919);
      const values: number[] = [];
      for (let j = 0; j < runs; j++) {
        const i = start + j;
        if (cfg.id === 'full') values.push(2);
        else values.push(2 * (1 + ((i % 2) ? 0.42 : 0.17)));
      }
      return { steadyPerRun: values, steadySamples: values } as any;
    };
    await runMarginalStudy({
      fullCfg: { id: 'full' }, enemy: enemy(), variants: [{ key: 'mod', cfg: { id: 'v' } }],
      T: 60, initialRuns: 4, batchRuns: 2, maxRuns: 8, seed: 1, absTol: 0, relTol: 0,
      runner, yieldControl: async () => {},
      onFullSamples: (s) => { captured = s; },
    });
    expect(fullCalls).toBe(3);
    expect(captured).toEqual([2, 2, 2, 2, 2, 2, 2, 2]);
  });

  it('runs the real shot-by-shot engine on paired common seeds and reports a positive gain for a damage mod', async () => {
    const b = base();
    const plain = S.configure(b, [], {});
    const boosted = S.configure(b, [{ name: 'Damage test', dmg: 1 }], {});
    const sim = runFightSim(boosted, enemy(), { T: 12, warmupKills: 1, trace: false }, 4, 3);
    expect(sim.steadyPerRun).toHaveLength(4);
    expect(sim.steadyPerRun.every((x) => x != null && Number.isFinite(x))).toBe(true);
    const res = await runMarginalStudy({
      fullCfg: boosted, enemy: enemy(), variants: [{ key: 'damage', cfg: plain }],
      T: 12, warmupKills: 1, initialRuns: 4, batchRuns: 4, maxRuns: 8, seed: 3,
      yieldControl: async () => {},
    });
    expect(res!.damage.gain).toBeGreaterThan(40);
    expect(res!.damage.valid).toBe(res!.damage.runs);
    expect(res!.damage.runs).toBeLessThanOrEqual(8);
    expect(res!.damage.ci).not.toBeNull();
    expect(res!.damage.ci!).toBeLessThan(1e-6); // deterministic synthetic fight: all paired ratios identical
    expect(res!.damage.converged).toBe(true);
  });
});
