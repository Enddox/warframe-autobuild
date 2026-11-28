/* Fight against a concrete enemy: Overguard → Shield → Health, with faction damage modifiers, armor, and status effects.
 *
 *  engage()    analytic expected-value model (fast, used to rank builds). Statuses are Poisson-distributed stacks on the enemy,
 *              so their effects depend on time since the enemy spawned.
 *  fightSim()  stochastic shot-by-shot simulation. When the enemy dies it respawns at once with fresh stacks, and the run keeps going
 *              until the fight length is up, counting kills.
 *
 *  Layer rules (WARFRAME Wiki, Update 36+):
 *   - Overguard is the outer layer: no armor, no faction modifiers. Toxin does NOT bypass it.
 *   - Shields: armor does not apply. Toxin bypasses shields and goes straight to health. Magnetic amplifies damage to shields and Overguard
 *     (+100%, +25% per extra stack, max +325%).
 *   - Health: armor (damage reduction = 90% x armor / 2700, armor capped at 2700) and Viral apply. Slash status damage ignores armor and faction modifiers.
 *   - Faction modifiers are per damage type (±50%), taken from data/enemies.js.
 *  Not modelled: shield gate, shield regeneration, area effects, headshots.
 */
(function () {
  'use strict';
  var S = window.WFSim, TYPES = S.TYPES, DOT = S.DOT, DUR = S.DUR, C = S.curves, expMin = S.expMin;
  var BLAST_K = S.BLAST_K, BLAST_DELAY = S.BLAST_DELAY, DOT_TICKS = S.DOT_TICKS, armorExpect = S.armorExpect, clamp = S.clamp;
  var MAGNETIC_CAP = 10;

  function mod(enemy, type) { var m = enemy.mods[type]; return m === undefined ? 1 : m; }

  function stateAt(cfg, enemy, t) {
    var L = cfg.lamT;
    var ePun = expMin(L.Puncture * Math.min(t, S.durOf(cfg, 'Puncture')), 5, C.punctureCC);
    var eCold = expMin(L.Cold * Math.min(t, S.durOf(cfg, 'Cold')), 10, C.coldBonus);
    var vig = cfg.vigP || 0;
    var ccBody = cfg.cc + ePun, ccWp = cfg.ccWp + ePun;
    var critBody = 1 + (S.ccEff(cfg, ccBody) + vig * S.hitCritProb(ccBody, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
    var critWp = 1 + (S.ccEff(cfg, ccWp) + vig * S.hitCritProb(ccWp, cfg.arcCrit)) * (cfg.cm - 1 + eCold);
    var r = cfg.weakRate || 0;
    var critE = (1 - r) * critBody + r * critWp;                 // crit effect on a status proc's damage
    var critDirect = (1 - r) * critBody + r * cfg.wpMult * critWp; // direct hits: weak point hits also multiply damage
    var viralE = expMin(L.Viral * Math.min(t, S.durOf(cfg, 'Viral')), 10, C.viralMult);
    var magE = expMin(L.Magnetic * Math.min(t, S.durOf(cfg, 'Magnetic')), MAGNETIC_CAP, C.viralMult);   // Disrupt uses the same +100% / +25% / max +325% curve
    var armE = armorExpect(enemy.armor, L.Corrosive * Math.min(t, S.durOf(cfg, 'Corrosive')), 1 - Math.exp(-L.Heat * Math.min(t, S.durOf(cfg, 'Heat'))));
    var U = 0;
    if (cfg.gs) TYPES.forEach(function (k) { if (L[k] > 0) U += 1 - Math.exp(-L[k] * Math.min(t, S.durOf(cfg, k))); });
    return { critE: critE, critDirect: critDirect, viralE: viralE, magE: magE, armE: armE, U: U };
  }

  /* damage rates onto each layer (in that layer's HP) for a given time since spawn */
  function layerRates(cfg, enemy, t, n, flarePct) {
    n = n || 0;                                   // arcane kill stacks active at this time
    flarePct = flarePct || 0;                     // Cascadia Flare: bonus damage multiplier from Heat stacks
    var st = stateAt(cfg, enemy, t), L = cfg.lamT, r = { o: 0, s: 0, hTox: 0, hNon: 0 };
    var f = cfg.sumA > 0 ? (cfg.sumA + cfg.B0 * (cfg.gs * st.U + (cfg.arc ? cfg.arc.per * n : 0))) / cfg.sumA : 1;
    // the arcane's damage is additive with damage mods, so it also raises the base damage of status procs
    var arcDot = cfg.arc ? Math.max(0, 1 + cfg.dmgB + cfg.arc.per * n) / Math.max(1e-9, 1 + cfg.dmgB) : 1;
    function add(raw, type, tru, armor) {
      if (!(raw > 0)) return;
      raw *= (1 + flarePct);
      var m = tru ? 1 : mod(enemy, type);
      r.o += raw * st.magE;
      var h = raw * m * (armor ? st.armE : 1) * st.viralE;
      if (type === 'Toxin') r.hTox += h;
      else { r.s += raw * m * st.magE; r.hNon += h; }
    }
    TYPES.forEach(function (k) { if (cfg.A[k] > 0) add(cfg.h * cfg.A[k] * f * st.critDirect * cfg.fm, k, false, true); });
    Object.keys(DOT).forEach(function (k) {
      if (!(L[k] > 0)) return;
      var d = DOT[k], win = clamp(t - d.delay, 0, S.ticksOf(cfg, k));
      var stacks = d.cap === Infinity ? L[k] * win : expMin(L[k] * win, d.cap, function (n) { return n; });
      add(d.k * cfg.modBase * (1 + cfg.bonus[k]) * st.critE * stacks * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, k, k === 'Slash', d.armor);
    });
    if (L.Blast > 0 && t >= BLAST_DELAY) add(L.Blast * BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * st.critE * cfg.fm * (1 + (cfg.sdmg || 0)) * arcDot, 'Blast', false, true);
    return r;
  }

  /* time to kill one freshly spawned enemy */
  function engageOnce(cfg, enemy, env) {
    env = env || {};
    var maxT = env.maxT || 600, O = enemy.overguard, Sh = enemy.shield, H = enemy.health, t = 0, tO = null, tS = null;
    var total = O + Sh + H, coarse = !!env.coarse;
    if (!(cfg.h > 0) || total <= 0) return { ttk: Infinity, rate: 0, progress: 0 };
    while (t < maxT) {
      var dt = coarse ? clamp(0.3 + 0.2 * t, 0.3, 10) : clamp(0.1 + 0.08 * t, 0.1, 5);
      var tm = t + dt / 2, nStk = cfg.arc ? Math.max(0, (env.stack0 || 0) - Math.floor(tm / cfg.arc.dur)) : 0;
      var r = layerRates(cfg, enemy, tm, nStk, cfg.arcFlarePct || 0), carry = 1;
      if (O > 0) {
        var ro = r.o * dt;
        if (ro <= O) { O -= ro; carry = 0; } else { carry = (ro - O) / ro; O = 0; tO = t + dt * (1 - carry); }
      }
      if (carry > 0) {
        var hd;
        if (Sh > 0) {
          var rs = carry * r.s * dt, byp = carry * r.hTox * dt;
          if (rs <= Sh) { Sh -= rs; hd = byp; }
          else { var c2 = (rs - Sh) / rs; Sh = 0; tS = t + dt; hd = byp + carry * c2 * r.hNon * dt; }
        } else hd = carry * (r.hTox + r.hNon) * dt;
        hd += (cfg.arcFlatDps || 0) * dt;
         if (hd >= H) {
          var ttk = t + dt * (H / hd);
          return { ttk: ttk, rate: 1 / ttk, progress: 1, tOverguard: tO, tShield: tS };
        }
        H -= hd;
      }
      t += dt;
    }
    var progress = clamp((total - (O + Sh + H)) / total, 1e-9, 1);
    var est = maxT / progress;
    return { ttk: est, rate: 1 / est, progress: progress, capped: true, tOverguard: tO, tShield: tS };
  }

  /* With a kill-stack arcane the damage depends on how recently you killed, and kills depend on damage. Fight the enemy again and again:
   * the stacks left after one kill (minus one per 'dur' seconds of the fight, plus one for the kill) are the stacks at the start of the next.
   * The steady state is read from the last kills of that sequence. */
  function stackAverage(s0, ttk, dur) {
    var area = 0;
    for (var j = 0; j < s0; j++) { var span = Math.max(0, Math.min(dur, ttk - j * dur)); area += (s0 - j) * span; }
    return ttk > 0 ? area / ttk : s0;
  }
  function engage(cfg, enemy, env) {
    if (!cfg.arc) return engageOnce(cfg, enemy, env);
    var memo = {};
    function one(s0) { if (!memo[s0]) memo[s0] = engageOnce(cfg, enemy, Object.assign({}, env, { stack0: s0 })); return memo[s0]; }
    var s = 0, hist = [];
    for (var k = 0; k < 40; k++) {
      var r = one(s);
      hist.push({ s: s, ttk: r.ttk });
      if (!isFinite(r.ttk)) break;
      s = Math.min(cfg.arc.max, Math.max(0, s - Math.floor(r.ttk / cfg.arc.dur)) + 1);
    }
    var tail = hist.slice(-Math.min(20, hist.length)), total = 0;
    tail.forEach(function (h) { total += h.ttk; });
    var ttk = total / tail.length, last = tail[tail.length - 1], res = Object.assign({}, one(last.s));
    var avgStart = 0, avgDuring = 0;
    tail.forEach(function (h) { avgStart += h.s / tail.length; avgDuring += stackAverage(h.s, h.ttk, cfg.arc.dur) / tail.length; });
    res.ttk = ttk; res.rate = isFinite(ttk) && ttk > 0 ? 1 / ttk : 0;
    res.arcStart = avgStart; res.arcAvg = avgDuring;
    return res;
  }

  /* all configurations a mod list can produce, scored for a goal */
  function scoreOf(cfg, ev, goal) {
    return goal === 'crit' ? [cfg.baseCritEff, ev.rate] : goal === 'status' ? [cfg.lam, ev.rate] : [ev.rate];
  }
  function evaluateBuild(base, mods, enemy, env, goal, opts) {
    var best = null;
    var o2 = Object.assign({}, opts, { faction: enemy.bonusGroup, weakMult: enemy.weakMult });
    S.orderings(mods, base).forEach(function (ord) {
      var cfg = S.configure(base, ord, o2), ev = engage(cfg, enemy, env), sc = scoreOf(cfg, ev, goal);
      if (!best || S.better(sc, best.score)) best = { cfg: cfg, ev: ev, score: sc, mods: ord };
    });
    return best;
  }

  /* ---------- stochastic fight with respawning enemy ---------- */
  function fightSim(cfg, enemy, env, runs, seed) {
    var T = env.T, bins = Math.ceil(T), rand = S.rng(seed || 1), types = TYPES.filter(function (k) { return cfg.w[k] > 0; });
    var cum = [], acc = 0;
    types.forEach(function (k) { acc += cfg.w[k]; cum.push(acc); });
    var killsAt = [], totalKills = [], ttks = [], firsts = [], procCount = {};
    types.forEach(function (k) { procCount[k] = 0; });
    var capOf = { Gas: 10, Cold: 10, Viral: 10, Corrosive: 10, Blast: 10, Magnetic: 10, Puncture: 5 };
    var reloadEvents = [];   // {start, end} times of reloads, tracked from run 0
    var dmgPerSec = new Array(bins).fill(0);   // real damage per second, tracked from run 0
    var statMin = { flareStacks: Infinity, gsN: Infinity, gcN: Infinity, gdN: Infinity, arcN: Infinity, enS: Infinity };
    var statMax = { flareStacks: -Infinity, gsN: -Infinity, gcN: -Infinity, gdN: -Infinity, arcN: -Infinity, enS: -Infinity };

    for (var run = 0; run < runs; run++) {
      var enS = 0, enB = 0;                                     // Enervate stacks and big-crit counter (player-side, kept across respawns)
      var arcN = 0, arcT = 0;                                   // Secondary Merciless kill stacks (player-side, kept across respawns)
      var flareStacks = 0, flareT = 0;                          // Cascadia Flare stacks: ALL share one timer, refreshed by any Heat proc
      var gsN = 0, gsT = 0;                                     // Galvanized Shot kill stacks (max 3, +40% dmg per unique status type per stack)
      var gcN = 0, gcT = 0;                                     // Galvanized Crosshairs headshot-kill stacks (max 5, +40% crit dmg per stack)
      var gdN = 0, gdT = 0;                                     // Galvanized Diffusion kill stacks (max 4, +30% multishot per stack)
      var snapStats = function () {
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
      var arcNow = function (t) {
        if (!cfg.arc) return 0;
        while (arcN > 0 && t >= arcT + cfg.arc.dur) { arcN--; arcT += cfg.arc.dur; }   // one stack is lost each time the buff times out
        return arcN;
      };
      var flareNow = function (t) {
        if (!cfg.arcFlare) return 0;
        if (flareStacks > 0 && t >= flareT + cfg.arcFlare.dur) { flareStacks = 0; flareT = t; }
        return flareStacks;
      };
      var gsNow = function (t) {
        if (!cfg.gsStacks) return 0;
        while (gsN > 0 && t >= gsT + cfg.gsDur) { gsN--; gsT += cfg.gsDur; }   // one stack lost per dur seconds
        return gsN;
      };
      var gcNow = function (t) {
        if (!cfg.gcStacks) return 0;
        while (gcN > 0 && t >= gcT + cfg.gcDur) { gcN--; gcT += cfg.gcDur; }
        return gcN;
      };
      var gdNow = function (t) {
        if (!cfg.gdStacks) return 0;
        while (gdN > 0 && t >= gdT + cfg.gdDur) { gdN--; gdT += cfg.gdDur; }
        return gdN;
      };
      var stacks, dots, blasts, O, Sh, H, spawnT = 0, kills = [], ts = 0, inMag = 0, interval = cfg.rate > 0 ? 1 / cfg.rate : Infinity;
      function spawn(t) {
        stacks = {}; TYPES.forEach(function (k) { stacks[k] = []; });
        dots = []; blasts = []; O = enemy.overguard; Sh = enemy.shield; H = enemy.health; spawnT = t;
      }
      spawn(0);
      var cnt = function (k, t) { var a = stacks[k]; while (a.length && a[0] <= t) a.shift(); return a.length; };
      var armorAt = function (t) {
        return C.armorFactor(enemy.armor * (1 - C.corrStrip(cnt('Corrosive', t))) * (cnt('Heat', t) > 0 ? 0.5 : 1));
      };
      /* returns true if the enemy died */
      var hit = function (t, raw, type, tru, armor) {
        var hpBefore = O + Sh + H;
        if (O > 0) {
          var eo = raw * C.viralMult(cnt('Magnetic', t));
          if (eo <= O) { O -= eo; if (run === 0) dmgPerSec[Math.floor(t)] += hpBefore - (O + Sh + H); return false; }
          raw *= 1 - O / eo; O = 0;
        }
        var m = tru ? 1 : mod(enemy, type);
        raw *= (cfg.arcFlare ? 1 + flareNow(t) * cfg.arcFlare.per : 1);
        if (Sh > 0 && type !== 'Toxin') {
          var es = raw * m * C.viralMult(cnt('Magnetic', t));
          if (es <= Sh) { Sh -= es; if (run === 0) dmgPerSec[Math.floor(t)] += hpBefore - (O + Sh + H); return false; }
          raw *= 1 - Sh / es; Sh = 0;
        }
        H -= raw * m * (armor ? armorAt(t) : 1) * C.viralMult(cnt('Viral', t));
        if (run === 0) dmgPerSec[Math.floor(t)] += hpBefore - (O + Sh + H);
        if (H <= 0) { var headshot = cfg.weakRate > 0 && rand() < cfg.weakRate; kills.push([spawnT, t]); if (cfg.arc) { arcNow(t); arcN = Math.min(cfg.arc.max, arcN + 1); arcT = t; } if (cfg.gsStacks) { gsN = Math.min(cfg.gsStacks, gsN + 1); gsT = t; } if (cfg.gdStacks) { gdN = Math.min(cfg.gdStacks, gdN + 1); gdT = t; } if (cfg.gcStacks && headshot) { gcN = Math.min(cfg.gcStacks, gcN + 1); gcT = t; } spawn(t); return true; }
        return false;
      };
      var addProc = function (ty, t, critMult) {
        procCount[ty] = (procCount[ty] || 0) + 1;
        if (cfg.arcFlare && ty === 'Heat') { flareStacks = Math.min(cfg.arcFlare.max, flareStacks + 1); flareT = t; }
        var st = stacks[ty], capN = capOf[ty] || Infinity;
        if (st.length >= capN) st.shift();
        st.push(t + S.durOf(cfg, ty));
        var flareMult = cfg.arcFlare ? 1 + flareNow(t) * cfg.arcFlare.per : 1;
        var gsMult = cfg.gsStacks ? 1 + cfg.gsPer * gsNow(t) : 1;
        var dmgMult = critMult * cfg.fm * (1 + (cfg.sdmg || 0)) * (cfg.arc ? Math.max(0, 1 + cfg.dmgB + cfg.arc.per * arcNow(t)) / Math.max(1e-9, 1 + cfg.dmgB) : 1) * flareMult * gsMult;
        if (DOT[ty]) {
          var gasFull = ty === 'Gas' && dots.filter(function (x) { return x.type === 'Gas'; }).length >= 10;
          if (!gasFull) {
            var tk = S.ticksOf(cfg, ty), ticks = Math.floor(tk) + (rand() < tk - Math.floor(tk) ? 1 : 0);
            dots.push({ type: ty, t: t + DOT[ty].delay, left: ticks, dmg: DOT[ty].k * cfg.modBase * (1 + cfg.bonus[ty]) * dmgMult });
          }
        } else if (ty === 'Blast') blasts.push({ t: t + BLAST_DELAY, dmg: BLAST_K * cfg.modBase * (1 + cfg.bonus.Blast) * dmgMult });
      };
      var step = 0.1;
      for (var now = 0; now < T; now += step) {
        var end = now + step, i;
        for (i = dots.length - 1; i >= 0; i--) {
          var dt = dots[i];
          if (!dt) continue;
          while (dt.left > 0 && dt.t < end) {
            var died = hit(dt.t, dt.dmg, dt.type, dt.type === 'Slash', DOT[dt.type].armor, false);
            if (died) break;
            dt.t += 1; dt.left--;
          }
          if (!dots.length) break;
          if (dots[i] && dots[i].left <= 0) dots.splice(i, 1);
        }
        for (var j = blasts.length - 1; j >= 0; j--) {
          if (blasts[j] && blasts[j].t < end) {
            var b = blasts.splice(j, 1)[0];
            if (hit(b.t, b.dmg, 'Blast', false, true, false)) break;
          }
        }
        while (ts < end && ts < T) {
          var np = Math.floor(cfg.P) + (rand() < cfg.P - Math.floor(cfg.P) ? 1 : 0);
          if (cfg.gdStacks) np = Math.floor(np * (1 + cfg.gdPer * gdNow(ts)));
          for (var q = 0; q < np; q++) {
            var isWp = cfg.weakRate > 0 && rand() < cfg.weakRate;
            var ccTot = (isWp ? cfg.ccWp : cfg.cc) + C.punctureCC(cnt('Puncture', ts)) + (cfg.arcCrit ? cfg.arcCrit.bonus * enS : 0), cmTot = cfg.cm + C.coldBonus(cnt('Cold', ts));
            var tier = Math.floor(ccTot) + (rand() < ccTot - Math.floor(ccTot) ? 1 : 0);
            // Vigilante set: a critical hit has a chance to be upgraded one tier (yellow -> orange). Only existing crits are enhanced.
            if (tier > 0 && cfg.vigP && rand() < cfg.vigP) tier += 1;
            var critMult = tier > 0 ? 1 + tier * (cmTot - 1) : 1;
            if (cfg.arcCrit) { enS++; if (tier >= 2 && ++enB >= cfg.arcCrit.reset) { enS = 0; enB = 0; } }
            var f = 1;
            if (cfg.gs || cfg.arc) {
              var U = 0;
              if (cfg.gs) TYPES.forEach(function (k) { if (cfg.w[k] > 0 && cnt(k, ts) > 0) U++; });
              f = (cfg.sumA + cfg.B0 * (cfg.gs * U + (cfg.arc ? cfg.arc.per * arcNow(ts) : 0))) / cfg.sumA;
            }
            var killed = false;
            var gsMult = cfg.gsStacks ? 1 + cfg.gsPer * gsNow(ts) : 1;
            var gcMult = cfg.gcStacks ? 1 + cfg.gcPer * gcNow(ts) : 1;
            for (var ti = 0; ti < types.length && !killed; ti++) {
              var tk = types[ti];
              if (cfg.A[tk] > 0 && hit(ts, cfg.A[tk] * f * critMult * gcMult * gsMult * (isWp ? cfg.wpMult : 1) * cfg.fm, tk, false, true)) killed = true;
            }
            if (killed) continue;                               // the enemy died: remaining damage and the proc roll are lost
            var forcedTypes = {};
            if (cfg.forced) cfg.forced.forEach(function (fp) { if (fp.on === 'crit' && tier >= 1 && rand() < fp.chance) forcedTypes[fp.type] = true; });
            var nProc = Math.floor(cfg.p) + (rand() < cfg.p - Math.floor(cfg.p) ? 1 : 0);
            for (var pi = 0; pi < nProc && types.length; pi++) {
              var u = rand(), k2 = 0; while (k2 < cum.length - 1 && u > cum[k2]) k2++;
              var ty = types[k2];
              addProc(ty, ts, critMult);
              if (cfg.conv && ty === cfg.conv.from && rand() < cfg.conv.chance) forcedTypes[cfg.conv.to] = true;
            }
            Object.keys(forcedTypes).forEach(function (ft) { addProc(ft, ts, critMult); });   // at most one forced proc of each type per hit
          }
          ts += interval;
          if (cfg.mag) { 
            inMag++; 
            if (inMag >= cfg.mag) { 
              var reloadStart = ts; 
              inMag = 0; 
              ts += cfg.reload;
              if (run === 0) reloadEvents.push({ start: reloadStart, end: ts }); 
            } 
          }
        }
        snapStats();
      }
      var cumulative = new Array(bins + 1).fill(0);
      kills.forEach(function (kk) { for (var s2 = Math.ceil(kk[1]); s2 <= bins; s2++) cumulative[s2]++; });
      killsAt.push(cumulative); totalKills.push(kills.length);
      kills.forEach(function (kk, idx) { ttks.push(kk[1] - kk[0]); if (idx === 0) firsts.push(kk[1] - kk[0]); });
    }
    function pctl(arr, q) { if (!arr.length) return 0; var s = arr.slice().sort(function (a, b) { return a - b; }); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }
    var mean = [], p10 = [], p90 = [];
    for (var s3 = 0; s3 <= bins; s3++) {
      var col = killsAt.map(function (r) { return r[s3]; });
      mean.push(col.reduce(function (a, b) { return a + b; }, 0) / runs); p10.push(pctl(col, 0.1)); p90.push(pctl(col, 0.9));
    }
    var avgKills = totalKills.reduce(function (a, b) { return a + b; }, 0) / runs;
    var procs = {};
    types.forEach(function (k) { procs[k] = procCount[k] / runs / T; });
    var changedStats = {};
    ['flareStacks','gsN','gcN','gdN','arcN','enS'].forEach(function (k) {
      if (statMax[k] > statMin[k]) changedStats[k] = { min: statMin[k], max: statMax[k] };
    });
    return { runs: runs, T: T, mean: mean, p10: p10, p90: p90, kills: avgKills, killsP10: pctl(totalKills, 0.1), killsP90: pctl(totalKills, 0.9),
      ttk: ttks.length ? ttks.reduce(function (a, b) { return a + b; }, 0) / ttks.length : null, firstTtk: firsts.length ? firsts.reduce(function (a, b) { return a + b; }, 0) / firsts.length : null,
      killedRuns: firsts.length / runs, procs: procs, reloadEvents: reloadEvents, dmgPerSec: dmgPerSec, changedStats: changedStats };
  }

  window.WFFight = { engage: engage, evaluateBuild: evaluateBuild, fightSim: fightSim, scoreOf: scoreOf, layerRates: layerRates };
})();
