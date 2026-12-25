/* Status-effect combat model.
 *
 * Two engines share one configuration:
 *   1. evaluate()  - analytic expected-value model (Poisson-distributed stacks). Fast enough to score
 *                    thousands of candidate builds.
 *   2. simulate()  - stochastic simulation of the same rules, shot by shot. Used to verify and
 *                    visualise the final build.
 *
 * Ported from the vanilla sim.js for the React rewrite; numeric behaviour is kept identical.
 */

import { beamProfile } from './beam';
export const TYPES = ['Impact', 'Puncture', 'Slash', 'Heat', 'Cold', 'Electricity', 'Toxin', 'Blast', 'Radiation', 'Gas', 'Magnetic', 'Viral', 'Corrosive', 'Void', 'Tau', 'Bind', 'Marrow', 'Rend'];
const PHYS = ['Impact', 'Puncture', 'Slash'];
const COMBO: Record<string, string> = { 'Cold+Heat': 'Blast', 'Electricity+Heat': 'Radiation', 'Heat+Toxin': 'Gas', 'Cold+Electricity': 'Magnetic', 'Cold+Toxin': 'Viral', 'Electricity+Toxin': 'Corrosive' };
const TAU_COMBO: Record<string, string> = { Impact: 'Bind', Puncture: 'Marrow', Slash: 'Rend' };
/* Secondary Encumber / Melee Scourge random status pool (standard physical & elemental statuses only). */
export const RANDOM_STATUS = ['Impact', 'Puncture', 'Slash', 'Heat', 'Cold', 'Electricity', 'Toxin', 'Blast', 'Corrosive', 'Magnetic', 'Viral', 'Gas', 'Radiation'];
export const DOT: Record<string, { k: number; delay: number; cap: number; armor: boolean }> = {
  Slash: { k: 0.35, delay: 1, cap: Infinity, armor: false },
  Heat: { k: 0.5, delay: 1, cap: Infinity, armor: true },
  Toxin: { k: 0.5, delay: 1, cap: Infinity, armor: true },
  Electricity: { k: 0.5, delay: 0, cap: Infinity, armor: true },
  Gas: { k: 0.5, delay: 0, cap: 10, armor: true },
};
export const DUR: Record<string, number> = { Impact: 6, Puncture: 6, Slash: 6, Heat: 6, Cold: 6, Electricity: 6, Toxin: 6, Blast: 1.5, Radiation: 12, Gas: 6, Magnetic: 6, Viral: 6, Corrosive: 8, Void: 6, Tau: 8, Bind: 6, Marrow: 6, Rend: 6 };
export const BLAST_K = 0.3;
export const BLAST_DELAY = 1.5;
export const DOT_TICKS = 6;

/* Secondary Enervate: average critical chance per hit.
 * A hit with s stacks has c = x + bonus*s. Its crit tier is floor(c) + Bernoulli(frac(c)); a "big" crit is tier >= 2.
 * The stacks reset after N big crits, so hits form renewal cycles and the average is
 * (expected sum of c per cycle) / (expected hits per cycle). */
const enervateTables: Record<string, Array<[number, number]>> = {};
function enervateExact(x: number, N: number, bonus: number): [number, number] {
  function pBig(c: number) { return c < 1 ? 0 : c < 2 ? c - 1 : 1; }
  let V: number[] = []; for (let i = 0; i < N; i++) V.push(0); V[0] = 1;
  let L = 0, Csum = 0, Psum = 0;
  for (let st = 0; st < 400; st++) {
    const c = x + bonus * st, q = pBig(c);
    const nxt: number[] = [];
    let mass = 0;
    for (let j = 0; j < N; j++) nxt.push(0);
    for (let b = 0; b < N; b++) {
      const v = V[b]; if (!v) continue;
      mass += v; L += v; Csum += v * c; Psum += v * Math.min(1, c);
      if (b + 1 < N) nxt[b + 1] += v * q;
      nxt[b] += v * (1 - q);
    }
    V = nxt;
    if (mass < 1e-13 && st > 5) break;
  }
  return [Csum / L, Psum / L];
}
function critStackStats(x: number, N: number, bonus: number): [number, number] {
  if (!(x > 0)) x = 0;
  if (x >= 2) return [x + bonus * (N - 1) / 2, 1];
  const key = N + '|' + bonus;
  let T = enervateTables[key];
  const STEP = 0.005;
  if (!T) { T = enervateTables[key] = []; for (let k = 0; k <= 400; k++) T.push(enervateExact(k * STEP, N, bonus)); }
  const p = x / STEP, i = Math.floor(p), f = p - i, a = T[i], b2 = T[Math.min(400, i + 1)];
  return [a[0] + (b2[0] - a[0]) * f, a[1] + (b2[1] - a[1]) * f];
}
export function critStackAvg(x: number, N: number, bonus: number) { return critStackStats(x, N, bonus)[0]; }
/* probability that one hit is a critical hit (tier 1 or more): 100% once the crit chance reaches 100% */
export function hitCritProb(x: number, arcCrit?: { reset: number; bonus: number } | null) {
  return arcCrit ? critStackStats(x, arcCrit.reset, arcCrit.bonus)[1] : Math.min(1, Math.max(0, x));
}
export function ccEff(cfg: { arcCrit?: { reset: number; bonus: number } | null }, x: number) {
  return cfg.arcCrit ? critStackAvg(x, cfg.arcCrit.reset, cfg.arcCrit.bonus) : x;
}

/* Status Duration (Perpetual Agony, Augur Seeker) lengthens these stacks and adds ticks to these DoTs.
 * The wiki Status Duration table also lists Electricity (DoT ticks), Radiation and Blast (fuse/delay). */
const DUR_SCALED: Record<string, number> = { Puncture: 1, Cold: 1, Magnetic: 1, Corrosive: 1, Viral: 1, Heat: 1, Slash: 1, Toxin: 1, Gas: 1, Electricity: 1, Radiation: 1, Blast: 1 };
export function durOf(cfg: { durMult?: number }, k: string) { return DUR[k] * (DUR_SCALED[k] ? (cfg.durMult || 1) : 1); }
/* Total damaging ticks: wiki Damage over Time formula floor(Tick Rate x (Duration - Delay)) + 1.
 * With a 1 s tick rate and 6 s base duration this is floor(6 x duration multiplier) ticks
 * (Slash/Heat/Toxin ticks at 1..N s; Electricity/Gas ticks at 0..N-1 s). */
export function ticksOf(cfg: { durMult?: number }, k: string) { return Math.max(0, Math.floor(DOT_TICKS * (DUR_SCALED[k] ? (cfg.durMult || 1) : 1) + 1e-9)); }

export function num(v: unknown) { const n = parseFloat(v as string); return isFinite(n) ? n : 0; }
export function clamp(x: number, a: number, b: number) { return x < a ? a : x > b ? b : x; }

/* ---------- stack effect curves ---------- */
function coldBonus(n: number) { return n <= 0 ? 0 : n >= 10 ? 1.0 : 0.1 + 0.05 * (n - 1); }
function punctureCC(n: number, max = 5) { return 0.05 * Math.min(n, max); }
function viralMult(n: number) { return n <= 0 ? 1 : 1 + Math.min(1.0 + 0.25 * (Math.min(n, 10) - 1), 3.25); }
function corrStrip(n: number) { return n <= 0 ? 0 : Math.min(0.26 + 0.06 * (Math.min(n, 10) - 1), 0.8); }
/* Enemy armor (wiki, Armor): damage reduction = 90% x sqrt(armor / 2700) up to 2700 armor (90%).
 * Above 2700 the wiki uses armor / (armor + 300), but enemy scaling caps initial armor at 2700. */
function armorFactor(a: number) { return 1 - 0.9 * Math.sqrt(Math.min(Math.max(a, 0), 2700) / 2700); }

/* E[fn(min(N, cap))] for N ~ Poisson(mu), fn defined on 0..cap */
export function expMin(mu: number, cap: number, fn: (n: number) => number) {
  if (!(mu > 1e-12)) return fn(0);
  let pm = Math.exp(-mu), cum = 0, s = 0;
  for (let k = 0; k < cap; k++) { s += pm * fn(k); cum += pm; pm *= mu / (k + 1); }
  return s + (1 - cum) * fn(cap);
}
export function poissonAtLeast(mu: number, n: number) {
  if (!(mu > 0)) return n <= 0 ? 1 : 0;
  if (n <= 0) return 1;
  let pm = Math.exp(-mu), cum = 0;
  for (let k = 0; k < n; k++) { cum += pm; pm *= mu / (k + 1); }
  return Math.max(0, 1 - cum);
}
export function armorExpect(A: number, muCorr: number, pHeat: number) {
  if (A <= 0) return 1;
  return expMin(muCorr, 10, (n) => {
    const a = A * (1 - corrStrip(n));
    return (1 - pHeat) * armorFactor(a) + pHeat * armorFactor(a * 0.5);
  });
}

/* Secondary Encumber: exact chance per shot that at least one status proc triggers the extra status.
 * Each pellet has floor(p) guaranteed status procs plus one with probability frac(p); each proc triggers
 * with probability c, and at most one Encumber proc can happen per shot. Multishot pellets are
 * floor(P) guaranteed plus one with probability frac(P). */
export function encumberPerShot(statusChance: number, pellets: number, chance: number) {
  if (!(statusChance > 0) || !(pellets > 0) || !(chance > 0)) return 0;
  const c = clamp(chance, 0, 1);
  const m = Math.floor(statusChance), f = statusChance - m;
  // No trigger for one pellet: E[(1-c)^K], K = m + Bernoulli(f).
  const noPellet = Math.pow(1 - c, m) * (1 - c * f);
  const n = Math.floor(pellets), q = pellets - n;
  const noShot = Math.pow(noPellet, n) * (1 - q * (1 - noPellet));
  return 1 - noShot;
}

/* Expected f(min(cap, X1 + batch*X2)) with independent X1 ~ Poisson(mu1), X2 ~ Poisson(mu2).
 * Used by Secondary Cryogenic: regular Cold procs add 1 stack, Puncture procs add 3 stacks at once,
 * with the normal 10-stack cap and per-stack expiry window. */
export function batchStackExpectation(mu1: number, mu2: number, batch: number, cap: number, fn: (n: number) => number) {
  const mu1a = Math.max(0, mu1), mu2a = Math.max(0, mu2);
  if (!(mu1a > 1e-12) && !(mu2a > 1e-12)) return fn(0);
  const pmf1 = (k: number) => {
    let p = Math.exp(-mu1a);
    for (let i = 1; i <= k; i++) p *= mu1a / i;
    return p;
  };
  const pmf2 = (k: number) => {
    let p = Math.exp(-mu2a);
    for (let i = 1; i <= k; i++) p *= mu2a / i;
    return p;
  };
  let sum = 0, less = 0;
  for (let n = 0; n < cap; n++) {
    let prob = 0;
    const p2 = batch > 0 ? pmf2(0) : 0;
    let pk2 = p2; // P(X2 = k)
    const maxK = batch > 0 ? Math.floor(n / batch) : 0;
    for (let k = 0; k <= maxK; k++) {
      prob += pk2 * pmf1(n - batch * k);
      if (k < maxK) pk2 *= mu2a / (k + 1);
    }
    if (!(batch > 0)) prob = pmf1(n) * Math.exp(-mu2a);
    sum += prob * fn(n);
    less += prob;
  }
  return sum + Math.max(0, 1 - less) * fn(cap);
}

/* Expected capped stacks for a shared-timer stacking effect driven by a Poisson proc rate.
 * Each proc adds one stack (cap N) and refreshes one shared timer of `dur` seconds; if the timer
 * expires, all stacks are lost together. Exact stationary expectation of min(N, stacks). */
export function sharedStacks(rate: number, dur: number, cap: number) {
  if (!(rate > 0) || !(dur > 0) || !(cap > 0)) return 0;
  const p = 1 - Math.exp(-rate * dur), q = 1 - p;
  let sum = 0, pj = 1;
  for (let j = 1; j <= cap; j++) { pj *= p; sum += j * pj; }
  return q * sum + cap * Math.pow(p, cap + 1);
}

/* ---------- preparation ---------- */
export function prepare(entry: Record<string, unknown>, m: { baseShot: number; ms?: number | null; cc: number; cm: number; sc: number; rate: number; mag?: number | null; reload?: number | null }, slot: string) {
  let t: Record<string, number> = {}, sum = 0;
  TYPES.forEach((k) => { const v = num(entry[k]); if (v > 0) { t[k] = v; sum += v; } });
  if (!sum) { t = { Impact: 1 }; sum = 1; }
  const share: Record<string, number> = {};
  Object.keys(t).forEach((k) => { share[k] = t[k] / sum; });
  const ms0 = m.ms || 1;
  const name = String(entry.Name || ''), cls = String(entry.Class || '');
  const beam = beamProfile(entry);
  return { B0: m.baseShot / ms0, share, ms0, cc0: m.cc, cm0: m.cm, sc0: m.sc, rate0: m.rate,
    mag0: m.mag, reload0: m.reload, melee: slot === 'Melee', primary: slot === 'Primary', isBow: cls === 'Bow',
    battery: entry.AmmoType === 'None',
    beam, ammoBase: beam ? beam.ammoPerTick : 1,
    // Magazine capacity bonuses do not apply to Bows, Epitaph/Epitaph Prime or Incarnon forms (wiki: Magazine Capacity).
    noMagBonus: cls === 'Bow' || name === 'Epitaph' || name === 'Epitaph Prime' || /incarnon/i.test(String(entry.AttackName || '')) };
}

const PRIMARY = ['Heat', 'Cold', 'Electricity', 'Toxin'];

/* Elemental combination (WARFRAME wiki, Damage / Mods). */
export function elementOutcome(modEls: Array<{ el: string; amt: number; bonus: number }>, nativeEls: Array<{ el: string; amt: number; bonus: number }>) {
  const order: string[] = [], amt: Record<string, number> = {}, bon: Record<string, number> = {};
  modEls.concat(nativeEls).forEach((x) => {
    if (!(x.el in amt)) { order.push(x.el); amt[x.el] = 0; bon[x.el] = 0; }
    amt[x.el] += x.amt; bon[x.el] += x.bonus || 0;
  });
  const res: Array<{ type: string; parts: string[]; amt: number; bonus: number; direct?: boolean }> = [];
  for (let i = 0; i < order.length; i += 2) {
    const a = order[i], c = order[i + 1];
    if (c) res.push({ type: COMBO[[a, c].sort().join('+')] || a, parts: [a, c], amt: amt[a] + amt[c], bonus: bon[a] + bon[c] });
    else res.push({ type: a, parts: [a], amt: amt[a], bonus: bon[a] });
  }
  return res;
}

/* Tau + IPS combination: the first modded base physical type (in mod order) pairs with Tau. */
export function pickTauPhys(mods: any[], base: any): string | null {
  if (!base || !base.share) return null;
  for (const m of mods) {
    for (const k of PHYS) {
      const v = m[k.toLowerCase()];
      if (typeof v === 'number' && v !== 0 && (base.share[k] || 0) > 0) return k;
    }
  }
  return null;
}

/* Tau Status stacks (10% Status Chance Vulnerability per stack, max 10, 8 s each).
 * The analytic engine uses an expected stack curve from the natural Tau proc rate. */
export function tauMultAt(cfg: any, t: number) {
  const c = (cfg && cfg.tauActive && cfg.lamNat && cfg.lamNat.Tau) || 0;
  if (!(c > 0)) return 1;
  const dur = 8, cap = 10, grow = (x: number) => Math.min(cap, (Math.exp(Math.min(8, 0.1 * c * x)) - 1) / 0.1);
  let n: number;
  if (t <= dur) n = grow(t);
  else {
    const n8 = grow(dur), denom = 1 - 0.8 * c;
    const nss = denom > 1e-9 ? Math.min(cap, 8 * c / denom) : cap;
    n = nss - (nss - n8) * Math.exp(-(t - dur) / dur);
  }
  return 1 + 0.1 * Math.max(0, Math.min(cap, n));
}
export function pCritAt(cfg: any, ePun: number) {
  const wr = cfg.weakRate || 0;
  const pcBody = hitCritProb((cfg.cc || 0) + ePun, cfg.arcCrit);
  const pcWp = hitCritProb((cfg.ccWp ?? cfg.cc ?? 0) + ePun, cfg.arcCrit);
  return (1 - wr) * pcBody + wr * pcWp;
}
function forcedEventAt(cfg: any, type: string, pc: number) {
  let keep = 1;
  for (const ch of (cfg.forcedCrit && cfg.forcedCrit[type]) || []) keep *= 1 - clamp(pc * ch, 0, 1);
  return 1 - keep;
}
function procSrcRateOf(cfg: any) {
  return cfg.procSrcRate != null ? cfg.procSrcRate : (cfg.beam ? (cfg.r || 0) : (cfg.h || 0));
}
/* Expected status-proc rates at time t: natural procs (scaled by Tau vulnerability), non-forced extras and the
 * current combined probability of an at-least-one forced-on-crit / conversion proc. Critical chance uses the
 * expected Puncture stacks at t (not the old fixed maximum). */
export function ratesAt(cfg: any, t: number) {
  if (!cfg) return {};
  const hasExtras = cfg.hasExtraProcs != null ? cfg.hasExtraProcs : !(!cfg.baseExtra && !cfg.forcedCrit && !cfg.convPerHit);
  if (!hasExtras) {
    if (!cfg.tauActive) return cfg.lamT;
    const m = tauMultAt(cfg, t), old: Record<string, number> = {};
    TYPES.forEach((k) => { old[k] = (cfg.lamExtra?.[k] || 0) + (cfg.lamNat?.[k] || 0) * m; });
    return old;
  }
  const tau = cfg.tauActive ? tauMultAt(cfg, t) : 1;
  const base = cfg.baseExtra || {};
  const pMax = cfg.pMax || 5;
  const puncRate = (cfg.lamNat?.Puncture || 0) * tau + (base.Puncture || 0);
  const ePun = puncRate > 0 ? expMin(puncRate * Math.min(t, durOf(cfg, 'Puncture')), pMax, (n) => punctureCC(n, pMax)) : 0;
  const pc = pCritAt(cfg, ePun);
  const srcRate = procSrcRateOf(cfg);
  const conv = cfg.convPerHit || {};
  const out: Record<string, number> = {};
  TYPES.forEach((k) => {
    const a = forcedEventAt(cfg, k, pc), b = conv[k] || 0;
    out[k] = (cfg.lamNat?.[k] || 0) * tau + (base[k] || 0) + srcRate * (a + b - a * b);
  });
  return out;
}
/* Per-type expected "proc rate x critical multiplier" at time t. Regular/random/conversion-only procs use the
 * unconditional expected critical multiplier; forced-on-crit procs (Hunter Munitions) use the critical multiplier
 * conditional on the hit being critical, and overlap with conversion of the same type is counted as one proc. */
export function weightedCritRates(cfg: any, t: number, ePun: number, critE: number) {
  if (cfg.hasExtraProcs === false) {
    const L = ratesAt(cfg, t), out: Record<string, number> = {};
    TYPES.forEach((k) => { out[k] = (L[k] || 0) * critE; });
    return out;
  }
  const tau = cfg.tauActive ? tauMultAt(cfg, t) : 1;
  const base = cfg.baseExtra || {};
  const pc = pCritAt(cfg, ePun);
  const mCond = pc > 1e-12 ? 1 + (critE - 1) / pc : 1;
  const srcRate = procSrcRateOf(cfg);
  const conv = cfg.convPerHit || {};
  const out: Record<string, number> = {};
  TYPES.forEach((k) => {
    const other = (cfg.lamNat?.[k] || 0) * tau + (base[k] || 0);
    const a = forcedEventAt(cfg, k, pc), b = conv[k] || 0;
    const partCrit = a + pc * b - a * b;
    const partNon = (1 - pc) * b;
    out[k] = other * critE + srcRate * (partCrit * mCond + partNon);
  });
  return out;
}

/* ---------- configuration: base weapon + ordered mod list -> numbers ---------- */
export function configure(base: any, mods: any[], opts: any = {}) {
  const b: any = { dmg: 0, sc: 0, cc: 0, cd: 0, ms: 0, fr: 0, mag: 0, rl: 0, Impact: 0, Puncture: 0, Slash: 0, gs: 0, sdmg: 0, wpd: 0, wpcc: 0, dur: 0, fm: 0, puncMax: 0 };
  const els: any[] = [], direct: any[] = [], tauMods: any[] = [], locks: Record<string, boolean> = {};
  let conv: any = null, forced: any[] = [], vigN = 0, tauSum = 0;
  const kinN = mods.filter((m: any) => m.set === 'Kinbound').length;
  const sacN = mods.filter((m: any) => m.set === 'Sacrificial').length;
  const gladN = mods.filter((m: any) => m.set === 'Gladiator').length;
  mods.forEach((m) => {
    // Kinbound set: with both pieces equipped each mod's primary stat rises 25% and the Sentient bonus becomes x1.70.
    const kin2 = m.set === 'Kinbound' && kinN >= 2;
    // Sacrificial set: with both pieces equipped each mod's values rise 25% and its Sentient bonus becomes +41.25%.
    const sac2 = m.set === 'Sacrificial' && sacN >= 2;
    const scale = kin2 || sac2 ? 1.25 : 1;
    b.dmg += m.dmg ? m.dmg * scale : 0;
    b.sc += m.sc || 0; b.cc += m.cc ? m.cc * scale : 0; b.cd += m.cd || 0; b.ms += m.ms || 0;
    b.fr += (base.isBow && m.frBow) ? m.frBow : (m.fr ? m.fr * scale : 0);   // Vigilante Fervor: +45% fire rate, doubled on bows
    if (m.set === 'Vigilante') vigN++;
    b.mag += m.mag || 0; b.rl += m.rl || 0; b.Impact += m.impact || 0; b.Puncture += m.puncture || 0; b.Slash += m.slash || 0;
    b.puncMax += m.punctureStacks || 0;
    b.gs += m.dmgPerStatus || 0; b.sdmg += m.sdmg || m.statusDamage || 0;
    b.wpd += m.wpd || 0; b.wpcc += m.wpcc || 0; b.dur += m.dur || 0;
    const fd = m.faction === 'Sentient' && kin2 ? 0.70 : m.faction === 'Sentient' && sac2 ? 0.4125 : m.fdmg;
    if (fd && m.faction && opts.faction && m.faction === opts.faction) b.fm += fd;
    (m.locks || []).forEach((l: string) => { locks[l] = true; });
    if (m.procConvert) conv = m.procConvert;
    if (m.forceProc) forced.push(m.forceProc);
    if (m.elem) {
      const el = m.element || 'Heat';
      if (el === 'Tau') { tauMods.push({ el, amt: m.elem }); tauSum += m.elem; }
      else if (PRIMARY.indexOf(el) >= 0) els.push({ el, amt: m.elem });
      else direct.push({ el, amt: m.elem });
    }
  });
  // Gladiator set: +10% melee critical chance per equipped piece per combo tier above 1x; counted at 12x combo (+110% per piece) while conditional mods are on.
  if (opts.cond !== false && gladN > 0) b.cc += 0.10 * 11 * Math.min(6, gladN);
  // Magazine capacity bonuses are ignored on Bows, Epitaph/Epitaph Prime and Incarnon forms.
  if (base.noMagBonus) b.mag = 0;
  // Incarnon evolution reload speed (e.g. Rapid Reinforcement) stacks additively with reload mods.
  b.rl += opts.evoRl || 0;
  // Weapon passives that add to the same additive pools as mods (e.g. Vesper 77 aiming crit damage).
  if (opts.passive) { if (opts.passive.cd) b.cd += opts.passive.cd; }
  if (locks.fr) b.fr = 0;
  if (locks.ms) b.ms = 0;
  // Vigilante set: primary weapons get a 5%-30% chance (1-6 pieces) to upgrade a critical hit by one tier.
  const vigP = base.primary ? 0.05 * Math.min(6, vigN) : 0;
  // Weapon arcane effects. Store passives/conditional stats and the data needed by fight.ts.
  let arc: any = null, arcCrit: any = null, arcFlat = 0, arcFlare: any = null, arcFlarePct = 0, arcAmmoEff = 0, arcChip: any = null, arcRandom: any = null;
  let arcAddCrit = 0, arcAddCd = 0, arcWeakCrit = 0, arcEncumber: any = null, arcCryo: any = null, arcShiver: any = null, arcFortifier: any = null;
  let arcSurgeMult = 1, arcHeadshotBonus = 0, arcVoltage: any = null, flatBase = 0;
  let arcProcSet: any = null, arcCrux: any = null, arcDoughtyRank = 0, arcFrozenMult = 0, arcDuplicateChance = 0, arcNextShot: any = null, arcPlated: any = null, arcArmorBonus = 0;
  const ak = opts.arcane && opts.arcane.kind;
  const arcName = opts.arcane && opts.arcane.name;
  if (ak === 'critStacks') arcCrit = { name: arcName, bonus: opts.arcane.bonus || 0.1, reset: Math.max(1, opts.arcane.reset || 1) };
  else if (ak === 'flatOnProc') arcFlat = opts.arcane.flat || 0;
  else if (ak === 'flareStacks') arcFlare = { name: arcName, per: opts.arcane.per || 0, max: opts.arcane.max || 0, dur: opts.arcane.dur || 10 };
  else if (ak === 'conditionalCrit') arcAddCrit += opts.arcane.bonus || 0;
  else if (ak === 'weakCrit') arcWeakCrit += opts.arcane.bonus || 0;
  else if (ak === 'buffCrit') arcAddCrit += opts.arcane.bonus || 0;
  else if (ak === 'outburst') { arcAddCrit += opts.arcane.bonus || 0; arcAddCd += opts.arcane.bonusCd ?? opts.arcane.bonus ?? 0; }
  else if (ak === 'surge') arcSurgeMult = opts.arcane.mult || 8;
  else if (ak === 'punctureCold') arcCryo = { stacks: opts.arcane.stacks || 3, radius: opts.arcane.radius || 15 };
  else if (ak === 'encumber') arcEncumber = { chance: opts.arcane.chance || 0.24, perShot: 0 };
  else if (ak === 'overguardDamage') arcFortifier = { mult: opts.arcane.mult || 8 };
  else if (ak === 'shiver') arcShiver = { per: opts.arcane.per || 0.45, mult: !!opts.arcane.mult };
  else if (ak === 'baseDamage') flatBase = opts.arcane.flatBase || 0;
  else if (ak === 'conjVoltage') arcVoltage = { name: arcName, perRl: opts.arcane.rlPer || 0, perMs: opts.arcane.msPer || 0, dur: opts.arcane.dur || 12, cap: opts.arcane.max || 40, stacks: 0 };
  else if (ak === 'ammoEfficiency') arcAmmoEff = Math.min(0.75, opts.arcane.ammoEff || 0);
  else if (ak === 'chipflip') arcChip = { name: arcName, pellets: opts.arcane.pellets || 3, critChance: opts.arcane.critChance || 1.5, critDamage: opts.arcane.critDamage || 1.5, dur: opts.arcane.dur || 5 };
  else if (ak === 'randomStatus') arcRandom = { chance: opts.arcane.chance || 0.15, statuses: opts.arcane.statuses || 7 };
  else if (ak === 'killStacks') {
    arcHeadshotBonus = opts.arcane.headshotBonus || 0;
    b.rl += opts.arcane.rl || 0;
    if (!opts.arcane.meleeOnly) arc = { name: arcName, per: opts.arcane.per || 0, max: opts.arcane.max || 1, dur: opts.arcane.dur || 4, weakOnly: !!opts.arcane.weakOnly };
  }
  else if (ak === 'procStacks') arcProcSet = { name: arcName, trigger: opts.arcane.trigger || 'Cold', perCd: opts.arcane.perCd || 0, perMs: opts.arcane.perMs || 0, dur: opts.arcane.dur || 12, cap: opts.arcane.cap || 40, stacks: 0 };
  else if (ak === 'crux') arcCrux = { name: arcName, perSc: opts.arcane.perSc || 0, perAmmo: opts.arcane.perAmmo || 0, dur: opts.arcane.dur || 10, cap: opts.arcane.cap || 10, stacks: 0, ammoEff: 0 };
  else if (ak === 'warframeArmorDamage') {
    arcArmorBonus = Math.min(opts.arcane.cap || 0, Math.max(0, (opts.arcane.armor || 0) - 1000) * (opts.arcane.perArmor || 0));
    b.dmg += arcArmorBonus;
  }
  else if (ak === 'platedRound') {
    const magSize = base.mag0 ? Math.max(1, Math.round(base.mag0 * (1 + b.mag))) : 0;
    const rate0 = Math.max(0, base.rate0 * (1 + b.fr));
    if (magSize > 0 && rate0 > 0 && !base.melee && !base.isBow && !base.battery) {
      const full = 15 * Math.sqrt(5 * magSize) / 100;
      const fireTime = magSize / rate0;
      const overlap = Math.min(opts.arcane.dur || 10, fireTime) / fireTime;
      arcPlated = { name: arcName, magSize, full, overlap, avg: full * overlap, dur: opts.arcane.dur || 10 };
      // Plated Round is additive with base damage mods; it is applied dynamically by both engines.
    } else arcPlated = { name: arcName, magSize, full: 0, overlap: 0, avg: 0, dur: opts.arcane.dur || 10 };
  }
  else if (ak === 'conditionalMultishotEnergy') {
    const bonus = opts.arcane.active ? (opts.arcane.cap || 0) * Math.min(1, (opts.arcane.energy || 0) / Math.max(1, opts.arcane.maxEnergy || 1000)) : 0;
    if (!locks.ms) b.ms += bonus;
  }
  else if (ak === 'conditionalMultishotReload') {
    if (opts.arcane.active) {
      if (!locks.ms) b.ms += opts.arcane.multishot || 0;
      b.rl += opts.arcane.reloadSpeed || 0;
    }
  }
  else if (ak === 'conditionalReload') { if (opts.arcane.active) b.rl += opts.arcane.reloadSpeed || 0; }
  else if (ak === 'shieldDamage') {
    const bonus = (opts.arcane.perShields || 0) * Math.floor((opts.arcane.shields || 0) / 200) + (opts.arcane.perOvershields || 0) * Math.floor((opts.arcane.overshields || 0) / 200);
    b.dmg += bonus;
  }
  else if (ak === 'conditionalElement') {
    const st = opts.arcane.stacks || 0;
    if (st > 0 && (opts.arcane.perStack || 0) > 0) direct.push({ el: opts.arcane.element || 'Corrosive', amt: (opts.arcane.perStack || 0) * st });
  }
  else if (ak === 'doughty') arcDoughtyRank = opts.arcane.bonus || 1;
  else if (ak === 'frozenDamageMult') arcFrozenMult = opts.arcane.mult || 2.5;
  else if (ak === 'duplicateCrit') arcDuplicateChance = opts.arcane.chance ?? 1;
  else if (ak === 'nextShotWeak') arcNextShot = { bonus: opts.arcane.bonus || 3 };
  const B0 = base.B0 + flatBase;
  // Galvanized mods: kill-stack buffs tracked in real-time by fight.ts, starting at 0 stacks
  let gsStacks = 0, gsPer = 0, gsDur = 20;
  let gcStacks = 0, gcPer = 0, gcDur = 20;
  let gdStacks = 0, gdPer = 0, gdDur = 20;
  mods.forEach((m) => {
    if (m.name === 'Galvanized Shot') { gsStacks = 3; gsPer = 0.4; gsDur = 20; }
    if (m.name === 'Galvanized Crosshairs') { gcStacks = 5; gcPer = 0.4; gcDur = 20; }
    if (m.name === 'Galvanized Diffusion') { gdStacks = 4; gdPer = 0.3; gdDur = 20; }
  });
  const A: Record<string, number> = {}, bonus: Record<string, number> = {};
  TYPES.forEach((k) => { A[k] = 0; bonus[k] = 0; });
  const useNative = els.length > 0;          // innate elements only join the combination when mods add elements
  const nativeEls: any[] = [];
  Object.keys(base.share).forEach((k) => {
    const native = B0 * base.share[k] * Math.max(0, 1 + b.dmg);
    if (useNative && PRIMARY.indexOf(k) >= 0) { nativeEls.push({ el: k, amt: native, bonus: 0 }); return; }
    const extra = PHYS.indexOf(k) >= 0 ? b[k] : 0;
    A[k] = B0 * base.share[k] * Math.max(0, 1 + b.dmg + extra);
  });
  nativeEls.sort((x, y) => PRIMARY.indexOf(x.el) - PRIMARY.indexOf(y.el));
  let elemResult: any[] = [];
  if (useNative) {
    elemResult = elementOutcome(els.map((x) => ({ el: x.el, amt: B0 * x.amt, bonus: x.amt })), nativeEls);
    elemResult.forEach((r) => { A[r.type] += r.amt; bonus[r.type] += r.bonus; });
  }
  direct.forEach((d) => {
    A[d.el] += B0 * d.amt; bonus[d.el] += d.amt;
    const same = elemResult.filter((r) => r.type === d.el)[0];
    if (same) { same.amt += B0 * d.amt; same.bonus += d.amt; same.direct = true; }
    else elemResult.push({ type: d.el, parts: [d.el], amt: B0 * d.amt, bonus: d.amt, direct: true });
  });
  // Tau damage mods: standalone Tau damage, or combined with the first modded base IPS type (Bind/Marrow/Rend).
  const tauAmt = B0 * tauSum;
  let tauCombo: string | null = null;
  if (tauAmt > 0) {
    const pair = (tauMods.length ? pickTauPhys(mods, base) : null);
    if (pair && PHYS.indexOf(pair) >= 0 && base.share[pair] > 0) {
      const physAmt = A[pair] || 0;
      if (physAmt > 0) {
        tauCombo = TAU_COMBO[pair];
        A[tauCombo] += physAmt + tauAmt;
        bonus[tauCombo] += b[pair] + tauSum;
        elemResult.push({ type: tauCombo, parts: [pair, 'Tau'], amt: physAmt + tauAmt, bonus: b[pair] + tauSum });
        A[pair] = 0;
      }
    }
    if (!tauCombo) {
      A.Tau += tauAmt; bonus.Tau += tauSum;
      elemResult.push({ type: 'Tau', parts: ['Tau'], amt: tauAmt, bonus: tauSum, direct: true });
    }
  }
  PHYS.forEach((k) => { bonus[k] += b[k]; });
  let sumA = 0; TYPES.forEach((k) => { sumA += A[k]; });
  const w: Record<string, number> = {}; TYPES.forEach((k) => { w[k] = sumA > 0 ? A[k] / sumA : 0; });

  const rate = Math.max(0, base.rate0 * (1 + b.fr));
  const ammoBase = base.ammoBase || 1;
  const computeCycle = (extraRl: number, ammoEff = arcAmmoEff) => {
    let m: number | null = null, rel: number | null = null, eff = rate;
    if (!base.melee && opts.reload !== false && base.mag0 && rate > 0) {
      const ammoCost = ammoBase * Math.max(0.25, 1 - ammoEff);
      const effectiveMag = base.mag0 * (1 + b.mag) / ammoCost;
      m = Math.max(1, Math.round(effectiveMag));
      rel = (base.reload0 || 0) / Math.max(0.05, 1 + b.rl + extraRl);
      // Both engines fire whole rounds: use the rounded magazine size for sustained DPS too.
      eff = m / (m / rate + rel);
    }
    return { mag: m, reload: rel, r: eff };
  };
  let P = base.melee ? 1 : base.ms0 * (1 + b.ms);
  let cyc = computeCycle(0);
  const allowMs = !locks.ms;
  // Primary Crux: expected stacks from weak-point hits, feeding status chance and ammo efficiency/sustained rate.
  if (arcCrux) {
    let stacks = 0, eff = 0;
    for (let it = 0; it < 40; it++) {
      const lamWp = cyc.r * P * (opts.weakRate || 0);
      const stk = sharedStacks(lamWp, arcCrux.dur, arcCrux.cap);
      const nextEff = Math.min(0.75, stk * arcCrux.perAmmo);
      const nextCyc = computeCycle(0, nextEff);
      const diff = Math.abs(stk - stacks) + Math.abs(nextCyc.r - cyc.r);
      stacks = stk; eff = nextEff; arcAmmoEff = nextEff; cyc = nextCyc;
      if (diff < 1e-10) break;
    }
    arcCrux.stacks = stacks; arcCrux.ammoEff = eff;
    b.sc += stacks * arcCrux.perSc;
  }
  const sc = base.sc0 * (1 + b.sc), p = Math.max(0, sc);
  let doughtyBonus = 0;
  if (arcDoughtyRank) {
    const share = sumA > 0 ? (A.Puncture || 0) / sumA : 0;
    doughtyBonus = Math.min(50, Math.round(share * (p * 100) * 0.1 * arcDoughtyRank * 10) / 10);
  }
  if (arcVoltage) {
    // Conjunction Voltage: expected stacks from Electricity procs; multishot/reload depend on the stacks, so solve self-consistently.
    for (let it = 0; it < 30; it++) {
      const cycle = computeCycle(arcVoltage.stacks * arcVoltage.perRl);
      const lamElec = cycle.r * P * p * w.Electricity;
      const stk = sharedStacks(lamElec, arcVoltage.dur, arcVoltage.cap);
      const nextP = base.melee ? 1 : base.ms0 * (1 + b.ms + (allowMs ? stk * arcVoltage.perMs : 0));
      const nextCycle = computeCycle(stk * arcVoltage.perRl);
      const diff = Math.abs(nextP - P) + Math.abs(nextCycle.r - cycle.r);
      arcVoltage.stacks = stk; P = nextP; cyc = nextCycle;
      if (diff < 1e-10) break;
    }
  }
  // Primary Frostbite / Blight: proc-stack buffs with shared 12 s timer and multishot feedback.
  if (arcProcSet) {
    let stacks = 0;
    for (let it = 0; it < 50; it++) {
      const lamTrig = cyc.r * P * p * (w[arcProcSet.trigger] || 0);
      const stk = sharedStacks(lamTrig, arcProcSet.dur, arcProcSet.cap);
      const nextP = base.melee ? 1 : base.ms0 * (1 + b.ms + (allowMs ? stk * arcProcSet.perMs : 0));
      const nextCyc = computeCycle(0);
      const diff = Math.abs(nextP - P) + Math.abs(stk - stacks) + Math.abs(nextCyc.r - cyc.r);
      stacks = stk; P = nextP; cyc = nextCyc;
      if (diff < 1e-10) break;
    }
    arcProcSet.stacks = stacks;
    arcAddCd += stacks * arcProcSet.perCd;
  }
  let r = cyc.r, mag: number | null = cyc.mag, reload: number | null = cyc.reload;
  let arcNextFactor = 1;
  if (arcNextShot) {
    const wr = opts.weakRate || 0;
    const pWeakShot = wr > 0 ? 1 - Math.pow(1 - wr, P) : 0;
    arcNextShot.pWeakShot = pWeakShot;
    arcNextShot.factor = 1 + arcNextShot.bonus * pWeakShot;
    arcNextFactor = arcNextShot.factor;
  }
  let cc = base.cc0 * (1 + b.cc + arcAddCrit), cm = base.cm0 * (1 + b.cd + arcAddCd) + doughtyBonus;
  let ccWp = base.cc0 * (1 + b.cc + b.wpcc + arcAddCrit + arcWeakCrit);
  // Shotgun Chipflip: probability per shot of >=3 weak-point or >=3 non-weak-point pellets, 5 s buffs.
  // Buffs are tracked with real timers in fightSim; the analytic engine uses the exact stationary shot uptime.
  if (arcChip) {
    const nBase = Math.floor(P), nFrac = P - nBase;
    const binom = (n: number, k: number) => { let v = 1; for (let i = 1; i <= k; i++) v = v * (n - k + i) / i; return v; };
    const ge3 = (n: number, p0: number) => { let s = 0; for (let x = 3; x <= n; x++) s += binom(n, x) * Math.pow(p0, x) * Math.pow(1 - p0, n - x); return s; };
    const trig = (p0: number) => (1 - nFrac) * ge3(nBase, p0) + nFrac * ge3(nBase + 1, p0);
    const weakR = opts.weakRate || 0, pH = trig(weakR), pT = trig(1 - weakR);
    // Number of later shots inside a 5 s buff window after the triggering shot.
    const shots = rate > 0 ? Math.max(0, Math.ceil(arcChip.dur * rate - 1e-9) - 1) : 0;
    const up = (p0: number) => p0 > 0 && shots > 0 ? 1 - Math.pow(1 - Math.min(1, p0), shots) : 0;
    const upH = up(pH), upT = up(pT);
    const baseCc = cc, baseCcWp = ccWp, baseCm = cm;
    const ccPer = base.cc0 * arcChip.critChance, cmPer = base.cm0 * arcChip.critDamage;
    cc += ccPer * upH;
    ccWp += ccPer * upH;
    cm += cmPer * upT;
    arcChip = Object.assign({}, arcChip, { pHead: pH, pTail: pT, upHead: upH, upTail: upT, shots, baseCc, baseCcWp, baseCm, ccPer, cmPer });
  }
  let arcDuplicateFactor = 1;
  if (arcDuplicateChance) {
    const pTier1 = (c: number) => c <= 0 ? 0 : c <= 1 ? c : c < 2 ? 2 - c : 0;
    const wr = opts.weakRate || 0;
    arcDuplicateFactor = 1 + arcDuplicateChance * ((1 - wr) * pTier1(cc) + wr * pTier1(ccWp));
  }
  const arcOutputMult = arcDuplicateFactor * arcNextFactor;
  const dotMult = base.beam ? P : 1; // continuous beams merge multishot into one tick; damaging procs scale twice
  const pMax = 5 + Math.max(0, Math.floor(b.puncMax || 0)), h = r * P, lamT: Record<string, number> = {};
  let lam = h * p;
  TYPES.forEach((k) => { lamT[k] = lam * w[k]; });
  const lamNat: Record<string, number> = {}; TYPES.forEach((k) => { lamNat[k] = lamT[k]; });
  let convChance = 0;
  if (conv && lamT[conv.from] > 0) convChance = conv.slowBelow !== undefined && rate < conv.slowBelow ? conv.slowChance : conv.chance;
  // weak points: multiplier is the enemy's weak point multiplier plus 1.5 per +100% Weak Point Damage;
  // headshot multiplier bonuses (Secondary Deadhead) multiply that total; weak point crit chance is additive with crit mods
  const weakMult = opts.weakMult || 3, wpMult = (weakMult + 1.5 * b.wpd) * (1 + arcHeadshotBonus);
  // Extra status procs: conversion (Hemorrhage / Internal Bleeding / Magnetic Welt) and forced procs on critical hits
  // (Hunter Munitions). Forced-on-crit and conversion procs of the same type are independent draws that combine into at
  // most one forced proc; their critical-multiplier weighting is tracked separately (critical hits use the conditional
  // critical multiplier, conversion on non-critical hits uses 1).
  const hasPuncture = !!(base.share && base.share.Puncture > 0);
  const punBonus = hasPuncture ? punctureCC(pMax, pMax) : 0;
  const weakR = opts.weakRate || 0, pCrit = (1 - weakR) * hitCritProb(cc + punBonus, arcCrit) + weakR * hitCritProb(ccWp + punBonus, arcCrit);
  const forcedCrit: Record<string, number[]> = {};
  forced.forEach((fp) => {
    if (fp.on === 'crit') {
      const k = fp.type;
      (forcedCrit[k] = forcedCrit[k] || []).push(clamp(fp.chance, 0, 1));
    }
  });
  const convPerHit: Record<string, number> = {};
  const convUnit = base.beam ? r : h;
  if (conv && convChance > 0 && h > 0) {
    const muConv = lamT[conv.from] / convUnit, nFloor = Math.floor(muConv), nFrac = muConv - nFloor;
    convPerHit[conv.to] = 1 - Math.pow(1 - convChance, nFloor) * (1 - nFrac * convChance);
  }
  const procSrcRate = base.beam ? r : h; // continuous: forced procs once per merged tick, not per beam
  const forcedEventProb = (type: string, pc: number) => {
    let keep = 1;
    for (const ch of forcedCrit[type] || []) keep *= 1 - clamp(pc * ch, 0, 1);
    return 1 - keep;
  };
  const fcTypes = new Set([...Object.keys(forcedCrit), ...Object.keys(convPerHit)]);
  fcTypes.forEach((t) => {
    const a = forcedEventProb(t, pCrit), b = convPerHit[t] || 0;
    const extra = procSrcRate * (a + b - a * b);
    lamT[t] += extra; lam += extra;
  });
  // Other extra sources: random statuses (Melee Scourge), Secondary Encumber and Secondary Cryogenic's Cold batch.
  const baseExtra: Record<string, number> = {};
  TYPES.forEach((k) => { baseExtra[k] = 0; });
  // Melee Scourge: 15% chance per melee hit to apply 7 random status effects (uniform over the 13 standard statuses).
  if (arcRandom && base.melee) {
    const per = h * arcRandom.chance * arcRandom.statuses / RANDOM_STATUS.length;
    RANDOM_STATUS.forEach((t) => { lamT[t] += per; baseExtra[t] += per; lam += per; });
  }
  // Secondary Encumber: exact per-shot trigger chance from status procs per pellet and fractional multishot,
  // at most one extra random status per shot.
  if (arcEncumber) {
    const perShot = base.beam ? encumberPerShot(p * P, 1, arcEncumber.chance) : encumberPerShot(p, P, arcEncumber.chance);
    if (perShot > 0 && r > 0) {
      const extra = r * perShot, per = extra / RANDOM_STATUS.length;
      RANDOM_STATUS.forEach((t) => { lamT[t] += per; baseExtra[t] += per; });
      lam += extra;
      arcEncumber.perShot = perShot;
    }
  }
  // Secondary Cryogenic: each Puncture proc applies a batch of 3 Cold stacks. lamT.Cold keeps the equivalent
  // extra-proc rate for display/other effects; the analytic Cold stack state uses the batch model instead.
  if (arcCryo && lamT.Puncture > 0) {
    const extra = arcCryo.stacks * lamT.Puncture;
    arcCryo.extraCold = extra;
    arcCryo.baseCold = lamT.Cold;
    arcCryo.punctureRate = lamT.Puncture;
    lamT.Cold += extra; baseExtra.Cold += extra; lam += extra;
  }
  const hasExtraProcs = Object.keys(forcedCrit).length > 0 || Object.keys(convPerHit).length > 0
    || TYPES.some((k) => (baseExtra[k] || 0) > 1e-12);
  const lamExtra: Record<string, number> = {}; TYPES.forEach((k) => { lamExtra[k] = lamT[k] - lamNat[k]; });
  const tauActive = !!(lamNat.Tau > 0);
  // Cascadia Flare: Heat procs add stacks on a shared 10 s timer, capped at 40, at most one stack per shot.
  if (arcFlare) {
    const wHeat = w.Heat || 0;
    let pHeatShot: number;
    if (base.beam) {
      const noForK = (K: number) => { const q = K * p, nf = Math.floor(q + 1e-9), fr = q - nf; return Math.pow(1 - wHeat, nf) * (1 - fr * wHeat); };
      const nB = Math.floor(P + 1e-9), nF = P - nB;
      pHeatShot = 1 - ((1 - nF) * noForK(nB) + nF * noForK(nB + 1));
    } else {
      const nFloor = Math.floor(p + 1e-9), nFrac = p - nFloor;
      const pNoHeatPellet = Math.pow(1 - wHeat, nFloor) * (1 - nFrac * wHeat);
      pHeatShot = 1 - Math.pow(pNoHeatPellet, P);
    }
    arcFlare.triggerRate = r * pHeatShot;
    const heatStacks = sharedStacks(arcFlare.triggerRate, arcFlare.dur, arcFlare.max);
    arcFlarePct = heatStacks * arcFlare.per;
    arcFlare.stacks = heatStacks;
  }
  const dynMods = mods.map((m: any) => m.name);
  const galvMsRules: Record<string, { max: number; per: number; dur: number }> = {
    'Galvanized Chamber': { max: 5, per: 0.3, dur: 20 },
    'Galvanized Hell': { max: 4, per: 0.3, dur: 20 },
    'Galvanized Diffusion': { max: 4, per: 0.3, dur: 20 },
  };
  const galvCcRules: Record<string, { max: number; per: number; dur: number }> = {
    'Galvanized Crosshairs': { max: 5, per: 0.4, dur: 12 },
    'Galvanized Scope': { max: 5, per: 0.4, dur: 12 },
  };
  const galvCdRules: Record<string, { max: number; per: number; dur: number }> = {
    'Galvanized Steel': { max: 4, per: 0.3, dur: 20 },
  };
  const galvScRules: Record<string, { max: number; per: number; dur: number }> = {
    'Galvanized Elementalist': { max: 4, per: 0.3, dur: 20 },
  };
  const galvGsRules: Record<string, { max: number; per: number; dur: number }> = {
    'Galvanized Shot': { max: 3, per: 0.4, dur: 14 },
    'Galvanized Aptitude': { max: 2, per: 0.4, dur: 20 },
    'Galvanized Savvy': { max: 2, per: 0.4, dur: 20 },
  };
  const findRule = (rules: Record<string, { max: number; per: number; dur: number }>) => {
    for (const n of dynMods) { if (rules[n]) return Object.assign({ name: n }, rules[n]); }
    return null;
  };
  const ruleSum = (rules: Record<string, { max: number; per: number; dur: number }>) => {
    let full = 0; for (const n of dynMods) { if (rules[n]) full += rules[n].max * rules[n].per; } return full;
  };
  const galvMsRule = findRule(galvMsRules), galvCcRule = findRule(galvCcRules);
  const galvCdRule = findRule(galvCdRules), galvScRule = findRule(galvScRules), galvGsRule = findRule(galvGsRules);
  const galvMsFull = ruleSum(galvMsRules), galvCcFull = ruleSum(galvCcRules);
  const galvCdFull = ruleSum(galvCdRules), galvScFull = ruleSum(galvScRules), galvGsFull = ruleSum(galvGsRules);
  const cm0 = base.cm0, cc0 = base.cc0;
  // Session/event engine adds the real Chipflip active state. Do NOT subtract its analytic uptime here:
  // b.cc/b.cd never contained Chipflip, so subtracting it would cancel the buff in the shot-by-shot engine.
  const cmStatic = cm0 * (1 + b.cd + arcAddCd) + doughtyBonus
    - cm0 * galvCdFull
    - (arcProcSet ? cm0 * arcProcSet.stacks * arcProcSet.perCd : 0);
  const ccStatic = cc0 * (1 + b.cc + arcAddCrit)
    - cc0 * galvCcFull;
  const ccWpStatic = cc0 * (1 + b.cc + b.wpcc + arcAddCrit + arcWeakCrit)
    - cc0 * galvCcFull;
  const scStaticPct = b.sc - galvScFull - (arcCrux ? arcCrux.stacks * arcCrux.perSc : 0);
  const gsStatic = b.gs - galvGsFull;
  const pBase = base.melee ? 1 : base.ms0 * (1 + (locks.ms ? 0 : b.ms - galvMsFull));
  const staticAmmoEff = ak === 'ammoEfficiency' ? (opts.arcane.ammoEff || 0) : 0;
  // Elemental/type damage bonuses that apply to each status proc's tick damage (wiki Damage/Heat, Toxin, Electricity, Gas, Slash, Blast).
  // Slash and combined-to-Blast sources ignore elemental damage bonuses; direct Gas mods (e.g. Leaded Gas) still apply to Gas.
  const rawElBonus: Record<string, number> = {};
  els.forEach((x: any) => { rawElBonus[x.el] = (rawElBonus[x.el] || 0) + x.amt; });
  direct.forEach((d: any) => { rawElBonus[d.el] = (rawElBonus[d.el] || 0) + d.amt; });
  const procBonus: Record<string, number> = {};
  TYPES.forEach((k) => { procBonus[k] = 0; });
  ['Heat', 'Toxin', 'Electricity', 'Gas', 'Blast'].forEach((k) => { procBonus[k] = rawElBonus[k] || 0; });
  const dynamic = {
    pBase, allowMs: !locks.ms, ms0: base.ms0 || 1, msBase: pBase,
    galvMs: galvMsRule, galvCc: galvCcRule, galvCd: galvCdRule, galvSc: galvScRule, galvGs: galvGsRule,
    ccStatic, ccWpStatic, cmStatic, scStaticPct, gsStatic, sc0: base.sc0, cc0, cm0,
    ccPerGalv: cc0 * (galvCcRule ? galvCcRule.per : 0), cmPerGalv: cm0 * (galvCdRule ? galvCdRule.per : 0),
    scPerGalv: galvScRule ? galvScRule.per : 0, gsPerGalv: galvGsRule ? galvGsRule.per : 0,
    msPerGalv: galvMsRule ? galvMsRule.per : 0,
    reloadDenomBase: 1 + b.rl, reloadBase: base.reload0 || 0,
    ammoBase, beam: base.beam || null,
    magCapacity: base.mag0 != null ? Math.max(1, Math.round(base.mag0 * (1 + b.mag))) : null,
    ammoEffStatic: staticAmmoEff,
    dmgBBase: b.dmg, modBaseBase: B0 * Math.max(0, 1 + b.dmg),
    noMagBonus: !!base.noMagBonus, melee: !!base.melee, battery: !!base.battery,
    arcProcSet: arcProcSet ? { perCd: arcProcSet.perCd, perMs: arcProcSet.perMs, dur: arcProcSet.dur, cap: arcProcSet.cap, trigger: arcProcSet.trigger } : null,
    arcVoltage: arcVoltage ? { perRl: arcVoltage.perRl, perMs: arcVoltage.perMs, dur: arcVoltage.dur, cap: arcVoltage.cap } : null,
    arcCrux: arcCrux ? { perSc: arcCrux.perSc, perAmmo: arcCrux.perAmmo, dur: arcCrux.dur, cap: arcCrux.cap } : null,
    arcFlare: arcFlare ? { per: arcFlare.per, max: arcFlare.max, dur: arcFlare.dur } : null,
    arcChip: arcChip ? { pellets: arcChip.pellets, dur: arcChip.dur, ccPer: arcChip.ccPer, cmPer: arcChip.cmPer } : null,
    arcPlated: arcPlated ? { full: arcPlated.full, dur: arcPlated.dur } : null,
    arcNextShot: arcNextShot ? { bonus: arcNextShot.bonus } : null,
    arcDuplicateChance: arcDuplicateChance || 0,
    doughtyRank: arcDoughtyRank || 0, punctureShare: sumA > 0 ? (A.Puncture || 0) / sumA : 0,
    flareExpected: arcFlare ? (arcFlare.stacks || 0) * arcFlare.per : 0,
  };
  return { A, sumA, w, B0, modBase: B0 * Math.max(0, 1 + b.dmg), bonus, procBonus, rawElBonus, gs: b.gs, sdmg: b.sdmg, fm: 1 + b.fm, durMult: 1 + b.dur, arc, arcFlare, dmgB: b.dmg, forced: forced.map((fp) => ({ type: fp.type, chance: fp.chance, on: fp.on })), pCrit,
    weakRate: opts.weakRate || 0, wpMult, ccWp, conv: conv ? { from: conv.from, to: conv.to, chance: convChance } : null,
    cc, cm, sc, p, P, rate, r, mag, reload, h, lam, lamT, lamNat, lamExtra, pMax, tauActive, arcRandom, arcChip, arcFlat, arcFlarePct, arcCryo, arcEncumber, arcShiver, arcFortifier, arcSurgeMult, arcHeadshotBonus, arcVoltage, arcProcSet, arcCrux, arcNextShot, arcPlated, arcArmorBonus, arcDoughty: doughtyBonus, arcDuplicated: arcDuplicateFactor, arcOutputMult, arcFrozenMult,
    forcedCrit, convPerHit, baseExtra, procSrcRate, hasExtraProcs,
    vigP, dyn: dynamic, beam: base.beam || null, microwave: !!(base.beam && base.beam.microwave), dotMult, ammoBase,
    baseCritEff: 1 + (arcCrit ? critStackAvg(cc, arcCrit.reset, arcCrit.bonus) : cc) * (cm - 1) + vigP * hitCritProb(cc, arcCrit) * (cm - 1), arcCrit, ccAvg: arcCrit ? critStackAvg(cc, arcCrit.reset, arcCrit.bonus) : cc, ms: P, arcAmmoEff, mods, elemResult,
    gsStacks, gsPer, gsDur, gcStacks, gcPer, gcDur, gdStacks, gdPer, gdDur };
}

/* ---------- analytic engine ---------- */
function stateAt(cfg: any, env: any, t: number) {
  const A = env.armor, L = ratesAt(cfg, t), pMax = cfg.pMax || 5;
  const muPun = L.Puncture * Math.min(t, durOf(cfg, 'Puncture'));
  const muViral = L.Viral * Math.min(t, durOf(cfg, 'Viral')), muCorr = L.Corrosive * Math.min(t, durOf(cfg, 'Corrosive'));
  const pHeat = 1 - Math.exp(-L.Heat * Math.min(t, durOf(cfg, 'Heat')));
  const ePun = expMin(muPun, pMax, (n) => punctureCC(n, pMax));
  const coldWin = Math.min(t, durOf(cfg, 'Cold'));
  let eCold: number, coldStacks: number, frozenProb: number;
  if (cfg.arcCryo) {
    const coldBaseRate = Math.max(0, L.Cold - (cfg.arcCryo.extraCold || 0));
    const muCold = coldBaseRate * coldWin, muPuncture = L.Puncture * coldWin;
    eCold = batchStackExpectation(muCold, muPuncture, cfg.arcCryo.stacks, 10, coldBonus);
    coldStacks = batchStackExpectation(muCold, muPuncture, cfg.arcCryo.stacks, 10, (n) => n);
    frozenProb = batchStackExpectation(muCold, muPuncture, cfg.arcCryo.stacks, 10, (n) => n >= 10 ? 1 : 0);
  } else {
    const muCold = L.Cold * coldWin;
    eCold = expMin(muCold, 10, coldBonus);
    coldStacks = expMin(muCold, 10, (n) => n);
    frozenProb = poissonAtLeast(muCold, 10);
  }
  const wr = cfg.weakRate || 0, vig = cfg.vigP || 0;
  const ccBody = cfg.cc + ePun, ccWp = cfg.ccWp + ePun;
  const critBody = 1 + (ccEff(cfg, ccBody) + vig * hitCritProb(ccBody, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
  const critWp = 1 + (ccEff(cfg, ccWp) + vig * hitCritProb(ccWp, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
  const critE = (1 - wr) * critBody + wr * critWp;
  const critDirect = (1 - wr) * critBody + wr * (cfg.wpMult || 1) * critWp;
  const viralE = expMin(muViral, 10, viralMult);
  const armE = armorExpect(A, muCorr, pHeat);
  let U = 0;
  if (cfg.gs) TYPES.forEach((k) => { if (L[k] > 0) U += 1 - Math.exp(-L[k] * Math.min(t, durOf(cfg, k))); });
  if (cfg.microwave && t > 0) U += 1;
  return { critE, critDirect, viralE, armE, U, ePun, eCold, pHeat, coldStacks, frozenProb, eCorr: expMin(muCorr, 10, corrStrip), tauMult: cfg.tauActive ? tauMultAt(cfg, t) : 1 };
}
function dpsAt(cfg: any, env: any, t: number, out?: any) {
  const s = stateAt(cfg, env, t), L = ratesAt(cfg, t);
  const critRate = weightedCritRates(cfg, t, s.ePun, s.critE);
  const avgCrit = (k: string) => L[k] > 1e-12 ? (critRate[k] || 0) / L[k] : s.critE;
  const outMult = (cfg.arcOutputMult || 1) * (cfg.arcFrozenMult ? 1 + (cfg.arcFrozenMult - 1) * (s.frozenProb || 0) : 1);
  const shiverBonus = cfg.arcShiver ? cfg.arcShiver.per * s.coldStacks : 0;
  const multShiver = cfg.arcShiver && cfg.arcShiver.mult ? shiverBonus : 0;
  const additive = (cfg.arcShiver && !cfg.arcShiver.mult ? shiverBonus : 0) + (cfg.arcFlare ? (cfg.arcFlarePct || 0) : 0)
    + (cfg.arcPlated ? (cfg.arcPlated.avg || 0) : 0);
  const fAt = cfg.sumA > 0
    ? ((cfg.sumA + cfg.B0 * (cfg.gs * s.U + additive)) / cfg.sumA) * (1 + multShiver)
    : 1;
  const surgeMult = cfg.arcSurgeMult || 1;
  const arcDot = cfg.arcShiver && cfg.arcShiver.mult
    ? (1 + shiverBonus)
    : (additive > 0 ? Math.max(0, 1 + cfg.dmgB + additive) / Math.max(1e-9, 1 + cfg.dmgB) : 1);
  const procBonus = cfg.procBonus || cfg.bonus;
  const dotBase = cfg.modBase * (cfg.dotMult || 1);
  let direct = cfg.h * cfg.sumA * fAt * s.critDirect * cfg.fm * s.armE * s.viralE * surgeMult * outMult, dot = 0;
  const perType: any = out ? {} : null;
  Object.keys(DOT).forEach((k) => {
    const d = DOT[k];
    if (!(L[k] > 0)) return;
    const win = clamp(t - d.delay, 0, ticksOf(cfg, k));
    const stacks = d.cap === Infinity ? L[k] * win : expMin(L[k] * win, d.cap, (n) => n);
    const v = d.k * dotBase * (1 + (procBonus[k] || 0)) * avgCrit(k) * cfg.fm * cfg.fm * s.viralE * (d.armor ? s.armE : 1) * stacks * surgeMult * arcDot * outMult;
    dot += v;
    if (out) perType[k] = { dps: v, stacks: d.cap === Infinity ? L[k] * Math.min(t, durOf(cfg, k)) : expMin(L[k] * Math.min(t, durOf(cfg, k)), d.cap, (n) => n) };
  });
  if (L.Blast > 0 && t >= durOf(cfg, 'Blast')) {
    const bv = L.Blast * BLAST_K * dotBase * (1 + (procBonus.Blast || 0)) * avgCrit('Blast') * cfg.fm * cfg.fm * s.armE * s.viralE * surgeMult * arcDot * outMult;
    dot += bv; if (out) perType.Blast = { dps: bv, stacks: L.Blast * DUR.Blast };
  }
  if (cfg.sdmg) dot *= (1 + cfg.sdmg);
  if (out && perType) {
    Object.keys(perType).forEach((k) => { perType[k].dps *= (1 + (cfg.sdmg || 0)); });
  }
  if (out) { out.perType = perType; out.state = s; }
  const arcFlatDps = cfg.arcFlat ? cfg.arcFlat * cfg.lam * cfg.fm * (cfg.arcOutputMult || 1) : 0;
  return { direct: direct + arcFlatDps, dot };
}
export function evaluate(cfg: any, env: any = {}) {
  const T = env.T || 60, n = env.steps || 24, dt = T / n;
  let d = 0, o = 0;
  for (let i = 0; i < n; i++) { const v = dpsAt(cfg, env, (i + 0.5) * dt); d += v.direct; o += v.dot; }
  const res: any = { direct: d / n, dot: o / n, dps: (d + o) / n, procs: cfg.lam, critDirect: cfg.baseCritEff };
  if (env.detail) {
    const ss: any = {};
    const sv = dpsAt(cfg, env, 1e6, ss);
    res.steady = { direct: sv.direct, dot: sv.dot, dps: sv.direct + sv.dot, perType: ss.perType, state: ss.state };
  }
  return res;
}

/* expected DPS at the middle of each second, for charts */
export function profile(cfg: any, env: any, seconds: number) {
  const out: number[] = [];
  for (let i = 0; i < seconds; i++) { const v = dpsAt(cfg, env, i + 0.5); out.push(v.direct + v.dot); }
  return out;
}

/* every distinct way the elemental mods (and Tau + IPS pairings) can combine, de-duplicated by outcome */
export function orderings(mods: any[], base?: any) {
  function pairs(m: any) { return m.elem && PRIMARY.indexOf(m.element || 'Heat') >= 0; }
  const E = mods.filter(pairs), N = mods.filter((m) => !pairs(m)), k = E.length;
  const hasTau = mods.some((m) => m.elem && m.element === 'Tau');
  const P = mods.filter((m) => m.impact || m.puncture || m.slash);
  const needsTau = !!(base && hasTau && P.length);
  if (k < 2 && !needsTau) return [mods];
  const nat = base ? PRIMARY.filter((x) => base.share[x] > 0).map((x) => ({ el: x, amt: 1, bonus: 0 })) : [];
  const seen: Record<string, number> = {}, res: any[][] = [];
  function elementOrders(): any[][] {
    if (k < 2) return [mods];
    const out: any[][] = [];
    (function perm(arr: any[], rest: any[]): void {
      if (!rest.length) { out.push(N.concat(arr)); return; }
      for (let i = 0; i < rest.length; i++) perm(arr.concat(rest[i]), rest.slice(0, i).concat(rest.slice(i + 1)));
    })([], E);
    return out;
  }
  function push(ord: any[], sig: string) { if (!seen[sig]) { seen[sig] = 1; res.push(ord); } }
  elementOrders().forEach((ord) => {
    const Eorder = ord.filter(pairs);
    const elemSig = elementOutcome(Eorder.map((m) => ({ el: m.element || 'Heat', amt: 1, bonus: m.elem })), nat).map((r) => r.type + ':' + r.bonus.toFixed(4)).sort().join('|');
    if (!needsTau) { push(ord, elemSig); return; }
    // Try the original order and each possible first eligible physical type by moving a provider mod first among IPS mods.
    const variants: any[][] = [ord];
    P.forEach((pm) => {
      const idx = ord.indexOf(pm); if (idx < 0) return;
      const rest = ord.filter((x) => x !== pm);
      const at = Math.max(0, rest.findIndex((m) => m.impact || m.puncture || m.slash));
      variants.push(rest.slice(0, at).concat([pm], rest.slice(at)));
    });
    variants.forEach((v) => {
      const pairType = pickTauPhys(v, base) || 'none';
      push(v, elemSig + '|tau:' + pairType);
    });
  });
  return res;
}
export function scoreOf(ev: any, _goal?: string) { return [ev.dps]; }
export function better(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i++) {
    const tol = 1e-9 * Math.max(1, Math.abs(a[i]), Math.abs(b[i]));
    if (a[i] > b[i] + tol) return true;
    if (a[i] < b[i] - tol) return false;
  }
  return false;
}
/* best elemental pairing for a mod set */
export function evaluateBuild(base: any, mods: any[], _enemy: any, env: any, goal: string, opts: any) {
  let best: any = null;
  orderings(mods, base).forEach((ord) => {
    const cfg = configure(base, ord, opts), ev = evaluate(cfg, env), sc = scoreOf(ev, goal);
    if (!best || better(sc, best.score)) best = { cfg, ev, score: sc, mods: ord };
  });
  return best;
}

/* ---------- stochastic simulation (kept for tests; the Mod Autobuild uses fight.ts) ---------- */
export function rng(seed: number) {
  let a = seed >>> 0;
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function simulate(cfg: any, env: any, runs: number, seed: number) {
  const T = env.T, bins = Math.ceil(T), rand = rng(seed || 1), types = TYPES.filter((k) => cfg.w[k] > 0);
  const cum: number[] = []; let acc = 0;
  types.forEach((k) => { acc += cfg.w[k]; cum.push(acc); });
  const perSec: number[][] = [], totals: number[] = [], procCount: Record<string, number> = {}, stackSum: Record<string, number> = {};
  types.forEach((k) => { procCount[k] = 0; stackSum[k] = 0; });
  let sampleN = 0;
  for (let run = 0; run < runs; run++) {
    const sec = new Array(bins).fill(0), stacks: Record<string, number[]> = {}, dots: any[] = [], blasts: any[] = [];
    TYPES.forEach((k) => { stacks[k] = []; });
    let ts = 0, inMag = 0;
    const interval = cfg.rate > 0 ? 1 / cfg.rate : Infinity;
    const cnt = (k: string, t: number) => { const a = stacks[k]; while (a.length && a[0] <= t) a.shift(); return a.length; };
    const armorAt = (t: number) => {
      const a = env.armor * (1 - corrStrip(cnt('Corrosive', t))) * (cnt('Heat', t) > 0 ? 0.5 : 1);
      return armorFactor(a);
    };
    const addDmg = (t: number, d: number) => { if (t < T) sec[Math.floor(t)] += d; };
    const step = 0.1;
    for (let now = 0; now < T; now += step) {
      const end = now + step;
      for (let i = dots.length - 1; i >= 0; i--) {
        const dt = dots[i];
        while (dt.left > 0 && dt.t < end) {
          addDmg(dt.t, dt.dmg * viralMult(cnt('Viral', dt.t)) * (DOT[dt.type].armor ? armorAt(dt.t) : 1));
          dt.t += 1; dt.left--;
        }
        if (dt.left <= 0) dots.splice(i, 1);
      }
      for (let j = blasts.length - 1; j >= 0; j--) {
        if (blasts[j].t < end) { addDmg(blasts[j].t, blasts[j].dmg * armorAt(blasts[j].t) * viralMult(cnt('Viral', blasts[j].t))); blasts.splice(j, 1); }
      }
      while (ts < end && ts < T) {
        const np = Math.floor(cfg.P) + (rand() < cfg.P - Math.floor(cfg.P) ? 1 : 0);
        for (let q = 0; q < np; q++) {
          const pMax = cfg.pMax || 5, ccTot = cfg.cc + punctureCC(cnt('Puncture', ts), pMax), cmTot = cfg.cm + coldBonus(cnt('Cold', ts));
          const tier = Math.floor(ccTot) + (rand() < ccTot - Math.floor(ccTot) ? 1 : 0);
          const critMult = tier > 0 ? 1 + tier * (cmTot - 1) : 1;
          let sumAt = cfg.sumA;
          if (cfg.gs) { let U = 0; TYPES.forEach((k) => { if (cfg.w[k] > 0 && cnt(k, ts) > 0) U++; }); sumAt += cfg.B0 * cfg.gs * U; }
          addDmg(ts, sumAt * critMult * armorAt(ts) * viralMult(cnt('Viral', ts)));
          const pEff = cfg.tauActive ? cfg.p * (1 + 0.1 * cnt('Tau', ts)) : cfg.p;
          const nProc = Math.floor(pEff) + (rand() < pEff - Math.floor(pEff) ? 1 : 0);
          for (let pi = 0; pi < nProc && types.length; pi++) {
            const u = rand(); let ti = 0; while (ti < cum.length - 1 && u > cum[ti]) ti++;
            const ty = types[ti]; procCount[ty]++;
            const st = stacks[ty], capN = ty === 'Gas' ? 10 : (ty === 'Cold' || ty === 'Viral' || ty === 'Corrosive' || ty === 'Blast' || ty === 'Tau' || ty === 'Magnetic') ? 10 : ty === 'Puncture' ? (cfg.pMax || 5) : Infinity;
            if (st.length >= capN) st.shift();
            st.push(ts + DUR[ty]);
            if (DOT[ty]) {
              const gasFull = ty === 'Gas' && dots.filter((x) => x.type === 'Gas').length >= 10;
              if (!gasFull) dots.push({ type: ty, t: ts + DOT[ty].delay, left: DOT_TICKS, dmg: DOT[ty].k * cfg.modBase * (1 + cfg.bonus[ty]) * critMult });
            } else if (ty === 'Blast') blasts.push({ t: ts + BLAST_DELAY, dmg: BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * critMult });
          }
        }
        ts += interval;
        if (cfg.mag) { inMag++; if (inMag >= cfg.mag) { inMag = 0; ts += cfg.reload; } }
      }
      if (run < 20 && Math.abs(now - Math.round(now)) < 1e-6 && Math.round(now) % 2 === 0) {
        types.forEach((k) => { stackSum[k] += cnt(k, now); }); sampleN++;
      }
    }
    perSec.push(sec);
    totals.push(sec.reduce((a, b) => a + b, 0));
  }
  function pctl(arr: number[], q: number) { const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }
  const mean: number[] = [], p10: number[] = [], p90: number[] = [];
  for (let s2 = 0; s2 < bins; s2++) {
    const col = perSec.map((r) => r[s2]);
    mean.push(col.reduce((a, b) => a + b, 0) / runs); p10.push(pctl(col, 0.1)); p90.push(pctl(col, 0.9));
  }
  const tot = totals.reduce((a, b) => a + b, 0) / runs;
  const sd = Math.sqrt(totals.reduce((a, b) => a + (b - tot) * (b - tot), 0) / runs);
  const procs: Record<string, number> = {}, stk: Record<string, number> = {};
  types.forEach((k) => { procs[k] = procCount[k] / runs / T; stk[k] = sampleN ? stackSum[k] / sampleN : 0; });
  return { runs, T, mean, p10, p90, total: tot, sd, dps: tot / T,
    totalP10: pctl(totals, 0.1), totalP90: pctl(totals, 0.9), procs, stacks: stk };
}

export const curves = { coldBonus, punctureCC, viralMult, corrStrip, armorFactor };
