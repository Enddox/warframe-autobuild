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

export const TYPES = ['Impact', 'Puncture', 'Slash', 'Heat', 'Cold', 'Electricity', 'Toxin', 'Blast', 'Radiation', 'Gas', 'Magnetic', 'Viral', 'Corrosive', 'Void'];
const PHYS = ['Impact', 'Puncture', 'Slash'];
const COMBO: Record<string, string> = { 'Cold+Heat': 'Blast', 'Electricity+Heat': 'Radiation', 'Heat+Toxin': 'Gas', 'Cold+Electricity': 'Magnetic', 'Cold+Toxin': 'Viral', 'Electricity+Toxin': 'Corrosive' };
export const DOT: Record<string, { k: number; delay: number; cap: number; armor: boolean }> = {
  Slash: { k: 0.35, delay: 1, cap: Infinity, armor: false },
  Heat: { k: 0.5, delay: 1, cap: Infinity, armor: true },
  Toxin: { k: 0.5, delay: 1, cap: Infinity, armor: true },
  Electricity: { k: 0.5, delay: 0, cap: Infinity, armor: true },
  Gas: { k: 0.5, delay: 0, cap: 10, armor: true },
};
export const DUR: Record<string, number> = { Impact: 6, Puncture: 6, Slash: 6, Heat: 6, Cold: 6, Electricity: 6, Toxin: 6, Blast: 1.5, Radiation: 12, Gas: 6, Magnetic: 6, Viral: 6, Corrosive: 8, Void: 6 };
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

/* Status Duration (Perpetual Agony, Augur Seeker) lengthens these stacks and adds ticks to these DoTs. */
const DUR_SCALED: Record<string, number> = { Puncture: 1, Cold: 1, Magnetic: 1, Corrosive: 1, Viral: 1, Heat: 1, Slash: 1, Toxin: 1, Gas: 1 };
export function durOf(cfg: { durMult?: number }, k: string) { return DUR[k] * (DUR_SCALED[k] ? (cfg.durMult || 1) : 1); }
export function ticksOf(cfg: { durMult?: number }, k: string) { return DOT_TICKS * (DUR_SCALED[k] ? (cfg.durMult || 1) : 1); }

export function num(v: unknown) { const n = parseFloat(v as string); return isFinite(n) ? n : 0; }
export function clamp(x: number, a: number, b: number) { return x < a ? a : x > b ? b : x; }

/* ---------- stack effect curves ---------- */
function coldBonus(n: number) { return n <= 0 ? 0 : n >= 10 ? 1.0 : 0.1 + 0.05 * (n - 1); }
function punctureCC(n: number) { return 0.05 * Math.min(n, 5); }
function viralMult(n: number) { return n <= 0 ? 1 : 1 + Math.min(1.0 + 0.25 * (Math.min(n, 10) - 1), 3.25); }
function corrStrip(n: number) { return n <= 0 ? 0 : Math.min(0.26 + 0.06 * (Math.min(n, 10) - 1), 0.8); }
/* Enemy armor (wiki, Armor): damage reduction = 90% x armor / 2700, so armor is capped at 2700 for 90%. */
function armorFactor(a: number) { return 1 - 0.9 * Math.min(Math.max(a, 0), 2700) / 2700; }

/* E[fn(min(N, cap))] for N ~ Poisson(mu), fn defined on 0..cap */
export function expMin(mu: number, cap: number, fn: (n: number) => number) {
  if (!(mu > 1e-12)) return fn(0);
  let pm = Math.exp(-mu), cum = 0, s = 0;
  for (let k = 0; k < cap; k++) { s += pm * fn(k); cum += pm; pm *= mu / (k + 1); }
  return s + (1 - cum) * fn(cap);
}
export function armorExpect(A: number, muCorr: number, pHeat: number) {
  if (A <= 0) return 1;
  return expMin(muCorr, 10, (n) => {
    const a = A * (1 - corrStrip(n));
    return (1 - pHeat) * armorFactor(a) + pHeat * armorFactor(a * 0.5);
  });
}

/* ---------- preparation ---------- */
export function prepare(entry: Record<string, unknown>, m: { baseShot: number; ms?: number | null; cc: number; cm: number; sc: number; rate: number; mag?: number | null; reload?: number | null }, slot: string) {
  let t: Record<string, number> = {}, sum = 0;
  TYPES.forEach((k) => { const v = num(entry[k]); if (v > 0) { t[k] = v; sum += v; } });
  if (!sum) { t = { Impact: 1 }; sum = 1; }
  const share: Record<string, number> = {};
  Object.keys(t).forEach((k) => { share[k] = t[k] / sum; });
  const ms0 = m.ms || 1;
  return { B0: m.baseShot / ms0, share, ms0, cc0: m.cc, cm0: m.cm, sc0: m.sc, rate0: m.rate,
    mag0: m.mag, reload0: m.reload, melee: slot === 'Melee', primary: slot === 'Primary', isBow: entry.Class === 'Bow' };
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

/* ---------- configuration: base weapon + ordered mod list -> numbers ---------- */
export function configure(base: any, mods: any[], opts: any = {}) {
  const b: any = { dmg: 0, sc: 0, cc: 0, cd: 0, ms: 0, fr: 0, mag: 0, rl: 0, Impact: 0, Puncture: 0, Slash: 0, gs: 0, sdmg: 0, wpd: 0, wpcc: 0, dur: 0, fm: 0 };
  const els: any[] = [], direct: any[] = [], locks: Record<string, boolean> = {};
  let conv: any = null, forced: any[] = [], vigN = 0;
  mods.forEach((m) => {
    b.dmg += m.dmg || 0; b.sc += m.sc || 0; b.cc += m.cc || 0; b.cd += m.cd || 0; b.ms += m.ms || 0;
    b.fr += (base.isBow && m.frBow) ? m.frBow : (m.fr || 0);   // Vigilante Fervor: +45% fire rate, doubled on bows
    if (m.set === 'Vigilante') vigN++;
    b.mag += m.mag || 0; b.rl += m.rl || 0; b.Impact += m.impact || 0; b.Puncture += m.puncture || 0; b.Slash += m.slash || 0;
    b.gs += m.dmgPerStatus || 0; b.sdmg += m.sdmg || m.statusDamage || 0;
    b.wpd += m.wpd || 0; b.wpcc += m.wpcc || 0; b.dur += m.dur || 0;
    if (m.fdmg && m.faction && opts.faction && m.faction === opts.faction) b.fm += m.fdmg;
    (m.locks || []).forEach((l: string) => { locks[l] = true; });
    if (m.procConvert) conv = m.procConvert;
    if (m.forceProc) forced.push(m.forceProc);
    if (m.elem) {
      const el = m.element || 'Heat';
      if (PRIMARY.indexOf(el) >= 0) els.push({ el, amt: m.elem }); else direct.push({ el, amt: m.elem });
    }
  });
  // Incarnon evolution reload speed (e.g. Rapid Reinforcement) stacks additively with reload mods.
  b.rl += opts.evoRl || 0;
  if (locks.fr) b.fr = 0;
  if (locks.ms) b.ms = 0;
  // Vigilante set: primary weapons get a 5%-30% chance (1-6 pieces) to upgrade a critical hit by one tier.
  const vigP = base.primary ? 0.05 * Math.min(6, vigN) : 0;
  // Weapon arcane (opts.arcane = { per, max, dur, rl }): a passive reload bonus plus a kill-stack damage buff handled by fight.ts
  let arc: any = null, arcCrit: any = null, arcFlat = 0, arcFlare: any = null, arcFlarePct = 0, arcCondCrit = 0, arcAmmoEff = 0;
  if (opts.arcane && opts.arcane.kind === 'critStacks') arcCrit = { bonus: opts.arcane.bonus || 0.1, reset: Math.max(1, opts.arcane.reset || 1) };
  else if (opts.arcane && opts.arcane.kind === 'flatOnProc') arcFlat = opts.arcane.flat || 0;
  else if (opts.arcane && opts.arcane.kind === 'flareStacks') arcFlare = { per: opts.arcane.per || 0, max: opts.arcane.max || 0, dur: opts.arcane.dur || 10 };
  else if (opts.arcane && opts.arcane.kind === 'conditionalCrit') arcCondCrit = opts.arcane.bonus || 0;
  else if (opts.arcane && opts.arcane.kind === 'ammoEfficiency') arcAmmoEff = Math.min(0.75, opts.arcane.ammoEff || 0);
  else if (opts.arcane) { arc = { per: opts.arcane.per || 0, max: opts.arcane.max || 1, dur: opts.arcane.dur || 4 }; b.rl += opts.arcane.rl || 0; }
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
    const native = base.B0 * base.share[k] * Math.max(0, 1 + b.dmg);
    if (useNative && PRIMARY.indexOf(k) >= 0) { nativeEls.push({ el: k, amt: native, bonus: 0 }); return; }
    const extra = PHYS.indexOf(k) >= 0 ? b[k] : 0;
    A[k] = base.B0 * base.share[k] * Math.max(0, 1 + b.dmg + extra);
  });
  nativeEls.sort((x, y) => PRIMARY.indexOf(x.el) - PRIMARY.indexOf(y.el));
  let elemResult: any[] = [];
  if (useNative) {
    elemResult = elementOutcome(els.map((x) => ({ el: x.el, amt: base.B0 * x.amt, bonus: x.amt })), nativeEls);
    elemResult.forEach((r) => { A[r.type] += r.amt; bonus[r.type] += r.bonus; });
  }
  direct.forEach((d) => {
    A[d.el] += base.B0 * d.amt; bonus[d.el] += d.amt;
    const same = elemResult.filter((r) => r.type === d.el)[0];
    if (same) { same.amt += base.B0 * d.amt; same.bonus += d.amt; same.direct = true; }
    else elemResult.push({ type: d.el, parts: [d.el], amt: base.B0 * d.amt, bonus: d.amt, direct: true });
  });
  PHYS.forEach((k) => { bonus[k] += b[k]; });
  let sumA = 0; TYPES.forEach((k) => { sumA += A[k]; });
  const w: Record<string, number> = {}; TYPES.forEach((k) => { w[k] = sumA > 0 ? A[k] / sumA : 0; });

  const arcCondMult = arcCondCrit > 0 ? arcCondCrit : 1, cc = (base.cc0 * (1 + b.cc)) * arcCondMult, cm = base.cm0 * (1 + b.cd), sc = base.sc0 * (1 + b.sc);
  const P = base.melee ? 1 : base.ms0 * (1 + b.ms);
  const rate = Math.max(0, base.rate0 * (1 + b.fr));
  let r = rate, mag: number | null = null, reload: number | null = null;
  if (!base.melee && opts.reload !== false && base.mag0 && rate > 0) {
    const ammoCost = Math.max(0.25, 1 - arcAmmoEff);
    const effectiveMag = base.mag0 * (1 + b.mag) / ammoCost;
    mag = Math.max(1, Math.round(effectiveMag));
    reload = (base.reload0 || 0) / Math.max(0.05, 1 + b.rl);
    r = effectiveMag / (effectiveMag / rate + reload);
  }
  const p = Math.max(0, sc), h = r * P, lamT: Record<string, number> = {};
  let lam = h * p;
  TYPES.forEach((k) => { lamT[k] = lam * w[k]; });
  let convChance = 0;
  if (conv && lamT[conv.from] > 0) convChance = conv.slowBelow !== undefined && rate < conv.slowBelow ? conv.slowChance : conv.chance;
  // weak points: multiplier is the enemy's weak point multiplier plus 1.5 per +100% Weak Point Damage;
  // weak point crit chance is additive with crit chance mods
  const weakMult = opts.weakMult || 3, wpMult = weakMult + 1.5 * b.wpd, ccWp = base.cc0 * (1 + b.cc + b.wpcc) * arcCondMult;
  // Extra (forced) status procs: conversion (Hemorrhage) and forced procs on critical hits (Hunter Munitions).
  const hasPuncture = !!(base.share && base.share.Puncture > 0);
  const punBonus = hasPuncture ? punctureCC(5) : 0;
  const weakR = opts.weakRate || 0, pCrit = (1 - weakR) * hitCritProb(cc + punBonus, arcCrit) + weakR * hitCritProb(ccWp + punBonus, arcCrit);
  const srcByType: Record<string, number[]> = {};
  function addSrc(t: string, perHit: number) { (srcByType[t] = srcByType[t] || []).push(perHit); }
  if (conv && convChance > 0 && h > 0) {
    const muConv = lamT[conv.from] / h, nFloor = Math.floor(muConv), nFrac = muConv - nFloor;
    addSrc(conv.to, 1 - Math.pow(1 - convChance, nFloor) * (1 - nFrac * convChance));
  }
  forced.forEach((fp) => { if (fp.on === 'crit') addSrc(fp.type, pCrit * fp.chance); });
  Object.keys(srcByType).forEach((t) => {
    let keep = 1; srcByType[t].forEach((pr) => { keep *= 1 - clamp(pr, 0, 1); });
    const extra = h * (1 - keep); lamT[t] += extra; lam += extra;
  });
  // Cascadia Flare: Heat procs add one stack of secondary damage for 10 s each, up to maxStacks.
  if (arcFlare && lamT.Heat > 0) {
    const maxStacks = arcFlare.max;
    const heatProcRate = lamT.Heat;
    const probActive = 1 - Math.exp(-heatProcRate * arcFlare.dur);
    const heatStacks = Math.min(maxStacks, heatProcRate * arcFlare.dur) * probActive;
    arcFlarePct = heatStacks * arcFlare.per;
  }
  return { A, sumA, w, B0: base.B0, modBase: base.B0 * Math.max(0, 1 + b.dmg), bonus, gs: b.gs, sdmg: b.sdmg, fm: 1 + b.fm, durMult: 1 + b.dur, arc, arcFlare, dmgB: b.dmg, forced: forced.map((fp) => ({ type: fp.type, chance: fp.chance, on: fp.on })), pCrit,
    weakRate: opts.weakRate || 0, wpMult, ccWp, conv: conv ? { from: conv.from, to: conv.to, chance: convChance } : null,
    cc, cm, sc, p, P, rate, r, mag, reload, h, lam, lamT, arcFlatDps: (arcFlat ? arcFlat * lam * (1 + b.fm) : 0), arcFlarePct,
    vigP,
    baseCritEff: 1 + (arcCrit ? critStackAvg(cc, arcCrit.reset, arcCrit.bonus) : cc) * (cm - 1) + vigP * hitCritProb(cc, arcCrit) * (cm - 1), arcCrit, ccAvg: arcCrit ? critStackAvg(cc, arcCrit.reset, arcCrit.bonus) : cc, ms: P, arcAmmoEff, mods, elemResult,
    gsStacks, gsPer, gsDur, gcStacks, gcPer, gcDur, gdStacks, gdPer, gdDur };
}

/* ---------- analytic engine ---------- */
function stateAt(cfg: any, env: any, t: number) {
  const L = cfg.lamT, A = env.armor;
  const muPun = L.Puncture * Math.min(t, durOf(cfg, 'Puncture')), muCold = L.Cold * Math.min(t, durOf(cfg, 'Cold'));
  const muViral = L.Viral * Math.min(t, durOf(cfg, 'Viral')), muCorr = L.Corrosive * Math.min(t, durOf(cfg, 'Corrosive'));
  const pHeat = 1 - Math.exp(-L.Heat * Math.min(t, durOf(cfg, 'Heat')));
  const ePun = expMin(muPun, 5, punctureCC), eCold = expMin(muCold, 10, coldBonus);
  const ccNow = cfg.cc + ePun;
  const critE = 1 + (ccEff(cfg, ccNow) + (cfg.vigP || 0) * hitCritProb(ccNow, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
  const viralE = expMin(muViral, 10, viralMult);
  const armE = armorExpect(A, muCorr, pHeat);
  let U = 0;
  if (cfg.gs) TYPES.forEach((k) => { if (L[k] > 0) U += 1 - Math.exp(-L[k] * Math.min(t, durOf(cfg, k))); });
  return { critE, viralE, armE, U, ePun, eCold, pHeat, eCorr: expMin(muCorr, 10, corrStrip) };
}
function dpsAt(cfg: any, env: any, t: number, out?: any) {
  const s = stateAt(cfg, env, t), L = cfg.lamT;
  const sumAt = cfg.sumA + cfg.B0 * cfg.gs * s.U;
  const flareMult = 1 + (cfg.arcFlarePct || 0);
  let direct = cfg.h * sumAt * s.critE * s.armE * s.viralE * flareMult, dot = 0;
  const perType: any = out ? {} : null;
  Object.keys(DOT).forEach((k) => {
    const d = DOT[k];
    if (!(L[k] > 0)) return;
    const win = clamp(t - d.delay, 0, ticksOf(cfg, k));
    const stacks = d.cap === Infinity ? L[k] * win : expMin(L[k] * win, d.cap, (n) => n);
    const v = d.k * cfg.modBase * (1 + cfg.bonus[k]) * s.critE * s.viralE * (d.armor ? s.armE : 1) * stacks * flareMult;
    dot += v;
    if (out) perType[k] = { dps: v * flareMult, stacks: d.cap === Infinity ? L[k] * Math.min(t, durOf(cfg, k)) : expMin(L[k] * Math.min(t, durOf(cfg, k)), d.cap, (n) => n) };
  });
  if (L.Blast > 0 && t >= BLAST_DELAY) {
    const bv = L.Blast * BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * s.critE * s.armE * s.viralE * flareMult;
    dot += bv; if (out) perType.Blast = { dps: bv * flareMult, stacks: L.Blast * DUR.Blast };
  }
  if (cfg.sdmg) dot *= (1 + cfg.sdmg);
  if (out && perType) {
    Object.keys(perType).forEach((k) => { perType[k].dps *= (1 + (cfg.sdmg || 0)); });
  }
  if (out) { out.perType = perType; out.state = s; }
  return { direct: direct + (cfg.arcFlatDps || 0), dot };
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

/* every distinct way the elemental mods can combine (all slot orders, de-duplicated by outcome) */
export function orderings(mods: any[], base?: any) {
  function pairs(m: any) { return m.elem && PRIMARY.indexOf(m.element || 'Heat') >= 0; }
  const E = mods.filter(pairs), N = mods.filter((m) => !pairs(m)), k = E.length;
  if (k < 2) return [mods];
  const nat = base ? PRIMARY.filter((x) => base.share[x] > 0).map((x) => ({ el: x, amt: 1, bonus: 0 })) : [];
  const seen: Record<string, number> = {}, res: any[][] = [];
  (function perm(arr: any[], rest: any[]): void {
    if (!rest.length) {
      const out = elementOutcome(arr.map((m) => ({ el: m.element || 'Heat', amt: 1, bonus: m.elem })), nat);
      const sig = out.map((r) => r.type + ':' + r.bonus.toFixed(4)).sort().join('|');
      if (!seen[sig]) { seen[sig] = 1; res.push(N.concat(arr)); }
      return;
    }
    for (let i = 0; i < rest.length; i++) perm(arr.concat(rest[i]), rest.slice(0, i).concat(rest.slice(i + 1)));
  })([], E);
  return res;
}
export function scoreOf(ev: any, goal: string) { return goal === 'crit' ? [ev.critDirect, ev.dps] : goal === 'status' ? [ev.procs, ev.dps] : [ev.dps]; }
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
          const ccTot = cfg.cc + punctureCC(cnt('Puncture', ts)), cmTot = cfg.cm + coldBonus(cnt('Cold', ts));
          const tier = Math.floor(ccTot) + (rand() < ccTot - Math.floor(ccTot) ? 1 : 0);
          const critMult = tier > 0 ? 1 + tier * (cmTot - 1) : 1;
          let sumAt = cfg.sumA;
          if (cfg.gs) { let U = 0; TYPES.forEach((k) => { if (cfg.w[k] > 0 && cnt(k, ts) > 0) U++; }); sumAt += cfg.B0 * cfg.gs * U; }
          addDmg(ts, sumAt * critMult * armorAt(ts) * viralMult(cnt('Viral', ts)));
          const nProc = Math.floor(cfg.p) + (rand() < cfg.p - Math.floor(cfg.p) ? 1 : 0);
          for (let pi = 0; pi < nProc && types.length; pi++) {
            const u = rand(); let ti = 0; while (ti < cum.length - 1 && u > cum[ti]) ti++;
            const ty = types[ti]; procCount[ty]++;
            const st = stacks[ty], capN = ty === 'Gas' ? 10 : (ty === 'Cold' || ty === 'Viral' || ty === 'Corrosive' || ty === 'Blast') ? 10 : ty === 'Puncture' ? 5 : Infinity;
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
