/* Mod autobuild: searches the mod library by fighting a concrete enemy (see sim.js, enemy.js and fight.js). */
(function () {
  'use strict';
  var W = WF, S = WFSim, F = WFFight, EN = WFEnemy, esc = W.esc, fmt = W.fmt, pct = W.pct;
  var params = new URLSearchParams(location.search);
  var out = document.getElementById('result');
  var input = document.getElementById('weaponSearch');
  var SLOT_COUNT = 8, MAX_ELEMENTS = 4;

  var LIB = (window.WARFRAME_MODS && window.WARFRAME_MODS.families) || null;
  var ED = window.WARFRAME_ENEMIES || null;
  if (!LIB || !ED) {
    out.innerHTML = '<div class="empty"><h2>Data not found</h2><p>Make sure data/mods.js and data/enemies.js sit next to the other data files.</p></div>';
    return;
  }
  var GOALS = {
    dps: { label: 'Fastest kill', hint: 'Shortest time to kill the chosen enemy, counting every status effect.' },
    crit: { label: 'Crit focus', hint: 'Maximise critical effectiveness first, then kill speed.' },
    status: { label: 'Status focus', hint: 'Maximise status procs per second first, then kill speed.' }
  };
  var TIMES = [30, 60, 120, 300];
  var BUDGETS = {
    fast: { label: 'Fast', combos: 3e5 }, deep: { label: 'Deep', combos: 3e6 },
    max: { label: 'Maximum', combos: 3e7 }, all: { label: 'Complete', combos: Infinity }
  };
  var CUSTOM = '__custom';
  var STORE_KEY = 'wf-disabled-mods';
  var disabled = new Set();
  try { JSON.parse(localStorage.getItem(STORE_KEY) || '[]').forEach(function (n) { disabled.add(n); }); } catch (e) { /* storage unavailable */ }
  function saveDisabled() { try { localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(disabled))); } catch (e) { /* storage unavailable */ } }

  function intParam(k, d, lo, hi) { var v = parseInt(params.get(k), 10); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  var enemyNames = ED.enemies.map(function (e) { return e.name; });
  var state = {
    w: null, idx: 0, goal: GOALS[params.get('goal')] ? params.get('goal') : 'dps',
    T: TIMES.indexOf(intParam('time', 60, 1, 9999)) >= 0 ? intParam('time', 60, 1, 9999) : 60,
    reload: params.get('reload') !== '0', seed: 1,
    exh: params.get('exh') === '1', budget: BUDGETS[params.get('budget')] ? params.get('budget') : 'fast',
    enemy: (enemyNames.indexOf(params.get('enemy')) >= 0 || params.get('enemy') === CUSTOM) ? params.get('enemy') : 'Heavy Gunner',
    level: intParam('level', 60, 1, 9999), eximus: params.get('eximus') === '1',
    custom: { faction: ED.factions[params.get('cf')] ? params.get('cf') : 'Grineer', health: intParam('ch', 300, 1, 1e9), shield: intParam('cs', 0, 0, 1e9),
      armor: intParam('ca', 500, 0, 1e9), base: intParam('cb', 1, 1, 9999) }
  };
  var token = 0, cache = new Map(), activeJob = null;

  function currentEnemy() {
    var def, faction;
    if (state.enemy === CUSTOM) {
      var c = state.custom; faction = ED.factions[c.faction];
      def = { name: 'Custom enemy', factionName: c.faction, health: c.health, shield: c.shield, armor: c.armor, baseLevel: c.base };
    } else {
      def = ED.enemies.filter(function (e) { return e.name === state.enemy; })[0]; faction = ED.factions[def.faction];
      def = Object.assign({ factionName: def.faction }, def);
    }
    return EN.build(def, faction, state.level, state.eximus);
  }

  function familyFor(w) {
    if (w.slot === 'Melee') return 'melee';
    if (w.slot === 'Secondary') return 'pistol';
    return w.cls === 'Shotgun' ? 'shotgun' : 'rifle';
  }
  function fxText(m) {
    var p = [];
    function add(v, label) { if (v) p.push((v > 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + '% ' + label); }
    add(m.dmg, 'damage'); add(m.elem, m.element ? m.element.toLowerCase() : 'elemental');
    add(m.impact, 'impact'); add(m.puncture, 'puncture'); add(m.slash, 'slash');
    if (m.name === 'Galvanized Shot') {
      if (m.sc) p.push('+' + Math.round(m.sc * 100) + '% status chance');
      if (m.dmgPerStatus) p.push('+' + Math.round(m.dmgPerStatus * 100) + '% direct hit damage per unique status type affecting target (max 3 unique types)');
    } else {
      add(m.dmgPerStatus, 'damage per status type');
      add(m.sc, 'status chance');
    }
    add(m.sdmg, 'status damage');
    add(m.cc, 'crit chance'); add(m.cd, 'crit damage');
    add(m.ms, 'multishot');
    add(m.fr, state.w && state.w.slot === 'Melee' ? 'attack speed' : 'fire rate');
    add(m.mag, 'magazine'); add(m.rl, 'reload speed');
    return p.join(' · ');
  }

  /* ---------- optimisation ---------- */
  function conflicts(mod, chosen, ignore) {
    return chosen.some(function (c) {
      return c !== ignore && ((mod.excludes || []).indexOf(c.name) >= 0 || (c.excludes || []).indexOf(mod.name) >= 0);
    });
  }
  function elemCount(list) { return list.filter(function (m) { return m.elem; }).length; }
  function without(cfg, type) { var c = Object.assign({}, cfg); c.lamT = Object.assign({}, cfg.lamT); c.lamT[type] = 0; return c; }

  /* Search strategy
   *  1. Elemental mods interact strongly (Cold + Toxin → Viral, plus Heat for armor strip...), and a single elemental often looks
   *     weak until its partners are present. So every conflict-free set of up to 4 elementals is tried explicitly.
   *  2. For each elemental set, the remaining slots are filled greedily from the non-elemental mods.
   *  3. The best candidates are polished with swap moves over the whole library. */
  function optimize(ctx, lib, env) {
    var base = ctx.base, goal = state.goal;
    function score(mods) { return F.evaluateBuild(base, mods, ctx.enemy, env, goal, ctx.opts).score; }
    function scoreCoarse(mods) { return F.evaluateBuild(base, mods, ctx.enemy, { coarse: true }, goal, ctx.opts).score; }
    var elems = lib.filter(function (m) { return m.elem; }), plain = lib.filter(function (m) { return !m.elem; });
    function fill(fixed, pool, sc0) {
      var score = sc0 || scoreCoarse;
      var chosen = fixed.slice(), cur = score(chosen);
      while (chosen.length < SLOT_COUNT) {
        var best = null, bestScore = cur;
        for (var k = 0; k < pool.length; k++) {
          var mod = pool[k];
          if (chosen.indexOf(mod) >= 0 || conflicts(mod, chosen)) continue;
          var sc = score(chosen.concat(mod));
          if (S.better(sc, bestScore)) { best = mod; bestScore = sc; }
        }
        if (!best) break;
        chosen.push(best); cur = bestScore;
      }
      return { mods: chosen, score: cur };
    }
    function polish(chosen, cur) {
      chosen = chosen.slice();
      for (var round = 0; round < 4; round++) {
        var improved = false;
        for (var i = 0; i < chosen.length; i++) {
          var bestSwap = null, swapScore = cur;
          for (var c = 0; c < lib.length; c++) {
            var cand = lib[c];
            if (chosen.indexOf(cand) >= 0 || conflicts(cand, chosen, chosen[i])) continue;
            var trial = chosen.slice(); trial[i] = cand;
            if (elemCount(trial) > MAX_ELEMENTS) continue;
            var sc2 = score(trial);
            if (S.better(sc2, swapScore)) { bestSwap = cand; swapScore = sc2; }
          }
          if (bestSwap) { chosen[i] = bestSwap; cur = swapScore; improved = true; }
        }
        if (chosen.length < SLOT_COUNT) {
          var f = fill(chosen, lib, score);
          if (S.better(f.score, cur)) { chosen = f.mods; cur = f.score; improved = true; }
        }
        if (!improved) break;
      }
      return { mods: chosen, score: cur };
    }
    var subsets = [];
    (function rec(start, cur) {
      subsets.push(cur.slice());
      if (cur.length >= MAX_ELEMENTS) return;
      for (var j = start; j < elems.length; j++) {
        if (conflicts(elems[j], cur)) continue;
        cur.push(elems[j]); rec(j + 1, cur); cur.pop();
      }
    })(0, []);
    var cands = subsets.map(function (E) { return fill(E, plain, scoreCoarse); });
    cands.sort(function (a, b) { return S.better(a.score, b.score) ? -1 : S.better(b.score, a.score) ? 1 : 0; });
    var best = null;
    cands.slice(0, 12).forEach(function (c) {
      var p = polish(c.mods, c.score);
      if (!best || S.better(p.score, best.score)) best = p;
    });
    return best.mods;
  }

  function context(w, idx) {
    var e = w.entries[idx], m = W.calc(e, w.slot), base = S.prepare(e, m, w.slot);
    var fam = familyFor(w), modelled = LIB[fam].mods.filter(function (x) { return x.modeled !== false; });
    var lib = modelled.filter(function (x) { return !disabled.has(x.name); });
    return { w: w, e: e, m: m, base: base, fam: fam, modelled: modelled, lib: lib, opts: { reload: state.reload }, enemy: currentEnemy() };
  }
  function finish(ctx, chosen, exh) {
    var base = ctx.base, opts = ctx.opts, enemy = ctx.enemy, env = {};
    var built = F.evaluateBuild(base, chosen, enemy, env, state.goal, opts);
    var stock = F.evaluateBuild(base, [], enemy, env, state.goal, opts);
    var noProcs = Object.assign({}, built.cfg); noProcs.lamT = {}; S.TYPES.forEach(function (k) { noProcs.lamT[k] = 0; });
    var evNone = F.engage(noProcs, enemy, env);
    var contrib = {};
    S.TYPES.forEach(function (k) {
      if (built.cfg.lamT[k] > 1e-6) { var r0 = F.engage(without(built.cfg, k), enemy, env).rate; contrib[k] = r0 > 0 ? built.ev.rate / r0 - 1 : 0; }
    });
    var steady = S.evaluate(built.cfg, { armor: enemy.armor, T: 60, steps: 48, detail: true }).steady;
    return { w: ctx.w, e: ctx.e, m: ctx.m, base: base, modelled: ctx.modelled, lib: ctx.lib, chosen: built.mods, built: built, stock: stock,
      evNone: evNone, contrib: contrib, steady: steady, enemy: enemy, fam: ctx.fam, exh: exh || null };
  }

  /* ---------- exhaustive search ---------- */
  function binom(n, k) { if (k < 0 || k > n) return 0; var r = 1; for (var i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }

  /* iterates every conflict-free combination of r mods from pool (at most MAX_ELEMENTS elementals) */
  function Enumerator(pool, r) {
    var n = pool.length, chosen = [], ptr = [], depth = 0, ne = 0, started = false;
    ptr[0] = 0;
    this.next = function () {
      if (started) { depth = r - 1; var last = chosen.pop(); if (last.elem) ne--; ptr[depth]++; }
      started = true;
      while (depth >= 0) {
        if (depth === r) return chosen;
        var j = ptr[depth], maxJ = n - (r - depth), placed = false;
        while (j <= maxJ) {
          var mod = pool[j];
          if (!conflicts(mod, chosen) && !(mod.elem && ne >= MAX_ELEMENTS)) {
            chosen.push(mod); if (mod.elem) ne++;
            ptr[depth] = j; ptr[depth + 1] = j + 1; depth++; placed = true; break;
          }
          j++;
        }
        if (!placed) { depth--; if (depth < 0) return null; var m = chosen.pop(); if (m.elem) ne--; ptr[depth]++; }
      }
      return null;
    };
    this.fraction = function () {         // lexicographic position among all C(n, r) combinations, 0..1
      var total = binom(n, r), rank = 0, prev = -1;
      for (var d = 0; d < chosen.length; d++) {
        for (var j = prev + 1; j < ptr[d]; j++) rank += binom(n - 1 - j, r - 1 - d);
        prev = ptr[d];
      }
      return total ? Math.min(1, rank / total) : 1;
    };
  }

  function startExhaustive(ctx, heurMods, ui) {
    var base = ctx.base, lib = ctx.lib, goal = state.goal, enemy = ctx.enemy, size = Math.min(SLOT_COUNT, lib.length);
    var budget = BUDGETS[state.budget].combos, K = lib.length;
    while (K > Math.max(size, heurMods.length) && binom(K, size) > budget) K--;
    function ev(mods, env) { return F.evaluateBuild(base, mods, enemy, env, goal, ctx.opts); }
    var heurScore = ev(heurMods, {}).score;
    var pool = heurMods.slice(), rest = lib.filter(function (x) { return pool.indexOf(x) < 0; });
    if (pool.length + rest.length > K) {
      var ranked = rest.map(function (cand) {
        var bestSc = null;
        if (heurMods.length < SLOT_COUNT && !conflicts(cand, heurMods)) bestSc = ev(heurMods.concat(cand), {}).score;
        heurMods.forEach(function (x) {
          if (conflicts(cand, heurMods, x)) return;
          var sc = ev(heurMods.map(function (y) { return y === x ? cand : y; }), {}).score;
          if (!bestSc || S.better(sc, bestSc)) bestSc = sc;
        });
        return { m: cand, s: bestSc || [-1, -1] };
      }).sort(function (a, c) { return S.better(a.s, c.s) ? -1 : S.better(c.s, a.s) ? 1 : 0; });
      rest = ranked.map(function (o) { return o.m; });
    }
    pool = pool.concat(rest.slice(0, Math.max(0, K - pool.length)));
    var r = Math.min(size, pool.length), en = new Enumerator(pool, r);
    var scanEnv = { coarse: true };                                   // coarse pass; finalists are re-scored precisely
    var top = [], TOP = 80, tested = 0, t0 = performance.now(), lastUi = 0, cancelled = false;
    var job = { upper: binom(pool.length, r) };

    function consider(combo, sc) {
      if (top.length >= TOP && !S.better(sc, top[top.length - 1].score)) return;
      var item = { mods: combo.slice(), score: sc }, i = top.length;
      top.push(item);
      while (i > 0 && S.better(item.score, top[i - 1].score)) { top[i] = top[i - 1]; i--; }
      top[i] = item;
      if (top.length > TOP) top.pop();
    }
    function done() {
      var best = { mods: heurMods, score: heurScore }, improved = false;
      top.forEach(function (t) {
        var e2 = ev(t.mods, {});
        if (S.better(e2.score, best.score)) { best = { mods: t.mods, score: e2.score }; improved = true; }
      });
      ui.done(best.mods, { complete: !cancelled && pool.length === lib.length, cancelled: cancelled, tested: tested, pool: pool.length, lib: lib.length, r: r,
        seconds: (performance.now() - t0) / 1000, improved: improved, gain: improved ? (best.score[0] / heurScore[0] - 1) * 100 : 0, fullSpace: binom(lib.length, size) });
    }
    function tick() {
      if (cancelled) { done(); return; }
      var stop = performance.now() + 30, n = 0;
      for (;;) {
        var combo = en.next();
        if (!combo) { done(); return; }
        tested++;
        consider(combo, ev(combo, scanEnv).score);
        if ((++n & 15) === 0 && performance.now() > stop) break;
      }
      var now = performance.now();
      if (now - lastUi > 150) {
        lastUi = now;
        var f = en.fraction(), el = (now - t0) / 1000;
        ui.progress({ tested: tested, fraction: f, elapsed: el, eta: f > 0.002 ? el * (1 - f) / f : null, pool: pool.length, lib: lib.length, r: r, upper: job.upper });
      }
      setTimeout(tick, 0);
    }
    job.cancel = function () { cancelled = true; };
    job.start = function () { setTimeout(tick, 0); };
    return job;
  }

  /* ---------- rendering ---------- */
  var STATUS_TEXT = {
    Slash: 'Bleed: 35% of base damage per tick × 6, true damage (ignores armor and weaknesses)',
    Heat: 'Burn: 50% per tick × 6, strips 50% armor while active',
    Toxin: 'Poison: 50% per tick × 6, skips shields',
    Electricity: 'Shock: 50% per tick × 6',
    Gas: 'Gas cloud: 50% per tick × 6, max 10 stacks',
    Blast: 'Detonates for 30% of base damage after 1.5 s',
    Viral: 'Raises health damage taken (+100%, +25% per stack, max +325%)',
    Corrosive: 'Strips armor (26%, +6% per stack, max 80%)',
    Cold: 'Raises crit multiplier taken (+0.1, +0.05 per stack, max +0.5; freeze at 10)',
    Puncture: 'Raises your crit chance (+5% per stack, max +25%)',
    Magnetic: 'Raises damage to shields and Overguard (+100%, +25% per stack, max +325%)'
  };
  function effectNow(k, R) {
    var st = R.steady ? R.steady.state : null;
    if (!st) return STATUS_TEXT[k] || 'No solo damage effect modelled';
    if (k === 'Viral') return 'Health damage ×' + fmt(st.viralE, 2) + ' on average';
    if (k === 'Corrosive') return 'Armor −' + fmt(st.eCorr * 100, 0) + '% on average';
    if (k === 'Heat') return 'Burns 50%/tick ×6; armor −50% for ' + fmt(st.pHeat * 100, 0) + '% of the time';
    if (k === 'Cold') return 'Crit multiplier +' + fmt(st.eCold, 2) + ' on average';
    if (k === 'Puncture') return 'Crit chance +' + fmt(st.ePun * 100, 0) + '% on average';
    if (k === 'Magnetic') return 'Shield/Overguard damage ×' + fmt(S.expMin(R.built.cfg.lamT.Magnetic * 6, 10, S.curves.viralMult), 2) + ' on average';
    return STATUS_TEXT[k] || 'No solo damage effect modelled';
  }
  function fmtTime(s, capped) {
    if (!isFinite(s)) return '∞';
    var v = s >= 600 ? fmt(s / 60, 0) + ' min' : s >= 100 ? fmt(s, 0) + ' s' : fmt(s, 1) + ' s';
    return (capped ? '~' : '') + v;
  }
  function line(label, a, b, f, cls, mode) {         // mode: 'higher' (default) or 'lower' (smaller is better)
    var d = '<span class="muted">—</span>', lower = mode === 'lower';
    if (a > 0 && isFinite(a) && isFinite(b)) {
      var ch = b / a - 1;
      if (Math.abs(ch) > 0.0005) d = '<span class="' + ((lower ? ch < 0 : ch > 0) ? 'up' : 'down') + '">' + (ch > 0 ? '+' : '') + fmt(ch * 100, 0) + '%</span>';
    }
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td><td>' + f(a) + '</td><td>' + f(b) + '</td><td>' + d + '</td></tr>';
  }
  function libTable(list) {
    return '<table class="lib"><thead><tr><th>Mod</th><th>Group</th><th>Max-rank effect</th><th>Source</th><th>Owned</th></tr></thead><tbody>' + list.map(function (x) {
      var fx = fxText(x), note = x.note ? '<span class="muted">' + esc(x.note) + '</span>' : '';
      var own = x.modeled === false ? '<span class="muted">—</span>' : disabled.has(x.name)
        ? '<button type="button" class="own-btn on" data-act="enable" data-mod="' + esc(x.name) + '">I have it now</button>'
        : '<button type="button" class="own-btn" data-act="disable" data-mod="' + esc(x.name) + '">I don’t have this</button>';
      return '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.category || '') + '</td><td>' + fx + (fx && note ? '<br>' : '') + note + '</td><td>' + (x.verified ? 'Checked' : 'Not re-checked') + '</td><td>' + own + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  function chartSvg(sim, ttk) {
    var Wd = 640, Ht = 240, L = 54, R = 12, Tp = 14, B = 30, n = sim.mean.length - 1, T = sim.T;
    var ymax = 0; sim.p90.concat(sim.mean, [T / ttk]).forEach(function (v) { if (v > ymax) ymax = v; });
    ymax = Math.max(ymax * 1.08, 1);
    function X(i) { return L + i / n * (Wd - L - R); }
    function Y(v) { return Tp + (1 - v / ymax) * (Ht - Tp - B); }
    var pts = function (arr) { return arr.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' '); };
    var band = pts(sim.p90) + ' ' + sim.p10.map(function (v, i) { return X(n - i) + ',' + Y(sim.p10[n - i]); }).join(' ');
    var grid = '', xs = '', g, s, step = n <= 40 ? 10 : n <= 130 ? 20 : 60;
    for (g = 0; g <= 4; g++) { var v = ymax * g / 4; grid += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="ax">' + fmt(v, ymax < 10 ? 1 : 0) + '</text>'; }
    for (s = 0; s <= n; s += step) xs += '<text x="' + X(s) + '" y="' + (Ht - 8) + '" text-anchor="middle" class="ax">' + s + ' s</text>';
    var model = [0, T / ttk];
    return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" class="chart" role="img" aria-label="Simulated kills over ' + T + ' seconds">' + grid + xs +
      '<polygon points="' + band + '" class="band"/><line x1="' + X(0) + '" y1="' + Y(model[0]) + '" x2="' + X(n) + '" y2="' + Y(model[1]) + '" class="mdl"/><polyline points="' + pts(sim.mean) + '" class="avg"/></svg>' +
      '<p class="legend"><span><i class="k-avg"></i>Simulated kills (average)</span><span><i class="k-band"></i>10–90% of runs</span><span><i class="k-mdl"></i>Model (time ÷ time to kill)</span></p>';
  }

  function render() {
    var w = state.w, my = ++token;
    if (!w) {
      out.innerHTML = '<div class="empty"><h2>Choose a weapon to generate a build</h2><p>Search above, or try one of these:</p><div class="chips" style="justify-content:center">' +
        ['Kuva Nukor', 'Lex Prime', 'Soma Prime', 'Braton', 'Skana Prime', 'Tigris Prime'].map(function (n) {
          var x = W.all.filter(function (a) { return a.name === n; })[0];
          return x ? '<button type="button" class="chip" data-key="' + esc(x.key) + '">' + esc(n) + '</button>' : '';
        }).join('') + '</div></div>';
      return;
    }
    var head = '<div class="weapon-head"><div><h2>' + esc(w.name) + '</h2><div class="meta">' + W.badges(w) + '<span>' + esc(w.cls || '') + '</span></div></div>' +
      '<a class="btn btn-ghost" href="' + esc(W.weaponUrl(w)) + '">View full stats</a></div>';
    if (/exalted/i.test(w.cls)) { out.innerHTML = head + '<div class="empty"><h2>Exalted weapons can’t be modded</h2><p>They are powered by their Warframe, so standard weapon mods don’t apply.</p></div>'; return; }
    var m0 = W.calc(w.entries[state.idx], w.slot);
    if (!m0.expDmg || !m0.rate) { out.innerHTML = head + '<div class="empty"><h2>Not enough data for this attack</h2><p>Pick another attack mode to build for.</p></div>'; return; }
    out.setAttribute('aria-busy', 'true');
    out.innerHTML = head + '<div class="empty"><h2>Fighting ' + esc(currentEnemy().name) + '…</h2><p>Testing mod combinations against the enemy.</p></div>';
    if (activeJob) { activeJob.cancel(); activeJob = null; }
    setTimeout(function () {
      if (my !== token) return;
      var key = cacheKey(), R = cache.get(key);
      if (R) { draw(R, head); out.removeAttribute('aria-busy'); return; }
      var ctx = context(w, state.idx), heur = optimize(ctx, ctx.lib, {});
      if (!state.exh) { R = finish(ctx, heur); remember(key, R); draw(R, head); out.removeAttribute('aria-busy'); return; }
      var job = startExhaustive(ctx, heur, {
        progress: function (p) {
          if (my !== token) return;
          var box = document.getElementById('exhBox');
          if (!box) { out.innerHTML = head + '<section class="panel"><h3>Exhaustive search</h3><div id="exhBox"></div></section>'; box = document.getElementById('exhBox'); }
          box.innerHTML = '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(p.fraction * 100) + '"><i style="width:' + (p.fraction * 100).toFixed(1) + '%"></i></div>' +
            '<p style="margin:12px 0 0"><strong>' + fmt(p.tested, 0) + '</strong> combinations tested · ' + fmt(p.fraction * 100, 0) + '% · ' + fmt(p.elapsed, 0) + ' s' + (p.eta !== null ? ' · about ' + fmt(p.eta, 0) + ' s left' : '') + '</p>' +
            '<p class="muted" style="margin:6px 0 14px;font-size:.9rem">Searching the best ' + p.pool + ' of your ' + p.lib + ' available mods (' + p.r + ' slots, up to ' + fmt(p.upper, 0) + ' combinations before removing incompatible ones).</p>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-act="cancel-exh">Stop and use the best found</button>';
        },
        done: function (mods, info) {
          activeJob = null;
          if (my !== token) return;
          var R2 = finish(ctx, mods, info);
          if (!info.cancelled) remember(key, R2);
          draw(R2, head); out.removeAttribute('aria-busy');
        }
      });
      activeJob = job; job.start();
    }, 30);
  }
  function cacheKey() {
    var c = state.custom;
    return [state.w.key, state.idx, state.goal, state.T, state.reload, state.exh ? state.budget : 'quick', state.enemy, state.level, state.eximus,
      state.enemy === CUSTOM ? [c.faction, c.health, c.shield, c.armor, c.base].join(',') : '', Array.from(disabled).sort().join('|')].join('#');
  }
  function remember(key, R) { cache.set(key, R); if (cache.size > 12) cache.delete(cache.keys().next().value); }

  function exhBanner(R) {
    var x = R.exh;
    if (!x) return state.exh ? '' : '<p class="muted" style="margin:0 0 14px;font-size:.9rem">Quick search: tests every set of elemental mods (and all their slot orders) and fills the rest greedily. Turn on <strong>Exhaustive search</strong> to test combinations one by one.</p>';
    var t = fmt(x.seconds, 1) + ' s', verdict = x.improved ? 'It found a build that kills <strong>' + fmt(x.gain, 1) + '%</strong> faster than the quick search.' : 'The quick search had already found the best build.';
    var body;
    if (x.cancelled) body = 'Stopped after testing ' + fmt(x.tested, 0) + ' combinations (' + t + '). Showing the best build found so far. ' + verdict;
    else if (x.complete) body = 'Tested <strong>every</strong> valid way of filling ' + x.r + ' slots from your ' + x.lib + ' available mods (incompatible mods and more than 4 elementals excluded): ' + fmt(x.tested, 0) + ' builds in ' + t + '. ' + verdict;
    else body = 'Tested ' + fmt(x.tested, 0) + ' combinations in ' + t + ' using the best ' + x.pool + ' of your ' + x.lib + ' available mods. A complete search would need up to ' + fmt(x.fullSpace, 0) + ' combinations; pick a larger budget to widen it. ' + verdict;
    return '<div class="notice ok"><strong>Exhaustive search.</strong> ' + body + '</div>';
  }

  function enemyPanel(R) {
    var e = R.enemy, ev = R.built.ev, faction = ED.factions[state.enemy === CUSTOM ? state.custom.faction : ED.enemies.filter(function (x) { return x.name === state.enemy; })[0].faction];
    var weak = [], res = [];
    Object.keys(faction.mods).forEach(function (k) { (faction.mods[k] > 0 ? weak : res).push(k + ' ' + (faction.mods[k] > 0 ? '+' : '−') + Math.abs(faction.mods[k] * 100) + '%'); });
    function cell(label, v, sub) { return '<div><span>' + label + '</span><strong>' + v + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
    var cells = '';
    if (e.overguard > 0) cells += cell('Overguard', fmt(e.overguard, 0), ev.tOverguard ? 'gone in ' + fmtTime(ev.tOverguard) : '');
    if (e.shield > 0) cells += cell('Shield', fmt(e.shield, 0), ev.tShield ? 'gone in ' + fmtTime(ev.tShield) : '');
    cells += cell('Health', fmt(e.health, 0));
    cells += cell('Armor', e.armor > 0 ? fmt(e.armor, 0) : '0', e.armor > 0 ? fmt(e.dr * 100, 0) + '% damage reduction' : 'no reduction');
    cells += cell('Total to remove', fmt(e.pool, 0));
    return '<section class="panel" style="margin-bottom:20px"><h3>Target · ' + esc(e.name) + ' · level ' + e.level + (e.eximus ? ' · Eximus' : '') + '</h3>' +
      '<div class="simstats enemystats">' + cells + '</div>' +
      '<p class="muted" style="margin:0;font-size:.92rem">' + esc(e.faction || faction.scaling) + ' · Weak to: <strong style="color:var(--text)">' + esc(weak.join(', ') || 'nothing in particular') + '</strong> · Resists: <strong style="color:var(--text)">' + esc(res.join(', ') || 'nothing in particular') + '</strong></p></section>';
  }

  function draw(R, head) {
    var w = R.w, cfg = R.built.cfg, ev = R.built.ev, sCfg = R.stock.cfg, sEv = R.stock.ev, melee = w.slot === 'Melee', e = R.enemy;
    var slots = '';
    for (var i = 0; i < SLOT_COUNT; i++) {
      var c = R.chosen[i];
      slots += c ? '<div class="slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">' + esc(c.name) + (c.verified ? '' : ' <span class="muted" title="Value not re-checked against the wiki">≈</span>') + '</span><span class="fx">' + fxText(c) + '</span><button type="button" class="own-btn" data-act="disable" data-mod="' + esc(c.name) + '">I don’t have this</button></div>'
        : '<div class="slot empty-slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">Free — no further gain from the mod library</span></div>';
    }
    var elOrder = R.chosen.filter(function (x) { return x.elem; });
    var elems = cfg.elemResult.map(function (r) { return r.parts.length > 1 ? r.type + ' (' + r.parts.join(' + ') + ')' : r.type; });
    var natives = ['Heat', 'Cold', 'Electricity', 'Toxin'].filter(function (k) { return R.base.share[k] > 0; });
    var elemNote = elOrder.length ? '<p class="muted" style="margin-top:14px;font-size:.9rem">Slots are read left to right, top to bottom. ' +
      (elOrder.length > 1 ? 'Place the elemental mods in this order: <strong style="color:var(--text)">' + esc(elOrder.map(function (x) { return x.name; }).join(' → ')) + '</strong>. ' : '') +
      'Resulting elements: <strong style="color:var(--text)">' + esc(elems.join(' · ')) + '</strong>.' +
      (natives.length ? ' This weapon’s innate ' + esc(natives.join(' + ')) + ' counts as a 9th slot and joins the combination.' : '') + '</p>' : '';

    var f0 = function (v) { return fmt(v, 0); }, t = function (v) { return fmtTime(v, false); };
    var sT = fmtTime(sEv.ttk, sEv.capped), bT = fmtTime(ev.ttk, ev.capped);
    var cmp = '<table class="cmp"><thead><tr><th scope="col">Stat</th><th scope="col">Stock</th><th scope="col">Built</th><th scope="col">Change</th></tr></thead><tbody>' +
      '<tr class="key"><td>Time to kill</td><td>' + sT + '</td><td>' + bT + '</td><td>' + (isFinite(sEv.ttk) && isFinite(ev.ttk) && sEv.ttk > ev.ttk * 1.0005 ? '<span class="up">' + fmt((ev.ttk / sEv.ttk - 1) * 100, 0) + '%</span>' : '<span class="muted">—</span>') + '</td></tr>' +
      line('Kills per minute', 60 * sEv.rate, 60 * ev.rate, function (v) { return fmt(v, v < 10 ? 2 : 1); }) +
      line('Effective DPS vs this enemy', e.pool * sEv.rate, e.pool * ev.rate, f0) +
      line('Status procs / s', sCfg.lam, cfg.lam, function (v) { return fmt(v, 2); }) +
      line('Crit chance', sCfg.cc, cfg.cc, function (v) { return pct(v, 1); }) +
      line('Crit multiplier', sCfg.cm, cfg.cm, function (v) { return fmt(v, 2) + '×'; }) +
      line('Status chance', sCfg.sc, cfg.sc, function (v) { return pct(v, 1); }) +
      (melee ? '' : line('Pellets per shot', sCfg.P, cfg.P, function (v) { return fmt(v, 2); })) +
      line(melee ? 'Attack speed' : 'Fire rate', sCfg.rate, cfg.rate, function (v) { return fmt(v, 2); }) +
      (cfg.mag ? line('Magazine', sCfg.mag, cfg.mag, f0) + line('Reload time (s)', sCfg.reload, cfg.reload, function (v) { return fmt(v, 2); }, '', 'lower') : '') +
      '</tbody></table>';
    var lift = R.evNone.rate > 0 ? (ev.rate / R.evNone.rate - 1) * 100 : 0;
    var headline = '<p class="muted" style="margin:14px 0 0;font-size:.92rem">Status effects make this build kill <strong style="color:var(--text)">' + fmt(lift, 0) + '%</strong> faster (' + fmtTime(R.evNone.ttk, R.evNone.capped) + ' → ' + bT + ').' +
      (ev.capped ? ' This enemy is too tough to kill in 10 minutes with this weapon, so the time is an extrapolation.' : '') + '</p>';

    var types = S.TYPES.filter(function (k) { return cfg.lamT[k] > 1e-6; }).sort(function (a, b) { return (R.contrib[b] || 0) - (R.contrib[a] || 0); });
    var per = R.steady ? R.steady.perType : {};
    var rows = types.map(function (k) {
      var c = R.contrib[k] || 0, stacks = per[k] ? fmt(per[k].stacks, 1) : '<span class="muted">—</span>';
      return '<tr><td><strong>' + k + '</strong></td><td>' + fmt(cfg.w[k] * 100, 0) + '%</td><td>' + fmt(cfg.lamT[k], 2) + '</td><td>' + stacks + '</td><td>' + esc(effectNow(k, R)) + '</td><td class="num">' + (c > 0.0005 ? '+' + fmt(c * 100, 0) + '%' : '<span class="muted">—</span>') + '</td></tr>';
    }).join('');
    var statusPanel = '<section class="panel" style="margin-top:20px"><h3>Status effects against this enemy</h3>' + (rows ?
      '<div class="table-scroll" style="max-height:none"><table class="lib"><thead><tr><th>Status</th><th>Proc share</th><th>Procs/s</th><th>Avg stacks</th><th>Effect</th><th class="num">Kill speed gained</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="muted" style="margin:12px 0 0;font-size:.88rem">“Proc share” is how often each damage type is picked when a status procs. “Kill speed gained” compares this build with the same build if that status never procced, so it includes buffs like Viral, Corrosive and Magnetic.</p>'
      : '<p class="muted" style="padding-top:12px">This build barely procs any status effects (status chance ' + pct(cfg.sc, 1) + ').</p>') + '</section>';

    var simPanel = '<section class="panel" style="margin-top:20px"><h3>Fight simulation · ' + (state.T >= 120 ? state.T / 60 + ' min' : state.T + ' s') + '</h3><div id="simBox"><p class="muted" style="padding-top:12px">Running simulation…</p></div></section>';

    var off = R.modelled.filter(function (x) { return disabled.has(x.name); });
    var offPanel = '<section class="panel owned-panel" style="margin-top:20px"><h3 tabindex="-1">Mods you don’t own' + (off.length ? ' (' + off.length + ')' : '') + '</h3>' +
      (off.length ? '<p class="muted" style="margin:12px 0 0;font-size:.92rem">The autobuild skips these. Select one when you get it to bring it back.</p><div class="chips">' +
        off.map(function (x) { return '<button type="button" class="chip" data-act="enable" data-mod="' + esc(x.name) + '">' + esc(x.name) + ' · I have it now</button>'; }).join('') +
        '</div><p style="margin-top:14px"><button type="button" class="btn btn-ghost btn-sm" data-act="enable-all">I have all of them</button></p>'
        : '<p class="muted" style="margin:12px 0 0;font-size:.92rem">None. Use “I don’t have this” on any recommended mod and the autobuild will pick the next best one.</p>') + '</section>';

    var unused = LIB[R.fam].mods.filter(function (x) { return x.modeled === false; });
    var libHtml = '<h4 style="margin:6px 0 10px">Used by the autobuild (' + R.modelled.length + ')</h4><div class="table-scroll" style="max-height:420px">' + libTable(R.modelled) + '</div>' +
      (unused.length ? '<h4 style="margin:18px 0 10px">Listed but not used (' + unused.length + ')</h4><p class="muted" style="margin:0 0 10px;font-size:.9rem">Utility mods or mods without a verified value. They can’t be scored reliably, so the autobuild ignores them.</p><div class="table-scroll" style="max-height:420px">' + libTable(unused) + '</div>' : '');

    var how = '<details class="how"><summary>How the simulation works</summary><ul>' +
      '<li>The enemy’s stats come from the wiki’s base values and its Enemy Level Scaling formulas (health, shield, armor, Eximus bonus, Overguard). Weaknesses and resistances are the faction’s damage type modifiers.</li>' +
      '<li>Damage hits Overguard first, then shields, then health. Armor only reduces health damage; Toxin skips shields; Slash status damage ignores armor and weaknesses; Magnetic boosts shield and Overguard damage; Viral boosts health damage.</li>' +
      '<li>Every pellet rolls crit and status. The status type is chosen by each damage type’s share of the modded damage, so a mostly-Heat weapon mostly procs Heat.</li>' +
      '<li>Bleed, Burn, Poison, Shock and Gas deal their per-tick damage for 6 ticks and stack. Corrosive and Heat strip armor, Cold adds crit multiplier and Puncture adds crit chance, each with its stack cap.</li>' +
      '<li>Elements combine like in the game: mods are read left to right, top to bottom; only the first mod of each element sets its position; the weapon’s innate elements count as a 9th slot; the distinct elements then combine in pairs (1st + 2nd, 3rd + 4th).</li>' +
      '<li>The optimiser uses an analytic expected-value model (stacks are Poisson-distributed, and they build up from the moment the enemy spawns). The chart is a separate shot-by-shot simulation of the final build: when the enemy dies it respawns at once with fresh stacks, and kills are counted.</li>' +
      '<li>Not modelled: shield gate, shield regeneration, area effects, headshots, enemy abilities and Steel Path. Conditional mods are counted as always active at full stacks.</li></ul></details>';

    out.innerHTML = head + exhBanner(R) + enemyPanel(R) +
      (w.entries.length > 1 ? '<div class="attack-picker"><label class="label" for="attackSel">Attack mode</label><select id="attackSel" class="select">' +
        w.entries.map(function (x, i) { return '<option value="' + i + '"' + (i === state.idx ? ' selected' : '') + '>' + esc(x.AttackName || 'Normal Attack') + '</option>'; }).join('') + '</select></div>' : '') +
      '<div class="build-layout one"><section class="panel"><h3>Recommended mods · ' + GOALS[state.goal].label + '</h3><div class="slots">' + slots + '</div>' + elemNote + '</section>' +
      '<section class="panel"><h3>Stock vs. built</h3>' + cmp + headline + '</section></div>' +
      statusPanel + simPanel + offPanel +
      '<div class="notice"><strong>Estimate, not a game-accurate simulator.</strong> Uses max-rank standard mods only and ignores mod capacity, polarities, Rivens, arcanes and enemy abilities. Enemy base stats come from the wiki; the scaling formulas were derived by the community from in-game testing. Mod values marked ≈ were not re-checked against the wiki.</div>' +
      how + '<details class="how"><summary>Mod library · ' + esc(LIB[R.fam].label) + '</summary>' + libHtml + '</details>';

    var sel = document.getElementById('attackSel');
    if (sel) sel.addEventListener('change', function () { state.idx = parseInt(sel.value, 10); sync(); render(); });
    runSim(R);
  }

  function runSim(R) {
    var box = document.getElementById('simBox'), my = token;
    if (!box) return;
    setTimeout(function () {
      if (my !== token) return;
      var t0 = Date.now(), runs = state.T >= 120 ? 60 : 120, sim = F.fightSim(R.built.cfg, R.enemy, { T: state.T }, runs, state.seed), ms = Date.now() - t0;
      var ttk = R.built.ev.ttk, killsModel = state.T / ttk;
      box.innerHTML = '<div class="simstats"><div><span>Kills in ' + (state.T >= 120 ? state.T / 60 + ' min' : state.T + ' s') + '</span><strong>' + fmt(sim.kills, 1) + '</strong><small>' + sim.killsP10 + '–' + sim.killsP90 + ' typical</small></div>' +
        '<div><span>Time to kill (simulated)</span><strong>' + (sim.ttk === null ? 'no kills' : fmtTime(sim.ttk)) + '</strong>' + (sim.killedRuns < 1 && sim.ttk !== null ? '<small>only in ' + fmt(sim.killedRuns * 100, 0) + '% of runs</small>' : '') + '</div>' +
        '<div><span>Time to kill (model)</span><strong>' + fmtTime(ttk, R.built.ev.capped) + '</strong></div>' +
        '<div><span>Kills (model)</span><strong>' + fmt(killsModel, 1) + '</strong></div></div>' +
        chartSvg(sim, ttk) +
        '<p class="muted" style="font-size:.88rem;margin:6px 0 12px">' + runs + ' simulated fights (' + ms + ' ms). The simulated time to kill averages only enemies that died within the fight, so it reads low when kills are rare; the first magazine also fires before any reload.</p>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="resim">Run again</button>';
    }, 20);
  }

  function sync() {
    if (!state.w) return;
    try {
      var p = new URLSearchParams({ weapon: state.w.name, slot: state.w.slot, goal: state.goal, time: state.T, enemy: state.enemy, level: state.level });
      if (state.eximus) p.set('eximus', '1');
      if (state.enemy === CUSTOM) { var c = state.custom; p.set('cf', c.faction); p.set('ch', c.health); p.set('cs', c.shield); p.set('ca', c.armor); p.set('cb', c.base); }
      if (!state.reload) p.set('reload', '0');
      if (state.exh) { p.set('exh', '1'); p.set('budget', state.budget); }
      if (state.idx !== state.w.mainIdx) p.set('attack', state.idx);
      history.replaceState(null, '', location.pathname + '?' + p.toString());
    } catch (e) { /* file:// restrictions */ }
  }
  function choose(w, idx) {
    state.w = w; state.idx = idx; input.value = w.name;
    document.title = 'Autobuild · ' + w.name + ' · Warframe Autobuild';
    sync(); render();
  }

  /* ---------- controls ---------- */
  var enemySel = document.getElementById('enemySel'), levelIn = document.getElementById('levelIn');
  (function fillEnemyControls() {
    var groups = {};
    ED.enemies.forEach(function (e) { (groups[e.faction] = groups[e.faction] || []).push(e); });
    enemySel.innerHTML = Object.keys(ED.factions).filter(function (f) { return groups[f]; }).map(function (f) {
      return '<optgroup label="' + esc(f) + '">' + groups[f].map(function (e) { return '<option value="' + esc(e.name) + '">' + esc(e.name) + '</option>'; }).join('') + '</optgroup>';
    }).join('') + '<optgroup label="Other"><option value="' + CUSTOM + '">Custom enemy…</option></optgroup>';
    document.getElementById('cFaction').innerHTML = Object.keys(ED.factions).map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + '</option>'; }).join('');
    document.getElementById('levelChips').innerHTML = [30, 60, 100, 150, 200, 300].map(function (l) { return '<button type="button" class="chip" data-level="' + l + '">Level ' + l + '</button>'; }).join('');
  })();
  function paintControls() {
    Array.prototype.forEach.call(document.querySelectorAll('#goalSeg .seg'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-goal') === state.goal)); });
    Array.prototype.forEach.call(document.querySelectorAll('#timeSeg .seg'), function (b) { b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-time'), 10) === state.T)); });
    document.getElementById('goalHint').textContent = GOALS[state.goal].hint;
    document.getElementById('reloadSwitch').checked = state.reload;
    document.getElementById('exhSwitch').checked = state.exh;
    var bs = document.getElementById('exhBudget'); bs.hidden = !state.exh; bs.value = state.budget;
    enemySel.value = state.enemy; levelIn.value = state.level; document.getElementById('eximusSwitch').checked = state.eximus;
    var cb = document.getElementById('customBox'); cb.hidden = state.enemy !== CUSTOM;
    var c = state.custom;
    document.getElementById('cFaction').value = c.faction; document.getElementById('cHealth').value = c.health; document.getElementById('cShield').value = c.shield;
    document.getElementById('cArmor').value = c.armor; document.getElementById('cBase').value = c.base;
    var def = state.enemy === CUSTOM ? null : ED.enemies.filter(function (e) { return e.name === state.enemy; })[0];
    document.getElementById('enemyHint').textContent = def
      ? def.faction + ' · base ' + fmt(def.health) + ' health' + (def.shield ? ', ' + fmt(def.shield) + ' shield' : '') + (def.armor ? ', ' + fmt(def.armor) + ' armor' : '') + ' at level ' + def.baseLevel + (def.verified ? '.' : ' (health not re-checked on the wiki).') + ' Stats scale with the level you choose.'
      : 'Enter the enemy’s base stats at its base level; they scale with the faction’s formulas.';
    Array.prototype.forEach.call(document.querySelectorAll('#levelChips .chip'), function (b) { b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-level'), 10) === state.level)); });
  }
  function changed() { paintControls(); sync(); render(); }
  document.getElementById('goalSeg').addEventListener('click', function (ev) { var b = ev.target.closest('.seg'); if (!b) return; state.goal = b.getAttribute('data-goal'); changed(); });
  document.getElementById('timeSeg').addEventListener('click', function (ev) { var b = ev.target.closest('.seg'); if (!b) return; state.T = parseInt(b.getAttribute('data-time'), 10); changed(); });
  enemySel.addEventListener('change', function () { state.enemy = enemySel.value; changed(); });
  levelIn.addEventListener('change', function () { var v = parseInt(levelIn.value, 10); state.level = isFinite(v) ? Math.min(9999, Math.max(1, v)) : state.level; changed(); });
  document.getElementById('levelChips').addEventListener('click', function (ev) { var b = ev.target.closest('[data-level]'); if (!b) return; state.level = parseInt(b.getAttribute('data-level'), 10); changed(); });
  document.getElementById('eximusSwitch').addEventListener('change', function (ev) { state.eximus = ev.target.checked; changed(); });
  [['cFaction', 'faction', false], ['cHealth', 'health', true], ['cShield', 'shield', true], ['cArmor', 'armor', true], ['cBase', 'base', true]].forEach(function (f) {
    document.getElementById(f[0]).addEventListener('change', function (ev) {
      var v = f[2] ? parseInt(ev.target.value, 10) : ev.target.value;
      if (f[2]) v = isFinite(v) ? Math.max(f[1] === 'health' || f[1] === 'base' ? 1 : 0, v) : state.custom[f[1]];
      state.custom[f[1]] = v; changed();
    });
  });
  document.getElementById('exhSwitch').addEventListener('change', function (ev) { state.exh = ev.target.checked; changed(); });
  document.getElementById('exhBudget').addEventListener('change', function (ev) { state.budget = ev.target.value; sync(); render(); });
  document.getElementById('reloadSwitch').addEventListener('change', function (ev) { state.reload = ev.target.checked; changed(); });

  out.addEventListener('click', function (ev) {
    var act = ev.target.closest('[data-act]');
    if (act) {
      var a = act.getAttribute('data-act'), n = act.getAttribute('data-mod');
      if (a === 'cancel-exh') { if (activeJob) activeJob.cancel(); return; }
      if (a === 'resim') {
        state.seed = (state.seed * 7919 + 13) % 1000003;
        var R = cache.get(cacheKey());
        if (R) { document.getElementById('simBox').innerHTML = '<p class="muted" style="padding-top:12px">Running simulation…</p>'; runSim(R); }
        return;
      }
      if (a === 'disable') disabled.add(n);
      else if (a === 'enable') disabled.delete(n);
      else if (a === 'enable-all') disabled.clear();
      saveDisabled(); render();
      return;
    }
    var chip = ev.target.closest('.chip');
    if (chip && chip.getAttribute('data-key')) { var cw = W.byKey.get(chip.getAttribute('data-key')); choose(cw, cw.mainIdx); }
  });
  W.combobox({ input: input, list: document.getElementById('weaponList'), onSelect: function (w) { choose(w, w.mainIdx); } });
  document.getElementById('clearBtn').addEventListener('click', function () { input.value = ''; state.w = null; token++; render(); input.focus(); });

  paintControls();
  if (W.missingData()) { out.innerHTML = '<div class="empty"><h2>Weapon data not found</h2><p>Make sure the data/ folder sits next to this page.</p></div>'; return; }
  var w0 = W.findFromParams(params);
  if (w0) { var ai = parseInt(params.get('attack'), 10); choose(w0, isNaN(ai) ? w0.mainIdx : ai); } else render();
  window.__WF_BUILD = { optimize: optimize, context: context, finish: finish, state: state, LIB: LIB, startExhaustive: startExhaustive };
})();
