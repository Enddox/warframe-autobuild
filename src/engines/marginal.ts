/* Precision-first marginal contributions: every slot percentage is a paired Monte Carlo study
 * with the same shot-by-shot engine that decides the build (runFightSim / fightSim).
 *
 * For each variant ("this build without slot X") we run the same seeds and horizon as the full
 * build, discard the same warm-up kills and compare steady inter-kill intervals run by run:
 *   gain_r = T_without[r] / T_full[r] - 1
 * The reported % DPS is the mean of gain_r x 100 (kill-speed gain; effective DPS vs the same
 * enemy scales by the same factor). Batches are added only while the 95% CI is wider than the
 * requested tolerance, up to maxRuns. Common random numbers make the paired estimate much
 * tighter than two independent simulations of the same length.
 */
import { runFightSim, type FightSimResult } from './combat';

export interface PairedGain {
  /** Mean paired kill-speed gain, in percent. Positive means removing the slot slows the fight. */
  gain: number | null;
  /** 95% confidence half-width, in percentage points. */
  ci: number | null;
  /** Paired run positions examined (min of both sample lengths). */
  runs: number;
  /** Pairs where both the full build and the variant killed at least once. */
  valid: number;
  missingFull: number;
  missingVariant: number;
}

export interface MarginalVariant { key: string; cfg: any; }

export interface MarginalEstimate extends PairedGain {
  converged: boolean;
  atMax: boolean;
}

export interface MarginalProgress {
  fullRuns: number;
  done: boolean;
}

export interface MarginalStudyOptions {
  fullCfg: any;
  enemy: any;
  env?: any;
  variants: MarginalVariant[];
  T: number;
  warmupKills?: number;
  initialRuns?: number;
  batchRuns?: number;
  maxRuns?: number;
  seed?: number;
  /** Stop when the 95% CI half-width is <= max(absTol, relTol * |gain|), both in percent. */
  absTol?: number;
  relTol?: number;
  onProgress?: (estimates: Record<string, MarginalEstimate>, info: MarginalProgress) => void;
  /** Receives the current index-aligned full-build steady samples after each full batch. */
  onFullSamples?: (samples: Array<number | null>) => void;
  isCancelled?: () => boolean;
  yieldControl?: () => Promise<void>;
  /** Test seam; production uses runFightSim. */
  runner?: (cfg: any, enemy: any, env: any, runs: number, seed: number) => FightSimResult;
}

export const MARGINAL_Z95 = 1.96;

function perRunOf(sim: FightSimResult): Array<number | null> {
  if (Array.isArray(sim.steadyPerRun)) return sim.steadyPerRun;
  // Compatibility for custom runners in tests: no null placeholders, so align killed runs.
  return (sim.steadySamples || []).slice();
}

export function pairedGain(full: Array<number | null>, variant: Array<number | null>): PairedGain {
  const n = Math.min(full.length, variant.length);
  const ratios: number[] = [];
  let missingFull = 0, missingVariant = 0;
  for (let i = 0; i < n; i++) {
    const tf = full[i], tv = variant[i];
    const fOk = tf != null && Number.isFinite(tf) && tf > 0;
    const vOk = tv != null && Number.isFinite(tv) && tv > 0;
    if (!fOk) { missingFull++; continue; }
    if (!vOk) { missingVariant++; continue; }
    ratios.push(tv / tf - 1);
  }
  if (!ratios.length) {
    return { gain: null, ci: null, runs: n, valid: 0, missingFull, missingVariant };
  }
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  let ci: number | null = null;
  if (ratios.length >= 2) {
    let sq = 0;
    for (const v of ratios) { const d = v - mean; sq += d * d; }
    const sd = Math.sqrt(sq / (ratios.length - 1));
    const se = sd / Math.sqrt(ratios.length);
    ci = MARGINAL_Z95 * se * 100;
  }
  return { gain: mean * 100, ci, runs: n, valid: ratios.length, missingFull, missingVariant };
}

export interface SteadySummary {
  runs: number; valid: number; ttk: number | null; dps: number | null; kpm: number | null;
}

/** Mean steady inter-kill interval and effective DPS vs an enemy with the given health pool. */
export function steadySummary(samples: Array<number | null>, pool: number): SteadySummary {
  const vals: number[] = [];
  for (const v of samples) if (v != null && Number.isFinite(v) && v > 0) vals.push(v);
  if (!vals.length) return { runs: samples.length, valid: 0, ttk: null, dps: null, kpm: null };
  const ttk = vals.reduce((a, b) => a + b, 0) / vals.length;
  return {
    runs: samples.length, valid: vals.length, ttk,
    dps: pool > 0 ? pool / ttk : null,
    kpm: 60 / ttk,
  };
}

export function marginalTolerance(gain: number, absTol = 0.5, relTol = 0.02) {
  return Math.max(absTol, relTol * Math.abs(gain));
}

export async function runMarginalStudy(o: MarginalStudyOptions): Promise<Record<string, MarginalEstimate> | null> {
  const variants = o.variants || [];
  const estimates: Record<string, MarginalEstimate> = {};
  if (!variants.length) {
    o.onProgress?.(estimates, { fullRuns: 0, done: true });
    return estimates;
  }
  const maxRuns = Math.max(1, Math.floor(o.maxRuns ?? 192));
  const initial = Math.max(2, Math.min(maxRuns, Math.floor(o.initialRuns ?? 48)));
  const batch = Math.max(1, Math.floor(o.batchRuns ?? 24));
  const warmup = Math.max(0, Math.floor(o.warmupKills ?? 5));
  const seed0 = (o.seed ?? 1) >>> 0;
  const absTol = o.absTol ?? 0.5, relTol = o.relTol ?? 0.02;
  const runner = o.runner || runFightSim;
  const yieldControl = o.yieldControl || (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const env = Object.assign({}, o.env || {}, { T: o.T, warmupKills: warmup, trace: false, trackStats: false });
  const cancelled = () => !!(o.isCancelled && o.isCancelled());
  const seedFor = (start: number) => (seed0 + start * 7919) >>> 0;

  const fullSamples: Array<number | null> = [];
  const variantSamples: Record<string, Array<number | null>> = {};
  for (const v of variants) variantSamples[v.key] = [];
  const active = new Set(variants.map((v) => v.key));

  async function ensureFull(target: number) {
    while (fullSamples.length < target && fullSamples.length < maxRuns) {
      if (cancelled()) return false;
      const count = Math.min(target - fullSamples.length, maxRuns - fullSamples.length);
      const sim = runner(o.fullCfg, o.enemy, env, count, seedFor(fullSamples.length));
      for (const x of perRunOf(sim)) fullSamples.push(x);
      if (cancelled()) return false;
      await yieldControl();
    }
    return !cancelled();
  }

  let target = initial;
  while (active.size && target <= maxRuns) {
    if (!(await ensureFull(target))) return null;
    o.onFullSamples?.(fullSamples.slice());
    for (const v of variants) {
      if (!active.has(v.key)) continue;
      if (cancelled()) return null;
      const samples = variantSamples[v.key];
      const need = Math.min(target, maxRuns) - samples.length;
      if (need > 0) {
        const sim = runner(v.cfg, o.enemy, env, need, seedFor(samples.length));
        for (const x of perRunOf(sim)) samples.push(x);
        if (cancelled()) return null;
      }
      const pg = pairedGain(fullSamples, samples);
      const tol = pg.gain == null ? 0 : marginalTolerance(pg.gain, absTol, relTol);
      const converged = pg.ci != null && pg.gain != null && pg.ci <= tol;
      const atMax = pg.runs >= maxRuns;
      estimates[v.key] = { ...pg, converged, atMax };
      if (converged || atMax) active.delete(v.key);
      o.onProgress?.({ ...estimates }, { fullRuns: fullSamples.length, done: active.size === 0 });
      await yieldControl();
    }
    if (target >= maxRuns) break;
    target = Math.min(maxRuns, target + batch);
  }
  return estimates;
}
