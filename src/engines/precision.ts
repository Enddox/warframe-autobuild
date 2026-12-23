/* Precision ranking: adaptive Monte Carlo race using the exact shot-by-shot simulation.
 *
 * Used for the final choice between the best candidates. It fixes the two remaining gaps of the
 * deterministic expected engine (Enervate cycle-average and fractional expectations without
 * random overkill / proc clumping) by running real rolls. Candidates are compared with common
 * seeds; batches continue on the leader and every statistically close rival until the gap is
 * larger than the combined standard error (z = 2.5) or maxRuns is reached.
 */
import { runFightSim } from './combat';

export interface McCandidate { id: any; cfg: any; T?: number; }
export interface McRaceOptions {
  enemy: any; env?: any;
  initialRuns?: number; batchRuns?: number; maxRuns?: number;
  warmupKills?: number; z?: number; seed?: number; T?: number;
}
export interface McStats {
  mean: number; sd: number; se: number; runs: number; samples: number;
  rate: number; finite: boolean;
}
export interface McResult extends McStats { id: any; }

/* Pick a simulation horizon long enough to observe `minKills` expected kills, stepped in 60 s
 * blocks up to maxT (slow melee still gets 20-30 kills instead of a noisy handful). */
export function horizonForRate(rate: number, minKills = 30, maxT = 300) {
  if (!(rate > 0) || !isFinite(rate)) return maxT;
  let T = 60;
  while (T < maxT && rate * T < minKills) T += 60;
  return T;
}

function statsOf(samples: number[], runs: number): McStats {
  const n = samples.length;
  if (!n) return { mean: Infinity, sd: Infinity, se: Infinity, runs, samples: 0, rate: 0, finite: false };
  let sum = 0; for (const v of samples) sum += v;
  const mean = sum / n;
  if (n < 2) return { mean, sd: Infinity, se: Infinity, runs, samples: n, rate: mean > 0 ? 1 / mean : 0, finite: true };
  let sq = 0; for (const v of samples) { const d = v - mean; sq += d * d; }
  const sd = Math.sqrt(sq / (n - 1)), se = sd / Math.sqrt(n);
  return { mean, sd, se, runs, samples: n, rate: mean > 0 ? 1 / mean : 0, finite: true };
}

export function raceMonteCarlo(cands: McCandidate[], o: McRaceOptions): McResult[] {
  const initial = Math.max(2, o.initialRuns ?? 24), batch = Math.max(1, o.batchRuns ?? 24), maxRuns = Math.max(initial, o.maxRuns ?? 192);
  const warmup = Math.max(0, Math.floor(o.warmupKills ?? 5));
  const z = o.z ?? 2.5, seed = o.seed ?? 1;
  const baseEnv = o.env || {};
  const st = cands.map(() => ({ runs: 0, samples: [] as number[] }));
  function add(i: number, count: number) {
    const s = st[i], b = Math.min(count, maxRuns - s.runs);
    if (b <= 0) return;
    const T = cands[i].T ?? o.T ?? 60;
    const sim = runFightSim(cands[i].cfg, o.enemy, { ...baseEnv, T, warmupKills: warmup, trace: false }, b, (seed + s.runs * 7919) >>> 0);
    s.runs += b;
    for (const v of sim.steadySamples) s.samples.push(v);
  }
  function sameSamples(a: number[], b: number[]) {
    if (a.length !== b.length || !a.length) return false;
    for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - b[k]) > 1e-12) return false;
    return true;
  }
  for (let i = 0; i < cands.length; i++) add(i, initial);
  for (let guard = 0; guard < 64; guard++) {
    const stats = st.map((s) => statsOf(s.samples, s.runs));
    const finiteIdx = stats.map((s, i) => (s.finite ? i : -1)).filter((i) => i >= 0);
    if (!finiteIdx.length) break;
    finiteIdx.sort((a, b) => stats[a].mean - stats[b].mean);
    const best = finiteIdx[0], bs = stats[best];
    const hot: number[] = [];
    for (const i of finiteIdx) {
      if (i === best) continue;
      // Identical per-run samples under the same seeds mean identical kill behaviour on these
      // runs (e.g. several one-shot builds sharing fire rate/reload): extra runs cannot separate them.
      if (sameSamples(st[i].samples, st[best].samples)) continue;
      const s = stats[i];
      const threshold = z * Math.sqrt((bs.se || Infinity) ** 2 + (s.se || Infinity) ** 2);
      if (!(s.mean - bs.mean > threshold)) hot.push(i);
    }
    if (!hot.length) break;
    const toRun = [best, ...hot].filter((i) => st[i].runs < maxRuns);
    if (!toRun.length) break;
    for (const i of toRun) add(i, batch);
  }
  const out = cands.map((c, i) => ({ id: c.id, ...statsOf(st[i].samples, st[i].runs) }));
  out.sort((a, b) => {
    if (a.finite !== b.finite) return a.finite ? -1 : 1;
    return a.mean - b.mean;
  });
  return out;
}
