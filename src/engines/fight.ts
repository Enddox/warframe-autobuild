/* Fight against a concrete enemy: Overguard -> Shield -> Health, with faction damage modifiers, armor and status effects.
 *
 *  engage()    analytic expected-value model (fast, used to rank builds).
 *  fightSim()  stochastic shot-by-shot simulation with respawning enemy.
 *
 * Ported from vanilla fight.js; numeric behaviour is kept identical.
 */
import * as S from './sim';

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
  return { critE, critDirect, viralE, magE, armE, U, coldStacks, frozenProb };
}

/* damage rates onto each layer (in that layer's HP) for a given time since spawn.
 * Split so the discrete-shot model can fire direct hits on shot times while DoTs stay continuous. */
export function layerRateParts(cfg: any, enemy: any, t: number, n?: number, flarePct?: number) {
  n = n || 0;
  flarePct = flarePct || 0;
  const st = stateAt(cfg, enemy, t), L = S.ratesAt(cfg, t);
  const direct = { o: 0, s: 0, hTox: 0, hNon: 0 };
  const dot = { o: 0, s: 0, hTox: 0, hNon: 0 };
  const outMult = (cfg.arcOutputMult || 1) * (cfg.arcFrozenMult ? 1 + (cfg.arcFrozenMult - 1) * (st.frozenProb || 0) : 1);
  const shiverBonus = cfg.arcShiver ? cfg.arcShiver.per * st.coldStacks : 0;
  const arcBonus = cfg.arc ? cfg.arc.per * n : shiverBonus;
  let f = 1;
  if (cfg.sumA > 0) {
    if (cfg.arcShiver && cfg.arcShiver.mult) f = ((cfg.sumA + cfg.B0 * cfg.gs * st.U) / cfg.sumA) * (1 + shiverBonus);
    else f = (cfg.sumA + cfg.B0 * (cfg.gs * st.U + arcBonus)) / cfg.sumA;
  }
  // additive damage buffs also raise the base damage of status procs; Shiver's multiplicative exceptions multiply it too
  const arcDot = cfg.arcShiver
    ? (cfg.arcShiver.mult ? (1 + shiverBonus) : Math.max(0, 1 + cfg.dmgB + shiverBonus) / Math.max(1e-9, 1 + cfg.dmgB))
    : (cfg.arc ? Math.max(0, 1 + cfg.dmgB + arcBonus) / Math.max(1e-9, 1 + cfg.dmgB) : 1);
  const surgeMult = cfg.arcSurgeMult || 1, fortifierMult = cfg.arcFortifier ? cfg.arcFortifier.mult : 1;
  function addTo(r: { o: number; s: number; hTox: number; hNon: number }, raw: number, type: string, tru: boolean, armor: boolean) {
    if (!(raw > 0)) return;
    raw *= (1 + (flarePct || 0)) * surgeMult * outMult;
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
    addTo(dot, d.k * cfg.modBase * (1 + cfg.bonus[k]) * st.critE * stacks * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, k, k === 'Slash', d.armor);
  });
  const blastT = S.durOf(cfg, 'Blast');
  if (L.Blast > 0 && t >= blastT) addTo(dot, L.Blast * BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * st.critE * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, 'Blast', false, true);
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
  const maxT = env.maxT || 600;
  let O = enemy.overguard, Sh = enemy.shield, H = enemy.health, t = 0, tO: number | null = null, tS: number | null = null;
  const total = O + Sh + H, coarse = !!env.coarse;
  if (!(cfg.h > 0) || total <= 0) return { ttk: Infinity, rate: 0, progress: 0 };
  while (t < maxT) {
    const dt = coarse ? clamp(0.3 + 0.2 * t, 0.3, 10) : clamp(0.1 + 0.08 * t, 0.1, 5);
    const tm = t + dt / 2, nStk = cfg.arc ? Math.max(0, (env.stack0 || 0) - Math.floor(tm / cfg.arc.dur)) : 0;
    const r = layerRates(cfg, enemy, tm, nStk, cfg.arcFlarePct || 0);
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

/* ---------- deterministic discrete-event model (final ranking) ----------
 * Every hit lands on real shot times (first shot at 0, interval 1/rate, reload gap after the rounded
 * magazine) and statuses live on the same clock: expected procs are applied at the shot instant,
 * stacks expire with their own timers (Viral, Corrosive, Cold, Puncture, Magnetic, Tau, Gas, Blast...)
 * and DoTs tick at the wiki times (Slash/Heat/Toxin at +1..+N s, Electricity/Gas at 0..N-1 s,
 * Blast detonates after its fuse). Death is returned at the exact shot or tick time. Fractional
 * expected procs keep the model deterministic while preserving per-pellet and status>100% rules. */

interface StackEntry { amt: number; exp: number; }
type StackTable = Record<string, StackEntry[]>;

const DISCRETE_CAPS: Record<string, number> = {
  Cold: 10, Viral: 10, Magnetic: 10, Corrosive: 10, Tau: 10, Gas: 10, Blast: 10, Radiation: 10, Impact: 5,
};

function stackSum(stacks: StackTable, type: string, t: number) {
  const a = stacks[type]; if (!a) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) { const e = a[i]; if (e.exp > t + 1e-12) s += e.amt; }
  return s;
}
function addStacks(stacks: StackTable, type: string, amt: number, t: number, dur: number, cap: number) {
  if (!(amt > 1e-12)) return;
  const a = stacks[type] || (stacks[type] = []);
  for (let i = a.length - 1; i >= 0; i--) if (a[i].exp <= t + 1e-12) a.splice(i, 1);
  let add = cap < Infinity ? Math.min(amt, cap) : amt;
  if (!(add > 1e-12)) return;
  if (cap < Infinity) {
    let total = 0;
    for (let i = 0; i < a.length; i++) total += a[i].amt;
    let over = total + add - cap;
    while (over > 1e-12 && a.length) {
      const e = a[0];
      if (e.amt <= over + 1e-12) { over -= e.amt; a.shift(); }
      else { e.amt -= over; over = 0; }
    }
  }
  a.push({ amt: add, exp: t + dur });
}

/* State from discrete expected stacks (same curves as the analytic stateAt, fed by real timers). */
function discreteState(cfg: any, enemy: any, stacks: StackTable, t: number, arcN: number) {
  const pMax = cfg.pMax || 5;
  const pun = stackSum(stacks, 'Puncture', t), cold = stackSum(stacks, 'Cold', t);
  const viral = stackSum(stacks, 'Viral', t), mag = stackSum(stacks, 'Magnetic', t);
  const corr = stackSum(stacks, 'Corrosive', t), heat = stackSum(stacks, 'Heat', t);
  const ePun = C.punctureCC(pun, pMax), eCold = C.coldBonus(cold);
  const vig = cfg.vigP || 0, wr = cfg.weakRate || 0;
  const ccBody = cfg.cc + ePun, ccWp = cfg.ccWp + ePun;
  const critBody = 1 + (S.ccEff(cfg, ccBody) + vig * S.hitCritProb(ccBody, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
  const critWp = 1 + (S.ccEff(cfg, ccWp) + vig * S.hitCritProb(ccWp, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
  const critE = (1 - wr) * critBody + wr * critWp;
  const critDirect = (1 - wr) * critBody + wr * cfg.wpMult * critWp;
  const viralE = C.viralMult(viral);
  const magE = C.viralMult(mag);
  const armE = enemy.armor > 0
    ? C.armorFactor(enemy.armor * (1 - C.corrStrip(corr)) * (heat > 1e-12 ? 0.5 : 1))
    : 1;
  let U = 0;
  TYPES.forEach((k) => { if (stackSum(stacks, k, t) > 1e-12) U++; });
  const frozenProb = cold >= 10 - 1e-9 ? 1 : 0;
  const outMult = (cfg.arcOutputMult || 1) * (cfg.arcFrozenMult ? 1 + (cfg.arcFrozenMult - 1) * frozenProb : 1);
  const shiverBonus = cfg.arcShiver ? cfg.arcShiver.per * cold : 0;
  const arcBonus = cfg.arc ? cfg.arc.per * arcN : shiverBonus;
  let f = 1;
  if (cfg.sumA > 0) {
    if (cfg.arcShiver && cfg.arcShiver.mult) f = ((cfg.sumA + cfg.B0 * cfg.gs * U) / cfg.sumA) * (1 + shiverBonus);
    else f = (cfg.sumA + cfg.B0 * (cfg.gs * U + arcBonus)) / cfg.sumA;
  }
  const arcDot = cfg.arcShiver
    ? (cfg.arcShiver.mult ? (1 + shiverBonus) : Math.max(0, 1 + cfg.dmgB + shiverBonus) / Math.max(1e-9, 1 + cfg.dmgB))
    : (cfg.arc ? Math.max(0, 1 + cfg.dmgB + arcBonus) / Math.max(1e-9, 1 + cfg.dmgB) : 1);
  return { critE, critDirect, viralE, magE, armE, U, coldStacks: cold, frozenProb, outMult, f, arcDot };
}

export function engageDiscrete(cfg: any, enemy: any, env: any = {}) {
  if (!cfg.arc) return discreteOnce(cfg, enemy, env);
  if (cfg.arc.weakOnly) return engageWeakPointKills(cfg, enemy, env, discreteOnce);
  return engageKillStacks(cfg, enemy, env, discreteOnce);
}

function discreteOnce(cfg: any, enemy: any, env: any = {}) {
  const maxT = env.maxT || 600;
  const total = enemy.overguard + enemy.shield + enemy.health;
  if (!(cfg.h > 0) || !(cfg.r > 0) || !(cfg.rate > 0) || !(cfg.P > 0) || total <= 0) return { ttk: Infinity, rate: 0, progress: 0 };
  let O = enemy.overguard, Sh = enemy.shield, H = enemy.health, t = 0, tO: number | null = null, tS: number | null = null;
  const interval = 1 / cfg.rate;
  const periodic = !!(cfg.mag && cfg.mag > 0 && cfg.reload != null);
  const rateOf = (ttk: number) => ttk > 0 ? 1 / ttk : 1e6;
  const arcAt = (time: number) => cfg.arc ? Math.max(0, (env.stack0 || 0) - Math.floor((time + 1e-12) / cfg.arc.dur)) : 0;
  const stacks: StackTable = {}; TYPES.forEach((k) => { stacks[k] = []; });
  const heap = new MinHeap<DiscreteEv>((a, b) => a.t - b.t);
  const pendingBlasts: DiscreteEv[] = [];

  function applyPacket(d: { o: number; s: number; hTox: number; hNon: number }, at: number) {
    if (!(d.o + d.s + d.hTox + d.hNon > 1e-15)) return false;
    let carry = 1;
    if (O > 0 && d.o > 0) {
      const ro = d.o;
      if (ro <= O) { O -= ro; carry = 0; }
      else { carry = (ro - O) / ro; O = 0; tO = at; }
    }
    if (carry > 0) {
      let hd: number;
      if (Sh > 0 && d.s > 0) {
        const rs = carry * d.s, byp = carry * d.hTox;
        if (rs <= Sh) { Sh -= rs; hd = byp; }
        else { const c2 = (rs - Sh) / rs; Sh = 0; tS = at; hd = byp + carry * c2 * d.hNon; }
      } else hd = carry * (d.hTox + d.hNon);
      if (hd >= H) { H = 0; return true; }
      H -= hd;
    }
    return false;
  }

  function addRawTo(r: any, raw: number, type: string, tru: boolean, armor: boolean, st: any) {
    if (!(raw > 0)) return;
    raw *= (1 + (cfg.arcFlarePct || 0)) * (cfg.arcSurgeMult || 1) * st.outMult;
    const m = tru ? 1 : mod(enemy, type);
    r.o += raw * st.magE * (cfg.arcFortifier ? cfg.arcFortifier.mult : 1);
    const h = raw * m * (armor ? st.armE : 1) * st.viralE;
    if (type === 'Toxin') r.hTox += h;
    else { r.s += raw * m * st.magE; r.hNon += h; }
  }
  function emptyPacket() { return { o: 0, s: 0, hTox: 0, hNon: 0 }; }
  function directPacket(st: any, weight: number) {
    const p = emptyPacket();
    TYPES.forEach((k) => {
      if (!(cfg.A[k] > 0)) return;
      addRawTo(p, weight * cfg.A[k] * st.f * st.critDirect * cfg.fm, k, false, true, st);
    });
    return p;
  }
  function dotPacket(st: any, rawSnapshot: number, type: string) {
    const p = emptyPacket();
    const d = DOT[type];
    addRawTo(p, rawSnapshot, type, type === 'Slash', d.armor, st);
    return p;
  }
  function flatProcPacket(st: any, type: string, amt: number) {
    const p = emptyPacket();
    addRawTo(p, cfg.arcFlat * cfg.fm * amt, type, false, true, st);
    return p;
  }
  function blastRaw(cfg: any, st: any, amt: number) {
    return amt * BLAST_K * cfg.modBase * (1 + (cfg.bonus.Blast || 0)) * st.critE * cfg.fm * (1 + (cfg.sdmg || 0)) * st.arcDot;
  }
  function blastPacket(st: any, rawSnapshot: number) {
    const p = emptyPacket();
    addRawTo(p, rawSnapshot, 'Blast', false, true, st);
    return p;
  }

  function applyProc(type: string, amt: number, at: number): boolean {
    if (!(amt > 1e-12)) return false;
    const stProc = discreteState(cfg, enemy, stacks, at, arcAt(at));
    const dots = DOT[type];
    let dotAmt = amt;
    if (type === 'Gas') dotAmt = Math.max(0, Math.min(amt, 10 - stackSum(stacks, 'Gas', at)));
    if (type === 'Blast') {
      const raw = blastRaw(cfg, stProc, amt);
      const fuse = S.durOf(cfg, 'Blast');
      const pending = stackSum(stacks, 'Blast', at);
      if (pending + amt >= 10 - 1e-9) {
        const stF = discreteState(cfg, enemy, stacks, at, arcAt(at));
        for (let i = 0; i < pendingBlasts.length; i++) {
          const b = pendingBlasts[i];
          if (!b.active) continue;
          b.active = false;
          if (applyPacket(blastPacket(stF, b.raw), at)) return true;
        }
        pendingBlasts.length = 0;
        stacks.Blast = [];
        if (applyPacket(blastPacket(stF, raw), at)) return true;
      } else {
        addStacks(stacks, 'Blast', amt, at, fuse, 10);
        const ev: DiscreteEv = { t: at + fuse, kind: 'blast', raw, active: true };
        pendingBlasts.push(ev);
        heap.push(ev);
      }
    } else {
      const cap = type === 'Puncture' ? (cfg.pMax || 5) : (DISCRETE_CAPS[type] ?? Infinity);
      addStacks(stacks, type, amt, at, S.durOf(cfg, type), cap);
      if (dots && dotAmt > 1e-12) {
        const rawPerProc = dots.k * cfg.modBase * (1 + (cfg.bonus[type] || 0)) * stProc.critE * cfg.fm * (1 + (cfg.sdmg || 0)) * stProc.arcDot;
        const ticks = S.ticksOf(cfg, type);
        for (let i = 0; i < ticks; i++) heap.push({ t: at + dots.delay + i, kind: 'dot', type, raw: rawPerProc * dotAmt, active: true });
      }
    }
    if (cfg.arcCryo && type === 'Puncture') addStacks(stacks, 'Cold', cfg.arcCryo.stacks * amt, at, S.durOf(cfg, 'Cold'), 10);
    if (cfg.arcFlat > 0) {
      const stFlat = discreteState(cfg, enemy, stacks, at, arcAt(at));
      if (applyPacket(flatProcPacket(stFlat, type, amt), at)) return true;
    }
    return false;
  }

  function processShot(ts: number): number | null {
    const P = cfg.P, full = Math.floor(P + 1e-9), frac = Math.max(0, P - full);
    const weights: number[] = [];
    for (let i = 0; i < full; i++) weights.push(1);
    if (frac > 1e-9) weights.push(frac);
    let encProcChance = 0;
    for (let wi = 0; wi < weights.length; wi++) {
      const weight = weights[wi];
      const st = discreteState(cfg, enemy, stacks, ts, arcAt(ts));
      if (applyPacket(directPacket(st, weight), ts)) return ts;
      const pEff = cfg.tauActive ? cfg.p * (1 + 0.1 * stackSum(stacks, 'Tau', ts)) : cfg.p;
      if (wi === 0 && cfg.arcEncumber) encProcChance = S.encumberPerShot(pEff, P, cfg.arcEncumber.chance);
      const procs: Record<string, number> = {};
      const add = (k: string, v: number) => { if (v > 1e-12) procs[k] = (procs[k] || 0) + v; };
      TYPES.forEach((k) => { add(k, weight * pEff * (cfg.w[k] || 0)); });
      const punCC = C.punctureCC(stackSum(stacks, 'Puncture', ts), cfg.pMax || 5);
      const wr = cfg.weakRate || 0;
      const pCrit = (1 - wr) * S.hitCritProb(cfg.cc + punCC, cfg.arcCrit) + wr * S.hitCritProb(cfg.ccWp + punCC, cfg.arcCrit);
      const forcedKeep: Record<string, number> = {};
      (cfg.forced || []).forEach((fp: any) => {
        if (fp.on !== 'crit') return;
        const pr = clamp(pCrit * fp.chance, 0, 1);
        forcedKeep[fp.type] = (forcedKeep[fp.type] ?? 1) * (1 - pr);
      });
      Object.keys(forcedKeep).forEach((k) => add(k, weight * (1 - forcedKeep[k])));
      if (cfg.conv && cfg.conv.from && cfg.conv.to && cfg.conv.chance > 0) {
        const mu = pEff * (cfg.w[cfg.conv.from] || 0);
        if (mu > 0) {
          const nf = Math.floor(mu), fr = mu - nf;
          const pConv = 1 - Math.pow(1 - cfg.conv.chance, nf) * (1 - fr * cfg.conv.chance);
          add(cfg.conv.to, weight * pConv);
        }
      }
      if (cfg.arcRandom && cfg.arcRandom.chance > 0) {
        const each = weight * cfg.arcRandom.chance * cfg.arcRandom.statuses / S.RANDOM_STATUS.length;
        S.RANDOM_STATUS.forEach((k) => add(k, each));
      }
      for (let k = 0; k < TYPES.length; k++) {
        const ty = TYPES[k], amt = procs[ty];
        if (!(amt > 1e-12)) continue;
        if (applyProc(ty, amt, ts)) return ts;
      }
    }
    if (cfg.arcEncumber && encProcChance > 0) {
      const each = encProcChance / S.RANDOM_STATUS.length;
      for (let i = 0; i < S.RANDOM_STATUS.length; i++) {
        if (applyProc(S.RANDOM_STATUS[i], each, ts)) return ts;
      }
    }
    return null;
  }

  function finish(ttk: number, progress: number, capped: boolean) {
    return { ttk, rate: capped ? 1 / ttk : rateOf(ttk), progress, tOverguard: tO, tShield: tS, ...(capped ? { capped: true } : {}) };
  }

  let shotsInMag = 0, nextShot = 0, guard = 0;
  while (guard++ < 1e6) {
    const top = heap.peek();
    const nextEv = top ? top.t : Infinity;
    if (nextEv <= nextShot + 1e-12) {
      const ev = heap.pop()!;
      const at = Math.max(t, ev.t);
      if (at > maxT + 1e-12) break;
      if (!ev.active) continue;
      t = at;
      const st = discreteState(cfg, enemy, stacks, at, arcAt(at));
      const pkt = ev.kind === 'blast' ? blastPacket(st, ev.raw) : dotPacket(st, ev.raw, ev.type!);
      if (ev.kind === 'blast') ev.active = false;
      if (applyPacket(pkt, at)) return finish(at, 1, false);
      continue;
    }
    if (nextShot > maxT + 1e-12) break;
    const ts = nextShot;
    t = Math.max(t, ts);
    const killed = processShot(ts);
    if (killed != null) return finish(killed, 1, false);
    shotsInMag++;
    nextShot = ts + interval;
    if (periodic && shotsInMag >= cfg.mag) { shotsInMag = 0; nextShot += cfg.reload; }
    if (nextShot <= ts) break; // guard against zero/negative interval or reload
  }
  const progress = clamp((total - (O + Sh + H)) / total, 1e-9, 1);
  const est = maxT / progress;
  return finish(est, progress, true);
}

interface DiscreteEv { t: number; kind: 'dot' | 'blast'; type?: string; raw: number; active: boolean; }
class MinHeap<T> {
  private a: T[] = [];
  private cmp: (x: T, y: T) => number;
  constructor(cmp: (x: T, y: T) => number) { this.cmp = cmp; }
  peek(): T | undefined { return this.a[0]; }
  push(v: T) {
    const a = this.a; a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(a[p], a[i]) <= 0) break;
      const tmp = a[p]; a[p] = a[i]; a[i] = tmp; i = p;
    }
  }
  pop(): T | undefined {
    const a = this.a; if (!a.length) return undefined;
    const top = a[0], last = a.pop()!;
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        let l = i * 2 + 1, r = l + 1, m = i;
        if (l < a.length && this.cmp(a[l], a[m]) < 0) m = l;
        if (r < a.length && this.cmp(a[r], a[m]) < 0) m = r;
        if (m === i) break;
        const tmp = a[m]; a[m] = a[i]; a[i] = tmp; i = m;
      }
    }
    return top;
  }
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
  const T = env.T, bins = Math.ceil(T), rand = S.rng(seed || 1), types = TYPES.filter((k) => cfg.w[k] > 0);
  const cum: number[] = []; let acc = 0;
  types.forEach((k) => { acc += cfg.w[k]; cum.push(acc); });
  const killsAt: number[][] = [], totalKills: number[] = [], ttks: number[] = [], firsts: number[] = [], procCount: Record<string, number> = {};
  types.forEach((k) => { procCount[k] = 0; });
  const capOf: Record<string, number> = { Gas: 10, Cold: 10, Viral: 10, Corrosive: 10, Blast: 10, Magnetic: 10, Tau: 10, Puncture: cfg.pMax || 5 };
  const reloadEvents: Array<{ start: number; end: number }> = [];
  const dmgPerSec = new Array(bins).fill(0);
  const statMin = { flareStacks: Infinity, gsN: Infinity, gcN: Infinity, gdN: Infinity, arcN: Infinity, enS: Infinity };
  const statMax = { flareStacks: -Infinity, gsN: -Infinity, gcN: -Infinity, gdN: -Infinity, arcN: -Infinity, enS: -Infinity };

  for (let run = 0; run < runs; run++) {
    let enS = 0, enB = 0, enLastInc = -Infinity;
    let headsUntil = -Infinity, tailsUntil = -Infinity;
    let arcN = 0, arcT = 0;
    let flareStacks = 0, flareT = 0, flareThisShot = false;
    let gsN = 0, gsT = 0;
    let gcN = 0, gcT = 0;
    let gdN = 0, gdT = 0;
    const snapStats = () => {
      if (flareStacks < statMin.flareStacks) statMin.flareStacks = flareStacks;
      if (flareStacks > statMax.flareStacks) statMax.flareStacks = flareStacks;
      if (gsN < statMin.gsN) statMin.gsN = gsN;
      if (gsN > statMax.gsN) statMax.gsN = gsN;
      if (gcN < statMin.gcN) statMin.gcN = gcN;
      if (gcN > statMax.gcN) statMax.gcN = gcN;
      if (gdN < statMin.gdN) statMin.gdN = gdN;
      if (gdN > statMax.gdN) statMax.gdN = gdN;
      if (arcN < statMin.arcN) statMin.arcN = arcN;
      if (arcN > statMax.arcN) statMax.arcN = arcN;
      if (enS < statMin.enS) statMin.enS = enS;
      if (enS > statMax.enS) statMax.enS = enS;
    };
    const arcNow = (t: number) => {
      if (!cfg.arc) return 0;
      while (arcN > 0 && t >= arcT + cfg.arc.dur) { arcN--; arcT += cfg.arc.dur; }
      return arcN;
    };
    const flareNow = (t: number) => {
      if (!cfg.arcFlare) return 0;
      if (flareStacks > 0 && t >= flareT + cfg.arcFlare.dur) { flareStacks = 0; flareT = t; }
      return flareStacks;
    };
    const gsNow = (t: number) => {
      if (!cfg.gsStacks) return 0;
      while (gsN > 0 && t >= gsT + cfg.gsDur) { gsN--; gsT += cfg.gsDur; }
      return gsN;
    };
    const gcNow = (t: number) => {
      if (!cfg.gcStacks) return 0;
      while (gcN > 0 && t >= gcT + cfg.gcDur) { gcN--; gcT += cfg.gcDur; }
      return gcN;
    };
    const gdNow = (t: number) => {
      if (!cfg.gdStacks) return 0;
      while (gdN > 0 && t >= gdT + cfg.gdDur) { gdN--; gdT += cfg.gdDur; }
      return gdN;
    };
    let stacks: Record<string, number[]> = {}, dots: any[] = [], blasts: any[] = [];
    let O = 0, Sh = 0, H = 0, spawnT = 0, ts = 0, inMag = 0;
    const kills: Array<[number, number]> = [];
    const interval = cfg.rate > 0 ? 1 / cfg.rate : Infinity;
    function spawn(t: number) {
      stacks = {}; TYPES.forEach((k) => { stacks[k] = []; });
      dots = []; blasts = []; O = enemy.overguard; Sh = enemy.shield; H = enemy.health; spawnT = t;
    }
    spawn(0);
    const cnt = (k: string, t: number) => { const a = stacks[k]; while (a.length && a[0] <= t) a.shift(); return a.length; };
    const armorAt = (t: number) => {
      return C.armorFactor(enemy.armor * (1 - C.corrStrip(cnt('Corrosive', t))) * (cnt('Heat', t) > 0 ? 0.5 : 1));
    };
    const addColdStacks = (t: number, count: number) => {
      const st = stacks.Cold;
      for (let c = 0; c < count; c++) {
        if (st.length >= 10) st.shift();
        st.push(t + S.durOf(cfg, 'Cold'));
      }
    };
    const hit = (t: number, raw: number, type: string, tru: boolean, armor: boolean, _secondRoll?: boolean) => {
      const hpBefore = O + Sh + H;
      raw *= (cfg.arcSurgeMult || 1) * (cfg.arcOutputMult || 1);
      if (cfg.arcFrozenMult && cnt('Cold', t) >= 10) raw *= cfg.arcFrozenMult;
      if (O > 0) {
        const eo = raw * C.viralMult(cnt('Magnetic', t)) * (cfg.arcFortifier ? cfg.arcFortifier.mult : 1);
        if (eo <= O) { O -= eo; if (run === 0) dmgPerSec[Math.floor(t)] += hpBefore - (O + Sh + H); return false; }
        raw *= 1 - O / eo; O = 0;
      }
      const m = tru ? 1 : mod(enemy, type);
      raw *= (cfg.arcFlare ? 1 + flareNow(t) * cfg.arcFlare.per : 1);
      if (Sh > 0 && type !== 'Toxin') {
        const es = raw * m * C.viralMult(cnt('Magnetic', t));
        if (es <= Sh) { Sh -= es; if (run === 0) dmgPerSec[Math.floor(t)] += hpBefore - (O + Sh + H); return false; }
        raw *= 1 - Sh / es; Sh = 0;
      }
      H -= raw * m * (armor ? armorAt(t) : 1) * C.viralMult(cnt('Viral', t));
      if (run === 0) dmgPerSec[Math.floor(t)] += hpBefore - (O + Sh + H);
      if (H <= 0) {
        const headshot = cfg.weakRate > 0 && rand() < cfg.weakRate;
        kills.push([spawnT, t]);
        if (cfg.arc) {
          arcNow(t);
          if (!cfg.arc.weakOnly || headshot) { arcN = Math.min(cfg.arc.max, arcN + 1); arcT = t; }
        }
        if (cfg.gsStacks) { gsN = Math.min(cfg.gsStacks, gsN + 1); gsT = t; }
        if (cfg.gdStacks) { gdN = Math.min(cfg.gdStacks, gdN + 1); gdT = t; }
        if (cfg.gcStacks && headshot) { gcN = Math.min(cfg.gcStacks, gcN + 1); gcT = t; }
        spawn(t);
        return true;
      }
      return false;
    };
    const addProc = (ty: string, t: number, critMult: number): boolean => {
      procCount[ty] = (procCount[ty] || 0) + 1;
      if (cfg.arcFlare && ty === 'Heat' && !flareThisShot) { flareStacks = Math.min(cfg.arcFlare.max, flareStacks + 1); flareT = t; flareThisShot = true; }
      const st = stacks[ty], capN = capOf[ty] || Infinity;
      if (st.length >= capN) st.shift();
      st.push(t + S.durOf(cfg, ty));
      const flareMult = cfg.arcFlare ? 1 + flareNow(t) * cfg.arcFlare.per : 1;
      const gsMult = cfg.gsStacks ? 1 + cfg.gsPer * gsNow(t) : 1;
      const arcMult = cfg.arc
        ? Math.max(0, 1 + cfg.dmgB + cfg.arc.per * arcNow(t)) / Math.max(1e-9, 1 + cfg.dmgB)
        : (cfg.arcShiver ? (cfg.arcShiver.mult
          ? 1 + cfg.arcShiver.per * cnt('Cold', t)
          : Math.max(0, 1 + cfg.dmgB + cfg.arcShiver.per * cnt('Cold', t)) / Math.max(1e-9, 1 + cfg.dmgB)) : 1);
      const dmgMult = critMult * cfg.fm * (1 + (cfg.sdmg || 0)) * arcMult * flareMult * gsMult;
      if (DOT[ty]) {
        const gasFull = ty === 'Gas' && dots.filter((x) => x.type === 'Gas').length >= 10;
        if (!gasFull) {
          const tk = S.ticksOf(cfg, ty), ticks = Math.floor(tk) + (rand() < tk - Math.floor(tk) ? 1 : 0);
          dots.push({ type: ty, t: t + DOT[ty].delay, left: ticks, dmg: DOT[ty].k * cfg.modBase * (1 + cfg.bonus[ty]) * dmgMult });
        }
      } else if (ty === 'Blast') blasts.push({ t: t + S.durOf(cfg, 'Blast'), dmg: BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * dmgMult });
      if (cfg.arcCryo && ty === 'Puncture') addColdStacks(t, cfg.arcCryo.stacks);
      // Cascadia Empowered: extra flat hit matching the proc type (no crit/damage mods; faction once).
      if (cfg.arcFlat && hit(t, cfg.arcFlat * cfg.fm, ty, false, true)) return true;
      return false;
    };
    const step = 0.1;
    for (let now = 0; now < T; now += step) {
      const end = now + step;
      let i;
      for (i = dots.length - 1; i >= 0; i--) {
        const dt = dots[i];
        if (!dt) continue;
        while (dt.left > 0 && dt.t < end) {
          const died = hit(dt.t, dt.dmg, dt.type, dt.type === 'Slash', DOT[dt.type].armor);
          if (died) break;
          dt.t += 1; dt.left--;
        }
        if (!dots.length) break;
        if (dots[i] && dots[i].left <= 0) dots.splice(i, 1);
      }
      for (let j = blasts.length - 1; j >= 0; j--) {
        if (blasts[j] && blasts[j].t < end) {
          const b = blasts.splice(j, 1)[0];
          if (hit(b.t, b.dmg, 'Blast', false, true)) break;
        }
      }
      while (ts < end && ts < T) {
        let np = Math.floor(cfg.P) + (rand() < cfg.P - Math.floor(cfg.P) ? 1 : 0);
        if (cfg.gdStacks) np = Math.floor(np * (1 + cfg.gdPer * gdNow(ts)));
        let shotCritMult = 1, shotKilled = false;
        flareThisShot = false;
        const enShotS = enS;
        let enHitThisShot = false, enBigThisShot = false;
        let shotProcs = 0, chipHeadsHits = 0, chipTailsHits = 0;
        const chipHeads = !!cfg.arcChip && headsUntil > ts;
        const chipTails = !!cfg.arcChip && tailsUntil > ts;
        for (let q = 0; q < np; q++) {
          const isWp = cfg.weakRate > 0 && rand() < cfg.weakRate;
          if (isWp) chipHeadsHits++; else chipTailsHits++;
          const pMax = cfg.pMax || 5;
          // Shotgun Chipflip replaces the average crit bonuses with real active-buff bonuses in the simulation.
          const ccBase = cfg.arcChip ? (isWp ? cfg.arcChip.baseCcWp : cfg.arcChip.baseCc) : (isWp ? cfg.ccWp : cfg.cc);
          const cmBase = cfg.arcChip ? cfg.arcChip.baseCm : cfg.cm;
          const ccTot = ccBase + (cfg.arcChip && chipHeads ? cfg.arcChip.ccPer : 0)
            + C.punctureCC(cnt('Puncture', ts), pMax) + (cfg.arcCrit ? cfg.arcCrit.bonus * enShotS : 0);
          const cmTot = cmBase + (cfg.arcChip && chipTails ? cfg.arcChip.cmPer : 0) + C.coldBonus(cnt('Cold', ts));
          let tier = Math.floor(ccTot) + (rand() < ccTot - Math.floor(ccTot) ? 1 : 0);
          // Vigilante set: a critical hit has a chance to be upgraded one tier.
          if (tier > 0 && cfg.vigP && rand() < cfg.vigP) tier += 1;
          const critMult = tier > 0 ? 1 + tier * (cmTot - 1) : 1;
          if (q === 0) shotCritMult = critMult;
          // Secondary Enervate: all pellets from one shot/tick count as one hit and share the same pre-shot stacks.
          if (cfg.arcCrit) { enHitThisShot = true; if (tier >= 2) enBigThisShot = true; }
          let f = 1;
          if (cfg.gs || cfg.arc || cfg.arcShiver) {
            let U = 0;
            if (cfg.gs) TYPES.forEach((k) => { if (cfg.w[k] > 0 && cnt(k, ts) > 0) U++; });
            if (cfg.arcShiver) {
              const sh = cfg.arcShiver.per * cnt('Cold', ts);
              f = cfg.arcShiver.mult
                ? ((cfg.sumA + cfg.B0 * cfg.gs * U) / cfg.sumA) * (1 + sh)
                : (cfg.sumA + cfg.B0 * (cfg.gs * U + sh)) / cfg.sumA;
            } else {
              const arcBonus = cfg.arc ? cfg.arc.per * arcNow(ts) : 0;
              f = (cfg.sumA + cfg.B0 * (cfg.gs * U + arcBonus)) / cfg.sumA;
            }
          }
          let killed = false;
          const gsMult = cfg.gsStacks ? 1 + cfg.gsPer * gsNow(ts) : 1;
          const gcMult = cfg.gcStacks ? 1 + cfg.gcPer * gcNow(ts) : 1;
          for (let ti = 0; ti < types.length && !killed; ti++) {
            const tk = types[ti];
            if (cfg.A[tk] > 0 && hit(ts, cfg.A[tk] * f * critMult * gcMult * gsMult * (isWp ? cfg.wpMult : 1) * cfg.fm, tk, false, true)) killed = true;
          }
          if (killed) { shotKilled = true; continue; }
          const forcedTypes: Record<string, boolean> = {};
          if (cfg.forced) cfg.forced.forEach((fp: any) => { if (fp.on === 'crit' && tier >= 1 && rand() < fp.chance) forcedTypes[fp.type] = true; });
          const pEff = cfg.tauActive ? cfg.p * (1 + 0.1 * cnt('Tau', ts)) : cfg.p;
          const nProc = Math.floor(pEff) + (rand() < pEff - Math.floor(pEff) ? 1 : 0);
          let procDead = false;
          for (let pi = 0; pi < nProc && types.length && !procDead; pi++) {
            const u = rand(); let k2 = 0; while (k2 < cum.length - 1 && u > cum[k2]) k2++;
            const ty = types[k2];
            shotProcs++;
            if (addProc(ty, ts, critMult)) procDead = true;
            if (cfg.conv && ty === cfg.conv.from && rand() < cfg.conv.chance) forcedTypes[cfg.conv.to] = true;
          }
          if (!procDead) {
            for (const ft of Object.keys(forcedTypes)) { shotProcs++; if (addProc(ft, ts, critMult)) { procDead = true; break; } }
          }
          if (!procDead && cfg.arcRandom) {
            if (rand() < cfg.arcRandom.chance) {
              for (let ri = 0; ri < cfg.arcRandom.statuses; ri++) {
                const rty = S.RANDOM_STATUS[Math.floor(rand() * S.RANDOM_STATUS.length)];
                shotProcs++;
                if (addProc(rty, ts, critMult)) { procDead = true; break; }
              }
            }
          }
          if (procDead) shotKilled = true;
        }
        // Secondary Enervate: one activation per shot/tick, reset counter grouped the same way, cap 30/s.
        if (cfg.arcCrit && enHitThisShot && ts - enLastInc >= 1 / 30 - 1e-9) {
          enS++;
          enLastInc = ts;
          if (enBigThisShot && ++enB >= cfg.arcCrit.reset) { enS = 0; enB = 0; }
        }
        // Shotgun Chipflip: buffs activate after the shot and last 5 s; both can be active together.
        if (cfg.arcChip) {
          if (chipHeadsHits >= cfg.arcChip.pellets) headsUntil = ts + cfg.arcChip.dur;
          if (chipTailsHits >= cfg.arcChip.pellets) tailsUntil = ts + cfg.arcChip.dur;
        }
        // Secondary Encumber: each status proc in the shot (including forced procs) rolls 24%, max one per shot/instant.
        if (cfg.arcEncumber && !shotKilled && shotProcs > 0) {
          const encChance = 1 - Math.pow(1 - cfg.arcEncumber.chance, shotProcs);
          if (rand() < encChance) {
            const rty = S.RANDOM_STATUS[Math.floor(rand() * S.RANDOM_STATUS.length)];
            addProc(rty, ts, shotCritMult);
          }
        }
        ts += interval;
        if (cfg.mag) {
          inMag++;
          if (inMag >= cfg.mag) {
            const reloadStart = ts;
            inMag = 0;
            ts += cfg.reload;
            if (run === 0) reloadEvents.push({ start: reloadStart, end: ts });
          }
        }
      }
      snapStats();
    }
    const cumulative = new Array(bins + 1).fill(0);
    kills.forEach((kk) => { for (let s2 = Math.ceil(kk[1]); s2 <= bins; s2++) cumulative[s2]++; });
    killsAt.push(cumulative); totalKills.push(kills.length);
    kills.forEach((kk, idx) => { ttks.push(kk[1] - kk[0]); if (idx === 0) firsts.push(kk[1] - kk[0]); });
  }
  function pctl(arr: number[], q: number) { if (!arr.length) return 0; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }
  const mean: number[] = [], p10: number[] = [], p90: number[] = [];
  for (let s3 = 0; s3 <= bins; s3++) {
    const col = killsAt.map((r) => r[s3]);
    mean.push(col.reduce((a, b) => a + b, 0) / runs); p10.push(pctl(col, 0.1)); p90.push(pctl(col, 0.9));
  }
  const avgKills = totalKills.reduce((a, b) => a + b, 0) / runs;
  const procs: Record<string, number> = {};
  types.forEach((k) => { procs[k] = procCount[k] / runs / T; });
  const changedStats: Record<string, { min: number; max: number }> = {};
  (['flareStacks', 'gsN', 'gcN', 'gdN', 'arcN', 'enS'] as const).forEach((k) => {
    if (statMax[k] > statMin[k]) changedStats[k] = { min: statMin[k], max: statMax[k] };
  });
  return { runs, T, mean, p10, p90, kills: avgKills, killsP10: pctl(totalKills, 0.1), killsP90: pctl(totalKills, 0.9),
    ttk: ttks.length ? ttks.reduce((a, b) => a + b, 0) / ttks.length : null, firstTtk: firsts.length ? firsts.reduce((a, b) => a + b, 0) / firsts.length : null,
    killedRuns: firsts.length / runs, procs, reloadEvents, dmgPerSec, changedStats };
}
