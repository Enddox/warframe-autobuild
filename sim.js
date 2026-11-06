/* Status-effect combat model for the Mod Autobuild.
 *
 * Two engines share one configuration:
 *   1. evaluate()    - analytic expected-value model. Procs arrive as a Poisson process, so the number of
 *                      active stacks of each status at time t is Poisson-distributed. Capped effects (Viral, Cold,
 *                      Corrosive, Puncture, Gas) are averaged exactly over that distribution. Fast enough to score
 *                      thousands of candidate builds.
 *   2. simulate()    - stochastic simulation of the same rules, shot by shot (crits, pellets, proc rolls, stack
 *                      lifetimes, DoT ticks). Used to verify and visualise the final build.
 *
 * Rules (WARFRAME wiki, Status Effect / Damage over Time):
 *   Slash 35%/tick, Heat/Toxin/Electricity/Gas 50%/tick, 6 ticks; Slash ignores armor; Blast 30% after 1.5 s.
 *   Viral: +100% health damage, +25% per extra stack, max +325% (10 stacks).
 *   Corrosive: -26% armor, -6% per extra stack, max -80% (8 s). Heat: -50% armor while active.
 *   Cold: +0.1 crit multiplier, +0.05 per extra stack, max +0.5 (9 stacks); 10 stacks = frozen, +1.0.
 *   Puncture: +5% crit chance per stack, max +25% (5 stacks).
 *   Status type of a proc is chosen by the share of each damage type in the weapon's modded damage.
 */
(function () {
  'use strict';
  var TYPES = ['Impact', 'Puncture', 'Slash', 'Heat', 'Cold', 'Electricity', 'Toxin', 'Blast', 'Radiation', 'Gas', 'Magnetic', 'Viral', 'Corrosive', 'Void'];
  var PHYS = ['Impact', 'Puncture', 'Slash'];
  var COMBO = { 'Cold+Heat': 'Blast', 'Electricity+Heat': 'Radiation', 'Heat+Toxin': 'Gas', 'Cold+Electricity': 'Magnetic', 'Cold+Toxin': 'Viral', 'Electricity+Toxin': 'Corrosive' };
  var DOT = {
    Slash: { k: 0.35, delay: 1, cap: Infinity, armor: false },
    Heat: { k: 0.5, delay: 1, cap: Infinity, armor: true },
    Toxin: { k: 0.5, delay: 1, cap: Infinity, armor: true },
    Electricity: { k: 0.5, delay: 0, cap: Infinity, armor: true },
    Gas: { k: 0.5, delay: 0, cap: 10, armor: true }
  };
  var DUR = { Impact: 6, Puncture: 6, Slash: 6, Heat: 6, Cold: 6, Electricity: 6, Toxin: 6, Blast: 1.5, Radiation: 12, Gas: 6, Magnetic: 6, Viral: 6, Corrosive: 8, Void: 6 };
  var BLAST_K = 0.3, BLAST_DELAY = 1.5, DOT_TICKS = 6;

  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

  /* ---------- stack effect curves ---------- */
  function coldBonus(n) { return n <= 0 ? 0 : n >= 10 ? 1.0 : 0.1 + 0.05 * (n - 1); }
  function punctureCC(n) { return 0.05 * Math.min(n, 5); }
  function viralMult(n) { return n <= 0 ? 1 : 1 + Math.min(1.0 + 0.25 * (Math.min(n, 10) - 1), 3.25); }
  function corrStrip(n) { return n <= 0 ? 0 : Math.min(0.26 + 0.06 * (Math.min(n, 10) - 1), 0.8); }
  function armorFactor(a) { return 300 / (Math.max(a, 0) + 300); }

  /* E[fn(min(N, cap))] for N ~ Poisson(mu), fn defined on 0..cap */
  function expMin(mu, cap, fn) {
    if (!(mu > 1e-12)) return fn(0);
    var pm = Math.exp(-mu), cum = 0, s = 0;
    for (var k = 0; k < cap; k++) { s += pm * fn(k); cum += pm; pm *= mu / (k + 1); }
    return s + (1 - cum) * fn(cap);
  }
  function armorExpect(A, muCorr, pHeat) {
    if (A <= 0) return 1;
    return expMin(muCorr, 10, function (n) {
      var a = A * (1 - corrStrip(n));
      return (1 - pHeat) * armorFactor(a) + pHeat * armorFactor(a * 0.5);
    });
  }

  /* ---------- preparation ---------- */
  function prepare(entry, m, slot) {
    var t = {}, sum = 0;
    TYPES.forEach(function (k) { var v = num(entry[k]); if (v > 0) { t[k] = v; sum += v; } });
    if (!sum) { t = { Impact: 1 }; sum = 1; }
    var share = {};
    Object.keys(t).forEach(function (k) { share[k] = t[k] / sum; });
    var ms0 = m.ms || 1;
    return { B0: m.baseShot / ms0, share: share, ms0: ms0, cc0: m.cc, cm0: m.cm, sc0: m.sc, rate0: m.rate,
      mag0: m.mag, reload0: m.reload, melee: slot === 'Melee' };
  }

  var PRIMARY = ['Heat', 'Cold', 'Electricity', 'Toxin'];

  /* Elemental combination (WARFRAME wiki, Damage / Mods):
   *  - Mods are read left to right, top to bottom. Elemental mods form an ordered list.
   *  - Innate primary elements of the weapon count as a "9th slot": they go after every mod.
   *  - Only the FIRST instance of each element decides its position; later instances of the same element
   *    simply add their damage to it.
   *  - The resulting ordered list of distinct elements combines in pairs: (1st+2nd), (3rd+4th). A leftover stays as is.
   * Entries are { el, amt (absolute damage), bonus (mod fraction, 0 for innate) }. */
  function elementOutcome(modEls, nativeEls) {
    var order = [], amt = {}, bon = {}, i;
    modEls.concat(nativeEls).forEach(function (x) {
      if (!(x.el in amt)) { order.push(x.el); amt[x.el] = 0; bon[x.el] = 0; }
      amt[x.el] += x.amt; bon[x.el] += x.bonus || 0;
    });
    var res = [];
    for (i = 0; i < order.length; i += 2) {
      var a = order[i], c = order[i + 1];
      if (c) res.push({ type: COMBO[[a, c].sort().join('+')] || a, parts: [a, c], amt: amt[a] + amt[c], bonus: bon[a] + bon[c] });
      else res.push({ type: a, parts: [a], amt: amt[a], bonus: bon[a] });
    }
    return res;
  }

  /* ---------- configuration: base weapon + ordered mod list -> numbers ---------- */
  function configure(base, mods, opts) {
    opts = opts || {};
    var b = { dmg: 0, sc: 0, cc: 0, cd: 0, ms: 0, fr: 0, mag: 0, rl: 0, Impact: 0, Puncture: 0, Slash: 0, gs: 0, sdmg: 0 };
    var els = [];
    mods.forEach(function (m) {
      b.dmg += m.dmg || 0; b.sc += m.sc || 0; b.cc += m.cc || 0; b.cd += m.cd || 0; b.ms += m.ms || 0; b.fr += m.fr || 0;
      b.mag += m.mag || 0; b.rl += m.rl || 0; b.Impact += m.impact || 0; b.Puncture += m.puncture || 0; b.Slash += m.slash || 0;
      b.gs += m.dmgPerStatus || 0; b.sdmg += m.sdmg || m.statusDamage || 0;
      if (m.elem) els.push({ el: m.element || 'Heat', amt: m.elem });
    });
    // Semi-Pistol Cannonade locks fire rate (cannot be modified)
    if (mods.some(function (m) { return m && m.name === 'Semi-Pistol Cannonade'; })) {
      b.fr = 0;
    }
    var A = {}, bonus = {};
    TYPES.forEach(function (k) { A[k] = 0; bonus[k] = 0; });
    var useNative = els.length > 0;          // innate elements only join the combination when mods add elements
    var nativeEls = [];
    Object.keys(base.share).forEach(function (k) {
      var native = base.B0 * base.share[k] * Math.max(0, 1 + b.dmg);
      if (useNative && PRIMARY.indexOf(k) >= 0) { nativeEls.push({ el: k, amt: native, bonus: 0 }); return; }
      var extra = PHYS.indexOf(k) >= 0 ? b[k] : 0;
      A[k] = base.B0 * base.share[k] * Math.max(0, 1 + b.dmg + extra);
    });
    nativeEls.sort(function (x, y) { return PRIMARY.indexOf(x.el) - PRIMARY.indexOf(y.el); });
    var elemResult = [];
    if (useNative) {
      elemResult = elementOutcome(els.map(function (x) { return { el: x.el, amt: base.B0 * x.amt, bonus: x.amt }; }), nativeEls);
      elemResult.forEach(function (r) { A[r.type] += r.amt; bonus[r.type] += r.bonus; });
    }
    PHYS.forEach(function (k) { bonus[k] += b[k]; });
    var sumA = 0; TYPES.forEach(function (k) { sumA += A[k]; });
    var w = {}; TYPES.forEach(function (k) { w[k] = sumA > 0 ? A[k] / sumA : 0; });

    var cc = base.cc0 * (1 + b.cc), cm = base.cm0 * (1 + b.cd), sc = base.sc0 * (1 + b.sc);
    var P = base.melee ? 1 : base.ms0 * (1 + b.ms);
    var rate = Math.max(0, base.rate0 * (1 + b.fr));
    var r = rate, mag = null, reload = null;
    if (!base.melee && opts.reload !== false && base.mag0 && rate > 0) {
      mag = Math.max(1, Math.round(base.mag0 * (1 + b.mag)));
      reload = (base.reload0 || 0) / Math.max(0.05, 1 + b.rl);
      r = mag / (mag / rate + reload);
    }
    var p = clamp(sc, 0, 1), h = r * P, lam = h * p, lamT = {};
    TYPES.forEach(function (k) { lamT[k] = lam * w[k]; });
    return { A: A, sumA: sumA, w: w, B0: base.B0, modBase: base.B0 * Math.max(0, 1 + b.dmg), bonus: bonus, gs: b.gs, sdmg: b.sdmg,
      cc: cc, cm: cm, sc: sc, p: p, P: P, rate: rate, r: r, mag: mag, reload: reload, h: h, lam: lam, lamT: lamT,
      baseCritEff: 1 + cc * (cm - 1), ms: P, mods: mods, elemResult: elemResult };
  }

  /* ---------- analytic engine ---------- */
  function stateAt(cfg, env, t) {
    var L = cfg.lamT, A = env.armor;
    var muPun = L.Puncture * Math.min(t, DUR.Puncture), muCold = L.Cold * Math.min(t, DUR.Cold);
    var muViral = L.Viral * Math.min(t, DUR.Viral), muCorr = L.Corrosive * Math.min(t, DUR.Corrosive);
    var pHeat = 1 - Math.exp(-L.Heat * Math.min(t, DUR.Heat));
    var ePun = expMin(muPun, 5, punctureCC), eCold = expMin(muCold, 10, coldBonus);
    var critE = 1 + (cfg.cc + ePun) * (cfg.cm - 1 + eCold);
    var viralE = expMin(muViral, 10, viralMult);
    var armE = armorExpect(A, muCorr, pHeat);
    var U = 0;
    if (cfg.gs) TYPES.forEach(function (k) { if (L[k] > 0) U += 1 - Math.exp(-L[k] * Math.min(t, DUR[k])); });
    return { critE: critE, viralE: viralE, armE: armE, U: U, ePun: ePun, eCold: eCold, pHeat: pHeat,
      eCorr: expMin(muCorr, 10, corrStrip) };
  }
  function dpsAt(cfg, env, t, out) {
    var s = stateAt(cfg, env, t), L = cfg.lamT;
    var sumAt = cfg.sumA + cfg.B0 * cfg.gs * s.U;
    var direct = cfg.h * sumAt * s.critE * s.armE * s.viralE, dot = 0, perType = out ? {} : null;
    Object.keys(DOT).forEach(function (k) {
      var d = DOT[k];
      if (!(L[k] > 0)) return;
      var win = clamp(t - d.delay, 0, DOT_TICKS);
      var stacks = d.cap === Infinity ? L[k] * win : expMin(L[k] * win, d.cap, function (n) { return n; });
      var v = d.k * cfg.modBase * (1 + cfg.bonus[k]) * s.critE * s.viralE * (d.armor ? s.armE : 1) * stacks;
      dot += v;
      if (out) perType[k] = { dps: v, stacks: d.cap === Infinity ? L[k] * Math.min(t, DUR[k]) : expMin(L[k] * Math.min(t, DUR[k]), d.cap, function (n) { return n; }) };
    });
    if (L.Blast > 0 && t >= BLAST_DELAY) {
      var bv = L.Blast * BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * s.critE * s.armE * s.viralE;
      dot += bv; if (out) perType.Blast = { dps: bv, stacks: L.Blast * DUR.Blast };
    }
    if (cfg.sdmg) dot *= (1 + cfg.sdmg);
    if (out && perType) {
      Object.keys(perType).forEach(function (k) { perType[k].dps *= (1 + (cfg.sdmg || 0)); });
    }
    if (out) { out.perType = perType; out.state = s; }
    return { direct: direct, dot: dot };
  }
  function evaluate(cfg, env) {
    var T = env.T, n = env.steps || 24, dt = T / n, d = 0, o = 0;
    for (var i = 0; i < n; i++) { var v = dpsAt(cfg, env, (i + 0.5) * dt); d += v.direct; o += v.dot; }
    var res = { direct: d / n, dot: o / n, dps: (d + o) / n, procs: cfg.lam, critDirect: cfg.baseCritEff };
    if (env.detail) {
      var ss = {}, big = 1e6, sv = dpsAt(cfg, env, big, ss);
      res.steady = { direct: sv.direct, dot: sv.dot, dps: sv.direct + sv.dot, perType: ss.perType, state: ss.state };
    }
    return res;
  }

  /* expected DPS at the middle of each second, for charts */
  function profile(cfg, env, seconds) {
    var out = [];
    for (var i = 0; i < seconds; i++) { var v = dpsAt(cfg, env, i + 0.5); out.push(v.direct + v.dot); }
    return out;
  }

  /* every distinct way the elemental mods can combine (all slot orders, de-duplicated by outcome) */
  function orderings(mods, base) {
    var E = mods.filter(function (m) { return m.elem; }), N = mods.filter(function (m) { return !m.elem; }), k = E.length;
    if (k < 2) return [mods];
    var nat = base ? PRIMARY.filter(function (x) { return base.share[x] > 0; }).map(function (x) { return { el: x, amt: 1, bonus: 0 }; }) : [];
    var seen = {}, res = [];
    (function perm(arr, rest) {
      if (!rest.length) {
        var out = elementOutcome(arr.map(function (m) { return { el: m.element || 'Heat', amt: 1, bonus: m.elem }; }), nat);
        var sig = out.map(function (r) { return r.type + ':' + r.bonus.toFixed(4); }).sort().join('|');
        if (!seen[sig]) { seen[sig] = 1; res.push(N.concat(arr)); }
        return;
      }
      for (var i = 0; i < rest.length; i++) perm(arr.concat(rest[i]), rest.slice(0, i).concat(rest.slice(i + 1)));
    })([], E);
    return res;
  }
  function scoreOf(ev, goal) { return goal === 'crit' ? [ev.critDirect, ev.dps] : goal === 'status' ? [ev.procs, ev.dps] : [ev.dps]; }
  function better(a, b) {
    for (var i = 0; i < a.length; i++) {
      var tol = 1e-9 * Math.max(1, Math.abs(a[i]), Math.abs(b[i]));
      if (a[i] > b[i] + tol) return true;
      if (a[i] < b[i] - tol) return false;
    }
    return false;
  }
  /* best elemental pairing for a mod set */
  function evaluateBuild(base, mods, env, goal, opts) {
    var best = null;
    orderings(mods, base).forEach(function (ord) {
      var cfg = configure(base, ord, opts), ev = evaluate(cfg, env), sc = scoreOf(ev, goal);
      if (!best || better(sc, best.score)) best = { cfg: cfg, ev: ev, score: sc, mods: ord };
    });
    return best;
  }

  /* ---------- stochastic simulation ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function simulate(cfg, env, runs, seed) {
    var T = env.T, bins = Math.ceil(T), rand = rng(seed || 1), types = TYPES.filter(function (k) { return cfg.w[k] > 0; });
    var cum = [], acc = 0;
    types.forEach(function (k) { acc += cfg.w[k]; cum.push(acc); });
    var perSec = [], totals = [], procCount = {}, stackSum = {};
    types.forEach(function (k) { procCount[k] = 0; stackSum[k] = 0; });
    var sampleN = 0;
    for (var run = 0; run < runs; run++) {
      var sec = new Array(bins).fill(0), stacks = {}, dots = [], blasts = [];
      TYPES.forEach(function (k) { stacks[k] = []; });
      var ts = 0, inMag = 0, interval = cfg.rate > 0 ? 1 / cfg.rate : Infinity;
      var cnt = function (k, t) { var a = stacks[k]; while (a.length && a[0] <= t) a.shift(); return a.length; };
      var armorAt = function (t) {
        var a = env.armor * (1 - corrStrip(cnt('Corrosive', t))) * (cnt('Heat', t) > 0 ? 0.5 : 1);
        return armorFactor(a);
      };
      var addDmg = function (t, d) { if (t < T) sec[Math.floor(t)] += d; };
      var step = 0.1;
      for (var now = 0; now < T; now += step) {
        var end = now + step;
        // DoT ticks and delayed blasts
        for (var i = dots.length - 1; i >= 0; i--) {
          var dt = dots[i];
          while (dt.left > 0 && dt.t < end) {
            addDmg(dt.t, dt.dmg * viralMult(cnt('Viral', dt.t)) * (DOT[dt.type].armor ? armorAt(dt.t) : 1));
            dt.t += 1; dt.left--;
          }
          if (dt.left <= 0) dots.splice(i, 1);
        }
        for (var j = blasts.length - 1; j >= 0; j--) {
          if (blasts[j].t < end) { addDmg(blasts[j].t, blasts[j].dmg * armorAt(blasts[j].t) * viralMult(cnt('Viral', blasts[j].t))); blasts.splice(j, 1); }
        }
        // shots
        while (ts < end && ts < T) {
          var np = Math.floor(cfg.P) + (rand() < cfg.P - Math.floor(cfg.P) ? 1 : 0);
          for (var q = 0; q < np; q++) {
            var ccTot = cfg.cc + punctureCC(cnt('Puncture', ts)), cmTot = cfg.cm + coldBonus(cnt('Cold', ts));
            var tier = Math.floor(ccTot) + (rand() < ccTot - Math.floor(ccTot) ? 1 : 0);
            var critMult = tier > 0 ? 1 + tier * (cmTot - 1) : 1;
            var sumAt = cfg.sumA;
            if (cfg.gs) { var U = 0; TYPES.forEach(function (k) { if (cfg.w[k] > 0 && cnt(k, ts) > 0) U++; }); sumAt += cfg.B0 * cfg.gs * U; }
            addDmg(ts, sumAt * critMult * armorAt(ts) * viralMult(cnt('Viral', ts)));
            if (rand() < cfg.p && types.length) {
              var u = rand(), ti = 0; while (ti < cum.length - 1 && u > cum[ti]) ti++;
              var ty = types[ti]; procCount[ty]++;
              var st = stacks[ty], capN = ty === 'Gas' ? 10 : (ty === 'Cold' || ty === 'Viral' || ty === 'Corrosive' || ty === 'Blast') ? 10 : ty === 'Puncture' ? 5 : Infinity;
              if (st.length >= capN) st.shift();
              st.push(ts + DUR[ty]);
              if (DOT[ty]) {
                var gasFull = ty === 'Gas' && dots.filter(function (x) { return x.type === 'Gas'; }).length >= 10;
                if (!gasFull) dots.push({ type: ty, t: ts + DOT[ty].delay, left: DOT_TICKS, dmg: DOT[ty].k * cfg.modBase * (1 + cfg.bonus[ty]) * critMult });
              } else if (ty === 'Blast') blasts.push({ t: ts + BLAST_DELAY, dmg: BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * critMult });
            }
          }
          ts += interval;
          if (cfg.mag) { inMag++; if (inMag >= cfg.mag) { inMag = 0; ts += cfg.reload; } }
        }
        if (run < 20 && Math.abs(now - Math.round(now)) < 1e-6 && Math.round(now) % 2 === 0) {
          types.forEach(function (k) { stackSum[k] += cnt(k, now); }); sampleN++;
        }
      }
      perSec.push(sec);
      totals.push(sec.reduce(function (a, b) { return a + b; }, 0));
    }
    function pctl(arr, q) { var s = arr.slice().sort(function (a, b) { return a - b; }); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }
    var mean = [], p10 = [], p90 = [];
    for (var s2 = 0; s2 < bins; s2++) {
      var col = perSec.map(function (r) { return r[s2]; });
      mean.push(col.reduce(function (a, b) { return a + b; }, 0) / runs); p10.push(pctl(col, 0.1)); p90.push(pctl(col, 0.9));
    }
    var tot = totals.reduce(function (a, b) { return a + b; }, 0) / runs;
    var sd = Math.sqrt(totals.reduce(function (a, b) { return a + (b - tot) * (b - tot); }, 0) / runs);
    var procs = {}, stk = {};
    types.forEach(function (k) { procs[k] = procCount[k] / runs / T; stk[k] = sampleN ? stackSum[k] / sampleN : 0; });
    return { runs: runs, T: T, mean: mean, p10: p10, p90: p90, total: tot, sd: sd, dps: tot / T,
      totalP10: pctl(totals, 0.1), totalP90: pctl(totals, 0.9), procs: procs, stacks: stk };
  }

  window.WFSim = { expMin: expMin, armorExpect: armorExpect, clamp: clamp, rng: rng, DOT_TICKS: DOT_TICKS, BLAST_K: BLAST_K, BLAST_DELAY: BLAST_DELAY, elementOutcome: elementOutcome, TYPES: TYPES, DOT: DOT, DUR: DUR, prepare: prepare, configure: configure, evaluate: evaluate, evaluateBuild: evaluateBuild,
    simulate: simulate, profile: profile, scoreOf: scoreOf, better: better, orderings: orderings,
    curves: { coldBonus: coldBonus, punctureCC: punctureCC, viralMult: viralMult, corrStrip: corrStrip, armorFactor: armorFactor } };
})();
