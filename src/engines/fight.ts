/* Fight against a concrete enemy: Overguard -> Shield -> Health, with faction damage modifiers, armor and status effects.
 *
 *  engage()    analytic expected-value model (fast, used to rank builds).
 *  fightSim()  stochastic shot-by-shot simulation with respawning enemy.
 *
 * Ported from vanilla fight.js; numeric behaviour is kept identical.
 */
import * as S from './sim';
import { discreteOnce as evDiscreteOnce, discreteSustained as evDiscreteSustained, runFightSim } from './combat';
import { beamRampAt } from './beam';
import { shieldGateMultiplier, shieldRechargeDelay, shieldRechargeIntegral, shieldRechargePctPerSec } from './shield';

const TYPES = S.TYPES, DOT = S.DOT, C = S.curves, expMin = S.expMin;
const BLAST_K = S.BLAST_K, armorExpect = S.armorExpect, clamp = S.clamp;
const MAGNETIC_CAP = 10;

function mod(enemy: any, type: string) { const m = enemy.mods[type]; return m === undefined ? 1 : m; }

function stateAt(cfg: any, enemy: any, t: number) {
  const L = S.ratesAt(cfg, t), pMax = cfg.pMax || 5;
  const ePun = expMin(L.Puncture * Math.min(t, S.durOf(cfg, 'Puncture')), pMax, (n) => C.punctureCC(n, pMax));
  const coldWin = Math.min(t, S.durOf(cfg, 'Cold'));
  let eCold: number, coldStacks: number, frozenProb: number;
  if (cfg.arcCryo) {
    const coldBaseRate = Math.max(0, L.Cold - (cfg.arcCryo.extraCold || 0));
    const muCold = coldBaseRate * coldWin, muPuncture = L.Puncture * coldWin;
    eCold = S.batchStackExpectation(muCold, muPuncture, cfg.arcCryo.stacks, 10, C.coldBonus);
    coldStacks = S.batchStackExpectation(muCold, muPuncture, cfg.arcCryo.stacks, 10, (n) => n);
    frozenProb = S.batchStackExpectation(muCold, muPuncture, cfg.arcCryo.stacks, 10, (n) => n >= 10 ? 1 : 0);
  } else {
    const coldMu = L.Cold * coldWin;
    eCold = expMin(coldMu, 10, C.coldBonus);
    coldStacks = expMin(coldMu, 10, (n) => n);
    frozenProb = S.poissonAtLeast(coldMu, 10);
  }
  const vig = cfg.vigP || 0;
  const ccBody = cfg.cc + ePun, ccWp = cfg.ccWp + ePun;
  const critBody = 1 + (S.ccEff(cfg, ccBody) + vig * S.hitCritProb(ccBody, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
  const critWp = 1 + (S.ccEff(cfg, ccWp) + vig * S.hitCritProb(ccWp, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
  const r = cfg.weakRate || 0;
  const critE = (1 - r) * critBody + r * critWp;
  const critDirect = (1 - r) * critBody + r * cfg.wpMult * critWp;
  const viralE = expMin(L.Viral * Math.min(t, S.durOf(cfg, 'Viral')), 10, C.viralMult);
  const magE = expMin(L.Magnetic * Math.min(t, S.durOf(cfg, 'Magnetic')), MAGNETIC_CAP, C.viralMult);
  const armE = armorExpect(enemy.armor, L.Corrosive * Math.min(t, S.durOf(cfg, 'Corrosive')), 1 - Math.exp(-L.Heat * Math.min(t, S.durOf(cfg, 'Heat'))));
  let U = 0;
  if (cfg.gs) TYPES.forEach((k) => { if (L[k] > 0) U += 1 - Math.exp(-L[k] * Math.min(t, S.durOf(cfg, k))); });
  if (cfg.microwave && t > 0) U += 1; // Nukor / Kuva Nukor invisible Microwave status (infinite duration)
  return { critE, critDirect, viralE, magE, armE, U, ePun, coldStacks, frozenProb };
}

/* Approximate analytic treatment of the optional enemy shield toggle. The discrete event engine
 * and fightSim model the gate, weak-point bypass, delay and level-scaled recharge on real hits;
 * this fast pass integrates direct vs DoT rates and applies the same 0.1 s / 5% gate leak and
 * shield recharge delays (using the expected Magnetic uptime to pause regeneration). */
function engageOnceShield(cfg: any, enemy: any, env: any = {}) {
  const maxT = env.maxT || 600;
  let O = enemy.overguard, Sh = enemy.shield, H = enemy.health, t = 0, tO: number | null = null, tS: number | null = null;
  const total = O + Sh + H, coarse = !!env.coarse;
  if (!(cfg.h > 0) || total <= 0) return { ttk: Infinity, rate: 0, progress: 0 };
  const maxSh = enemy.shield || 0, level = enemy.level || 1;
  let shieldAccum = 0, shieldLastHit = -Infinity, gateUntil = -Infinity, rechargeStart: number | null = null;
  while (t < maxT) {
    const dt = coarse ? clamp(0.3 + 0.2 * t, 0.3, 10) : clamp(0.1 + 0.08 * t, 0.1, 5);
    const tm = t + dt / 2, nStk = cfg.arc ? Math.max(0, (env.stack0 || 0) - Math.floor(tm / cfg.arc.dur)) : 0;
    const parts = layerRateParts(cfg, enemy, tm, nStk, cfg.arcFlarePct || 0);
    const beamRamp = cfg.beam ? beamRampAt(cfg.beam, tm) : 1;
    const p = parts.direct, d = parts.dot;
    if (beamRamp !== 1) {
      p.o *= beamRamp; p.s *= beamRamp; p.hTox *= beamRamp; p.hNon *= beamRamp;
      d.o *= beamRamp; d.s *= beamRamp; d.hTox *= beamRamp; d.hNon *= beamRamp;
    }
    const L = S.ratesAt(cfg, tm);
    const st = stateAt(cfg, enemy, tm);
    const bypassFrac = st.critDirect > 1e-12 ? clamp(1 - st.critE / st.critDirect, 0, 1) : 0;
    const leakMult = shieldGateMultiplier(bypassFrac);
    const pMag = L.Magnetic > 0 ? 1 - Math.exp(-L.Magnetic * Math.min(tm, S.durOf(cfg, 'Magnetic'))) : 0;
    let rem = dt, cur = t, leftO = O, leftSh = Sh, leftH = H, killedAt: number | null = null;

    // 1) natural regeneration at the start of the step (paused partially by expected Magnetic uptime)
    if (maxSh > 0 && leftSh < maxSh - 1e-9) {
      const delay = shieldRechargeDelay(shieldAccum);
      if (cur >= shieldLastHit + delay - 1e-9) {
        if (rechargeStart == null) rechargeStart = cur;
        const e0 = Math.max(0, cur - rechargeStart), e1 = Math.max(0, cur + dt - rechargeStart);
        const gain = maxSh * shieldRechargePctPerSec(level) * shieldRechargeIntegral(e0, e1) * (1 - pMag);
        leftSh = Math.min(maxSh, leftSh + gain);
        if (leftSh >= maxSh - 1e-9) { leftSh = maxSh; shieldAccum = 0; rechargeStart = null; }
      }
    }

    // 2) Overguard layer (blocks everything while active)
    if (leftO > 0) {
      const oRate = p.o + d.o;
      if (oRate > 0) {
        const toBreak = leftO / oRate;
        if (toBreak >= rem) { leftO -= oRate * rem; rem = 0; }
        else { leftO = 0; tO = cur + toBreak; cur += toBreak; rem -= toBreak; }
      }
    }

    // 3) Shield layer: Toxin bypasses it; direct/dot shield damage is absorbed until break.
    if (rem > 0 && leftSh > 0) {
      const sRate = p.s + d.s;
      const toxRate = p.hTox + d.hTox;
      if (sRate > 0) {
        const toBreak = leftSh / sRate;
        if (toBreak >= rem) {
          const absorbed = sRate * rem;
          leftSh = Math.max(0, leftSh - absorbed);
          shieldAccum = Math.min(2, shieldAccum + absorbed / maxSh);
          shieldLastHit = cur + rem; rechargeStart = null;
          if (leftSh <= 1e-9) {
            leftSh = 0; shieldAccum = Math.max(2, shieldAccum); tS = cur + rem;
            gateUntil = Math.max(gateUntil, cur + rem + 0.1);
          }
          // Toxin bypass continues to health during the shield phase.
          if (toxRate > 0) {
            const hd = toxRate * rem;
            if (hd >= leftH) { killedAt = cur + rem * (leftH / hd); leftH = 0; rem = 0; }
            else { leftH -= hd; rem = 0; cur += rem; }
          } else { cur += rem; rem = 0; }
        } else {
          const absorbed = leftSh;
          leftSh = 0; tS = cur + toBreak;
          shieldAccum = Math.max(2, shieldAccum + absorbed / maxSh);
          shieldLastHit = cur + toBreak; rechargeStart = null;
          gateUntil = Math.max(gateUntil, cur + toBreak + 0.1);
          if (toxRate > 0) {
            const hdT = toxRate * toBreak;
            if (hdT >= leftH) { killedAt = cur + toBreak * (leftH / hdT); leftH = 0; }
            else leftH -= hdT;
          }
          if (killedAt == null) { cur += toBreak; rem -= toBreak; }
          else rem = 0;
        }
      } else if (toxRate > 0) {
        const hd = toxRate * rem;
        if (hd >= leftH) { killedAt = cur + rem * (leftH / hd); leftH = 0; } else leftH -= hd;
        rem = 0;
      } else { cur += rem; rem = 0; }
    }

    // 4) Health layer with the shield gate: direct non-Toxin damage is reduced to the 5% leak
    // (with weak-point share bypassing it) while the gate is active; DoTs and Toxin bypass.
    if (killedAt == null && rem > 0) {
      const dirRate = p.hNon, dotRate = d.hNon, toxRate = p.hTox + d.hTox;
      const gateSpan = gateUntil > cur ? Math.min(rem, gateUntil - cur) : 0;
      const h1 = toxRate * gateSpan + dirRate * gateSpan * leakMult + dotRate * gateSpan;
      const h2 = (toxRate + dirRate + dotRate) * (rem - gateSpan);
      if (h1 + h2 >= leftH) {
        if (h1 >= leftH && h1 > 0) killedAt = cur + gateSpan * (leftH / h1);
        else killedAt = cur + gateSpan + (rem - gateSpan) * ((leftH - h1) / Math.max(1e-12, h2));
        leftH = 0;
      } else leftH -= h1 + h2;
    }

    if (killedAt != null) {
      const ttk = killedAt;
      return { ttk, rate: ttk > 0 ? 1 / ttk : 1e6, progress: 1, tOverguard: tO, tShield: tS };
    }
    O = leftO; Sh = leftSh; H = leftH;
    t += dt;
    if (H <= 1e-9) {
      const ttk = t;
      return { ttk, rate: 1 / ttk, progress: 1, tOverguard: tO, tShield: tS };
    }
  }
  const progress = clamp((total - (O + Sh + H)) / total, 1e-9, 1);
  const est = maxT / progress;
  return { ttk: est, rate: 1 / est, progress, capped: true, tOverguard: tO, tShield: tS };
}

/* damage rates onto each layer (in that layer's HP) for a given time since spawn.
 * Split so the discrete-shot model can fire direct hits on shot times while DoTs stay continuous. */
export function layerRateParts(cfg: any, enemy: any, t: number, n?: number, flarePct?: number) {
  n = n || 0;
  flarePct = flarePct || 0;
  const st = stateAt(cfg, enemy, t), L = S.ratesAt(cfg, t);
  const critRate = S.weightedCritRates(cfg, t, st.ePun, st.critE);
  const avgCrit = (k: string) => L[k] > 1e-12 ? (critRate[k] || 0) / L[k] : st.critE;
  const direct = { o: 0, s: 0, hTox: 0, hNon: 0 };
  const dot = { o: 0, s: 0, hTox: 0, hNon: 0 };
  const outMult = (cfg.arcOutputMult || 1) * (cfg.arcFrozenMult ? 1 + (cfg.arcFrozenMult - 1) * (st.frozenProb || 0) : 1);
  const shiverBonus = cfg.arcShiver ? cfg.arcShiver.per * st.coldStacks : 0;
  const flareBonus = cfg.arcFlare ? ((flarePct || 0) > 0 ? flarePct! : (cfg.arcFlarePct || 0)) : 0;
  // Additive base-damage bonuses: kill-stack arcane, Flare, Plated Round and additive Shiver; multiplicative Shiver is separate.
  const multShiver = cfg.arcShiver && cfg.arcShiver.mult ? shiverBonus : 0;
  const additive = (cfg.arc ? cfg.arc.per * n : 0) + (cfg.arcShiver && !cfg.arcShiver.mult ? shiverBonus : 0)
    + flareBonus + (cfg.arcPlated ? (cfg.arcPlated.avg || 0) : 0);
  let f = 1;
  if (cfg.sumA > 0) f = ((cfg.sumA + cfg.B0 * (cfg.gs * st.U + additive)) / cfg.sumA) * (1 + multShiver);
  // additive damage buffs also raise the base damage of status procs; Shiver's multiplicative exceptions multiply it too
  const arcDot = cfg.arcShiver && cfg.arcShiver.mult
    ? (1 + shiverBonus)
    : (additive > 0 ? Math.max(0, 1 + cfg.dmgB + additive) / Math.max(1e-9, 1 + cfg.dmgB) : 1);
  const surgeMult = cfg.arcSurgeMult || 1, fortifierMult = cfg.arcFortifier ? cfg.arcFortifier.mult : 1;
  const procBonus = cfg.procBonus || cfg.bonus;
  function addTo(r: { o: number; s: number; hTox: number; hNon: number }, raw: number, type: string, tru: boolean, armor: boolean) {
    if (!(raw > 0)) return;
    raw *= surgeMult * outMult;
    const m = tru ? 1 : mod(enemy, type);
    r.o += raw * st.magE * fortifierMult;
    const h = raw * m * (armor ? st.armE : 1) * st.viralE;
    if (type === 'Toxin') r.hTox += h;
    else { r.s += raw * m * st.magE; r.hNon += h; }
  }
  TYPES.forEach((k) => { if (cfg.A[k] > 0) addTo(direct, cfg.h * cfg.A[k] * f * st.critDirect * cfg.fm, k, false, true); });
  Object.keys(DOT).forEach((k) => {
    if (!(L[k] > 0)) return;
    const d = DOT[k], win = clamp(t - d.delay, 0, S.ticksOf(cfg, k));
    const stacks = d.cap === Infinity ? L[k] * win : expMin(L[k] * win, d.cap, (n) => n);
    // Status ticks double-dip faction bonuses (wiki Damage/Heat, Gas, Blast...); type bonus uses the proc rule.
    const dotMult = cfg.dotMult || 1;
    addTo(dot, d.k * cfg.modBase * dotMult * (1 + (procBonus[k] || 0)) * avgCrit(k) * stacks * cfg.fm * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, k, k === 'Slash', d.armor);
  });
  const blastT = S.durOf(cfg, 'Blast');
  if (L.Blast > 0 && t >= blastT) addTo(dot, L.Blast * BLAST_K * cfg.modBase * (cfg.dotMult || 1) * (1 + (procBonus.Blast || 0)) * avgCrit('Blast') * cfg.fm * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, 'Blast', false, true);
  // Cascadia Empowered: extra flat damage on every status proc, matching that proc's damage type (no crit/damage mods; faction once).
  if (cfg.arcFlat > 0) {
    TYPES.forEach((k) => { if (L[k] > 0) addTo(dot, cfg.arcFlat * L[k] * cfg.fm, k, false, true); });
  }
  return { direct, dot };
}
export function layerRates(cfg: any, enemy: any, t: number, n?: number, flarePct?: number) {
  const parts = layerRateParts(cfg, enemy, t, n, flarePct);
  return {
    o: parts.direct.o + parts.dot.o,
    s: parts.direct.s + parts.dot.s,
    hTox: parts.direct.hTox + parts.dot.hTox,
    hNon: parts.direct.hNon + parts.dot.hNon,
  };
}

/* time to kill one freshly spawned enemy */
function engageOnce(cfg: any, enemy: any, env: any = {}) {
  if (env.shieldMech) return engageOnceShield(cfg, enemy, env);
  const maxT = env.maxT || 600;
  let O = enemy.overguard, Sh = enemy.shield, H = enemy.health, t = 0, tO: number | null = null, tS: number | null = null;
  const total = O + Sh + H, coarse = !!env.coarse;
  if (!(cfg.h > 0) || total <= 0) return { ttk: Infinity, rate: 0, progress: 0 };
  while (t < maxT) {
    const dt = coarse ? clamp(0.3 + 0.2 * t, 0.3, 10) : clamp(0.1 + 0.08 * t, 0.1, 5);
    const tm = t + dt / 2, nStk = cfg.arc ? Math.max(0, (env.stack0 || 0) - Math.floor(tm / cfg.arc.dur)) : 0;
    const r = layerRates(cfg, enemy, tm, nStk, cfg.arcFlarePct || 0);
    const beamRamp = cfg.beam ? beamRampAt(cfg.beam, tm) : 1;
    if (beamRamp !== 1) { r.o *= beamRamp; r.s *= beamRamp; r.hTox *= beamRamp; r.hNon *= beamRamp; }
    let carry = 1;
    if (O > 0) {
      const ro = r.o * dt;
      if (ro <= O) { O -= ro; carry = 0; } else { carry = (ro - O) / ro; O = 0; tO = t + dt * (1 - carry); }
    }
    if (carry > 0) {
      let hd: number;
      if (Sh > 0) {
        const rs = carry * r.s * dt, byp = carry * r.hTox * dt;
        if (rs <= Sh) { Sh -= rs; hd = byp; }
        else { const c2 = (rs - Sh) / rs; Sh = 0; tS = t + dt; hd = byp + carry * c2 * r.hNon * dt; }
      } else hd = carry * (r.hTox + r.hNon) * dt;
      if (hd >= H) {
        const ttk = t + dt * (H / hd);
        return { ttk, rate: 1 / ttk, progress: 1, tOverguard: tO, tShield: tS };
      }
      H -= hd;
    }
    t += dt;
  }
  const progress = clamp((total - (O + Sh + H)) / total, 1e-9, 1);
  const est = maxT / progress;
  return { ttk: est, rate: 1 / est, progress, capped: true, tOverguard: tO, tShield: tS };
}

export function engageDiscrete(cfg: any, enemy: any, env: any = {}) {
  // Endless respawning enemies with all player stacks carried between kills (see combat.ts).
  return evDiscreteSustained(cfg, enemy, env);
}
export function engageDiscreteOnce(cfg: any, enemy: any, env: any = {}) {
  // Single target from full health to death (diagnostics/tests; not used for ranking).
  return evDiscreteOnce(cfg, enemy, env);
}

/* With a kill-stack arcane the damage depends on how recently you killed, and kills depend on damage. */
function stackAverage(s0: number, ttk: number, dur: number) {
  let area = 0;
  for (let j = 0; j < s0; j++) { const span = Math.max(0, Math.min(dur, ttk - j * dur)); area += (s0 - j) * span; }
  return ttk > 0 ? area / ttk : s0;
}
export function engage(cfg: any, enemy: any, env: any = {}) {
  if (!cfg.arc) return engageOnce(cfg, enemy, env);
  if (cfg.arc.weakOnly) return engageWeakPointKills(cfg, enemy, env, engageOnce);
  return engageKillStacks(cfg, enemy, env, engageOnce);
}

function engageKillStacks(cfg: any, enemy: any, env: any, onceFn: (cfg: any, enemy: any, env: any) => any) {
  const memo: Record<number, any> = {};
  function one(s0: number) { if (!memo[s0]) memo[s0] = onceFn(cfg, enemy, Object.assign({}, env, { stack0: s0 })); return memo[s0]; }
  let s = 0;
  const hist: Array<{ s: number; ttk: number }> = [];
  for (let k = 0; k < 40; k++) {
    const r = one(s);
    hist.push({ s, ttk: r.ttk });
    if (!isFinite(r.ttk)) break;
    s = Math.min(cfg.arc.max, Math.max(0, s - Math.floor(r.ttk / cfg.arc.dur)) + 1);
  }
  const tail = hist.slice(-Math.min(20, hist.length));
  let total = 0;
  tail.forEach((h) => { total += h.ttk; });
  const ttk = total / tail.length, last = tail[tail.length - 1], res = Object.assign({}, one(last.s));
  let avgStart = 0, avgDuring = 0;
  tail.forEach((h) => { avgStart += h.s / tail.length; avgDuring += stackAverage(h.s, h.ttk, cfg.arc.dur) / tail.length; });
  res.ttk = ttk; res.rate = isFinite(ttk) && ttk > 0 ? 1 / ttk : 0;
  res.arcStart = avgStart; res.arcAvg = avgDuring;
  return res;
}

/* Weak-point-kill stack arcane (Secondary Deadhead): only a fraction p = weakRate of kills adds a stack.
 * Track the stationary distribution over stack counts instead of assuming every kill adds one. */
function engageWeakPointKills(cfg: any, enemy: any, env: any, onceFn: (cfg: any, enemy: any, env: any) => any) {
  const max = cfg.arc.max, dur = cfg.arc.dur, p = clamp(cfg.weakRate || 0, 0, 1);
  const memo: Record<number, any> = {};
  function one(s0: number) { if (!memo[s0]) memo[s0] = onceFn(cfg, enemy, Object.assign({}, env, { stack0: s0 })); return memo[s0]; }
  if (!(p > 0) || !(max > 0)) {
    const res = one(0);
    return Object.assign({}, res, { arcStart: 0, arcAvg: 0 });
  }
  let dist: number[] = [1].concat(new Array(max).fill(0));
  for (let it = 0; it < 200; it++) {
    const next: number[] = new Array(max + 1).fill(0);
    for (let s = 0; s <= max; s++) {
      if (!(dist[s] > 1e-14)) continue;
      const ttk = one(s).ttk;
      if (!isFinite(ttk)) { next[s] += dist[s]; continue; }
      const remain = Math.max(0, s - Math.floor(ttk / dur));
      next[remain] += dist[s] * (1 - p);
      next[Math.min(max, remain + 1)] += dist[s] * p;
    }
    let diff = 0;
    for (let s = 0; s <= max; s++) diff += Math.abs(next[s] - dist[s]);
    dist = next;
    if (diff < 1e-10) break;
  }
  let ttk = 0, avgStart = 0, avgDuring = 0, finite = true;
  for (let s = 0; s <= max; s++) {
    if (!(dist[s] > 0)) continue;
    const r = one(s);
    avgStart += dist[s] * s;
    if (!isFinite(r.ttk)) { finite = false; continue; }
    ttk += dist[s] * r.ttk;
    avgDuring += dist[s] * stackAverage(s, r.ttk, dur);
  }
  const res = Object.assign({}, one(Math.round(avgStart)));
  res.ttk = finite ? ttk : Infinity;
  res.rate = finite && ttk > 0 ? 1 / ttk : 0;
  res.arcStart = avgStart; res.arcAvg = avgDuring;
  return res;
}

/* Score of the resulting configuration; Fastest kill ranks by kill rate (1/TTK). */
export function scoreOf(_cfg: any, ev: any, _goal?: string) {
  return [ev.rate];
}
export function evaluateBuild(base: any, mods: any[], enemy: any, env: any, goal: string, opts: any) {
  let best: any = null;
  const o2 = Object.assign({}, opts, { faction: enemy.bonusGroup, weakMult: enemy.weakMult });
  S.orderings(mods, base).forEach((ord) => {
    const cfg = S.configure(base, ord, o2), ev = engage(cfg, enemy, env), sc = scoreOf(cfg, ev, goal);
    if (!best || S.better(sc, best.score)) best = { cfg, ev, score: sc, mods: ord };
  });
  return best;
}

/* ---------- stochastic fight with respawning enemy ---------- */
export function fightSim(cfg: any, enemy: any, env: any, runs: number, seed?: number) {
  return runFightSim(cfg, enemy, env, runs, seed);
}
