/* Fight against a concrete enemy: Overguard -> Shield -> Health, with faction damage modifiers, armor and status effects.
 *
 *  engage()    analytic expected-value model (fast, used to rank builds).
 *  fightSim()  stochastic shot-by-shot simulation with respawning enemy.
 *
 * Ported from vanilla fight.js; numeric behaviour is kept identical.
 */
import * as S from './sim';

const TYPES = S.TYPES, DOT = S.DOT, C = S.curves, expMin = S.expMin;
const BLAST_K = S.BLAST_K, BLAST_DELAY = S.BLAST_DELAY, armorExpect = S.armorExpect, clamp = S.clamp;
const MAGNETIC_CAP = 10;

function mod(enemy: any, type: string) { const m = enemy.mods[type]; return m === undefined ? 1 : m; }

function stateAt(cfg: any, enemy: any, t: number) {
  const L = S.ratesAt(cfg, t), pMax = cfg.pMax || 5;
  const ePun = expMin(L.Puncture * Math.min(t, S.durOf(cfg, 'Puncture')), pMax, (n) => C.punctureCC(n, pMax));
  const eCold = expMin(L.Cold * Math.min(t, S.durOf(cfg, 'Cold')), 10, C.coldBonus);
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
  return { critE, critDirect, viralE, magE, armE, U };
}

/* damage rates onto each layer (in that layer's HP) for a given time since spawn */
export function layerRates(cfg: any, enemy: any, t: number, n?: number, flarePct?: number) {
  n = n || 0;
  flarePct = flarePct || 0;
  const st = stateAt(cfg, enemy, t), L = S.ratesAt(cfg, t), r = { o: 0, s: 0, hTox: 0, hNon: 0 };
  const f = cfg.sumA > 0 ? (cfg.sumA + cfg.B0 * (cfg.gs * st.U + (cfg.arc ? cfg.arc.per * n : 0))) / cfg.sumA : 1;
  // the arcane's damage is additive with damage mods, so it also raises the base damage of status procs
  const arcDot = cfg.arc ? Math.max(0, 1 + cfg.dmgB + cfg.arc.per * n) / Math.max(1e-9, 1 + cfg.dmgB) : 1;
  function add(raw: number, type: string, tru: boolean, armor: boolean) {
    if (!(raw > 0)) return;
    raw *= (1 + (flarePct || 0));
    const m = tru ? 1 : mod(enemy, type);
    r.o += raw * st.magE;
    const h = raw * m * (armor ? st.armE : 1) * st.viralE;
    if (type === 'Toxin') r.hTox += h;
    else { r.s += raw * m * st.magE; r.hNon += h; }
  }
  TYPES.forEach((k) => { if (cfg.A[k] > 0) add(cfg.h * cfg.A[k] * f * st.critDirect * cfg.fm, k, false, true); });
  Object.keys(DOT).forEach((k) => {
    if (!(L[k] > 0)) return;
    const d = DOT[k], win = clamp(t - d.delay, 0, S.ticksOf(cfg, k));
    const stacks = d.cap === Infinity ? L[k] * win : expMin(L[k] * win, d.cap, (n) => n);
    add(d.k * cfg.modBase * (1 + cfg.bonus[k]) * st.critE * stacks * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, k, k === 'Slash', d.armor);
  });
  if (L.Blast > 0 && t >= BLAST_DELAY) add(L.Blast * BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * st.critE * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, 'Blast', false, true);
  return r;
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
      hd += (cfg.arcFlatDps || 0) * dt;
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

/* With a kill-stack arcane the damage depends on how recently you killed, and kills depend on damage. */
function stackAverage(s0: number, ttk: number, dur: number) {
  let area = 0;
  for (let j = 0; j < s0; j++) { const span = Math.max(0, Math.min(dur, ttk - j * dur)); area += (s0 - j) * span; }
  return ttk > 0 ? area / ttk : s0;
}
export function engage(cfg: any, enemy: any, env: any = {}) {
  if (!cfg.arc) return engageOnce(cfg, enemy, env);
  const memo: Record<number, any> = {};
  function one(s0: number) { if (!memo[s0]) memo[s0] = engageOnce(cfg, enemy, Object.assign({}, env, { stack0: s0 })); return memo[s0]; }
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

/* all configurations a mod list can produce, scored for a goal */
export function scoreOf(cfg: any, ev: any, goal: string) {
  return goal === 'crit' ? [cfg.baseCritEff, ev.rate] : goal === 'status' ? [cfg.lam, ev.rate] : [ev.rate];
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
    let enS = 0, enB = 0;
    let arcN = 0, arcT = 0;
    let flareStacks = 0, flareT = 0;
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
    const hit = (t: number, raw: number, type: string, tru: boolean, armor: boolean, _secondRoll?: boolean) => {
      const hpBefore = O + Sh + H;
      if (O > 0) {
        const eo = raw * C.viralMult(cnt('Magnetic', t));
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
        if (cfg.arc) { arcNow(t); arcN = Math.min(cfg.arc.max, arcN + 1); arcT = t; }
        if (cfg.gsStacks) { gsN = Math.min(cfg.gsStacks, gsN + 1); gsT = t; }
        if (cfg.gdStacks) { gdN = Math.min(cfg.gdStacks, gdN + 1); gdT = t; }
        if (cfg.gcStacks && headshot) { gcN = Math.min(cfg.gcStacks, gcN + 1); gcT = t; }
        spawn(t);
        return true;
      }
      return false;
    };
    const addProc = (ty: string, t: number, critMult: number) => {
      procCount[ty] = (procCount[ty] || 0) + 1;
      if (cfg.arcFlare && ty === 'Heat') { flareStacks = Math.min(cfg.arcFlare.max, flareStacks + 1); flareT = t; }
      const st = stacks[ty], capN = capOf[ty] || Infinity;
      if (st.length >= capN) st.shift();
      st.push(t + S.durOf(cfg, ty));
      const flareMult = cfg.arcFlare ? 1 + flareNow(t) * cfg.arcFlare.per : 1;
      const gsMult = cfg.gsStacks ? 1 + cfg.gsPer * gsNow(t) : 1;
      const dmgMult = critMult * cfg.fm * (1 + (cfg.sdmg || 0)) * (cfg.arc ? Math.max(0, 1 + cfg.dmgB + cfg.arc.per * arcNow(t)) / Math.max(1e-9, 1 + cfg.dmgB) : 1) * flareMult * gsMult;
      if (DOT[ty]) {
        const gasFull = ty === 'Gas' && dots.filter((x) => x.type === 'Gas').length >= 10;
        if (!gasFull) {
          const tk = S.ticksOf(cfg, ty), ticks = Math.floor(tk) + (rand() < tk - Math.floor(tk) ? 1 : 0);
          dots.push({ type: ty, t: t + DOT[ty].delay, left: ticks, dmg: DOT[ty].k * cfg.modBase * (1 + cfg.bonus[ty]) * dmgMult });
        }
      } else if (ty === 'Blast') blasts.push({ t: t + BLAST_DELAY, dmg: BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * dmgMult });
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
        for (let q = 0; q < np; q++) {
          const isWp = cfg.weakRate > 0 && rand() < cfg.weakRate;
          const pMax = cfg.pMax || 5;
          const ccTot = (isWp ? cfg.ccWp : cfg.cc) + C.punctureCC(cnt('Puncture', ts), pMax) + (cfg.arcCrit ? cfg.arcCrit.bonus * enS : 0), cmTot = cfg.cm + C.coldBonus(cnt('Cold', ts));
          let tier = Math.floor(ccTot) + (rand() < ccTot - Math.floor(ccTot) ? 1 : 0);
          // Vigilante set: a critical hit has a chance to be upgraded one tier.
          if (tier > 0 && cfg.vigP && rand() < cfg.vigP) tier += 1;
          const critMult = tier > 0 ? 1 + tier * (cmTot - 1) : 1;
          if (cfg.arcCrit) { enS++; if (tier >= 2 && ++enB >= cfg.arcCrit.reset) { enS = 0; enB = 0; } }
          let f = 1;
          if (cfg.gs || cfg.arc) {
            let U = 0;
            if (cfg.gs) TYPES.forEach((k) => { if (cfg.w[k] > 0 && cnt(k, ts) > 0) U++; });
            f = (cfg.sumA + cfg.B0 * (cfg.gs * U + (cfg.arc ? cfg.arc.per * arcNow(ts) : 0))) / cfg.sumA;
          }
          let killed = false;
          const gsMult = cfg.gsStacks ? 1 + cfg.gsPer * gsNow(ts) : 1;
          const gcMult = cfg.gcStacks ? 1 + cfg.gcPer * gcNow(ts) : 1;
          for (let ti = 0; ti < types.length && !killed; ti++) {
            const tk = types[ti];
            if (cfg.A[tk] > 0 && hit(ts, cfg.A[tk] * f * critMult * gcMult * gsMult * (isWp ? cfg.wpMult : 1) * cfg.fm, tk, false, true)) killed = true;
          }
          if (killed) continue;
          const forcedTypes: Record<string, boolean> = {};
          if (cfg.forced) cfg.forced.forEach((fp: any) => { if (fp.on === 'crit' && tier >= 1 && rand() < fp.chance) forcedTypes[fp.type] = true; });
          const pEff = cfg.tauActive ? cfg.p * (1 + 0.1 * cnt('Tau', ts)) : cfg.p;
          const nProc = Math.floor(pEff) + (rand() < pEff - Math.floor(pEff) ? 1 : 0);
          for (let pi = 0; pi < nProc && types.length; pi++) {
            const u = rand(); let k2 = 0; while (k2 < cum.length - 1 && u > cum[k2]) k2++;
            const ty = types[k2];
            addProc(ty, ts, critMult);
            if (cfg.conv && ty === cfg.conv.from && rand() < cfg.conv.chance) forcedTypes[cfg.conv.to] = true;
          }
          Object.keys(forcedTypes).forEach((ft) => { addProc(ft, ts, critMult); });
          if (cfg.arcRandom) {
            if (rand() < cfg.arcRandom.chance) {
              for (let ri = 0; ri < cfg.arcRandom.statuses; ri++) {
                const rty = S.RANDOM_STATUS[Math.floor(rand() * S.RANDOM_STATUS.length)];
                addProc(rty, ts, critMult);
              }
            }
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
