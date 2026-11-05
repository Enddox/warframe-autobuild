/* Mod autobuild: searches the mod library with a status-effect combat model (see sim.js). */
(function () {
  'use strict';
  var W = WF, S = WFSim, esc = W.esc, fmt = W.fmt, pct = W.pct;
  var params = new URLSearchParams(location.search);
  var out = document.getElementById('result');
  var input = document.getElementById('weaponSearch');
  var SLOT_COUNT = 8, MAX_ELEMENTS = 4;

  var LIB = (window.WARFRAME_MODS && window.WARFRAME_MODS.families) || null;
  if (!LIB) {
    out.innerHTML = '<div class="empty"><h2>Mod data not found</h2><p>Make sure data/mods.js sits next to the other data files.</p></div>';
    return;
  }
  var GOALS = {
    dps: { label: 'Max DPS', hint: 'Highest average damage per second, including every status effect.' },
    crit: { label: 'Crit focus', hint: 'Maximise critical effectiveness first, then total DPS.' },
    status: { label: 'Status focus', hint: 'Maximise status procs per second first, then total DPS.' }
  };
  var TIMES = [10, 30, 60], ARMORS = [0, 300, 1000, 3000];
  var STORE_KEY = 'wf-disabled-mods';
  var disabled = new Set();
  try { JSON.parse(localStorage.getItem(STORE_KEY) || '[]').forEach(function (n) { disabled.add(n); }); } catch (e) { /* storage unavailable */ }
  function saveDisabled() { try { localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(disabled))); } catch (e) { /* storage unavailable */ } }

  function pick(v, list, d) { v = parseInt(v, 10); return list.indexOf(v) >= 0 ? v : d; }
  var state = {
    w: null, idx: 0, goal: GOALS[params.get('goal')] ? params.get('goal') : 'dps',
    T: pick(params.get('time'), TIMES, 30), armor: pick(params.get('armor'), ARMORS, 300), reload: params.get('reload') !== '0', seed: 1
  };
  var token = 0, cache = new Map();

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
    add(m.dmgPerStatus, 'damage per status type'); add(m.cc, 'crit chance'); add(m.cd, 'crit damage');
    add(m.sc, 'status'); add(m.ms, 'multishot');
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

  function optimize(base, lib, goal, env, opts) {
    function score(mods) { return S.evaluateBuild(base, mods, env, goal, opts).score; }
    var chosen = [], cur = score(chosen);
    while (chosen.length < SLOT_COUNT) {
      var best = null, bestScore = cur;
      lib.forEach(function (mod) {
        if (chosen.indexOf(mod) >= 0 || conflicts(mod, chosen) || (mod.elem && elemCount(chosen) >= MAX_ELEMENTS)) return;
        var sc = score(chosen.concat(mod));
        if (S.better(sc, bestScore)) { best = mod; bestScore = sc; }
      });
      if (!best) break;
      chosen.push(best); cur = bestScore;
    }
    // local search: swap one chosen mod for an unused one while it helps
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
      if (!improved) break;
    }
    return chosen;
  }

  function without(cfg, type) {            // same build, but this status never procs
    var c = Object.assign({}, cfg); c.lamT = Object.assign({}, cfg.lamT); c.lamT[type] = 0; return c;
  }
  function modApplies(mod, w, e) {
    if (mod.requiresTrigger) {
      var trig = (e && e.Trigger) || (w && w.main && w.main.Trigger) || '';
      if (trig.indexOf(mod.requiresTrigger) === -1) return false;
    }
    return true;
  }
  function analyse(w, idx) {
    var e = w.entries[idx], m = W.calc(e, w.slot), base = S.prepare(e, m, w.slot);
    var fam = familyFor(w), modelled = LIB[fam].mods.filter(function (x) { return x.modeled !== false; });
    var lib = modelled.filter(function (x) { return !disabled.has(x.name) && modApplies(x, w, e); });
    var opts = { reload: state.reload };
    var fastEnv = { armor: state.armor, T: state.T, steps: 16 }, fineEnv = { armor: state.armor, T: state.T, steps: 48, detail: true };
    var chosen = optimize(base, lib, state.goal, fastEnv, opts);
    var built = S.evaluateBuild(base, chosen, fineEnv, state.goal, opts);
    var stock = S.evaluateBuild(base, [], fineEnv, state.goal, opts);
    var noProcs = Object.assign({}, built.cfg); noProcs.lamT = {}; S.TYPES.forEach(function (k) { noProcs.lamT[k] = 0; });
    var evNone = S.evaluate(noProcs, { armor: state.armor, T: state.T, steps: 48 });
    var contrib = {};
    S.TYPES.forEach(function (k) {
      if (built.cfg.lamT[k] > 1e-6) contrib[k] = built.ev.dps - S.evaluate(without(built.cfg, k), { armor: state.armor, T: state.T, steps: 48 }).dps;
    });
    return { w: w, e: e, m: m, base: base, modelled: modelled, lib: lib, chosen: built.mods, built: built, stock: stock, evNone: evNone, contrib: contrib, fam: fam };
  }

  /* ---------- rendering ---------- */
  var STATUS_TEXT = {
    Slash: 'Bleed: 35% of base damage per tick × 6, ignores armor',
    Heat: 'Burn: 50% per tick × 6, strips 50% armor while active',
    Toxin: 'Poison: 50% per tick × 6',
    Electricity: 'Shock: 50% per tick × 6',
    Gas: 'Gas cloud: 50% per tick × 6, max 10 stacks',
    Blast: 'Detonates for 30% of base damage after 1.5 s',
    Viral: 'Raises health damage taken (+100%, +25% per stack, max +325%)',
    Corrosive: 'Strips armor (26%, +6% per stack, max 80%)',
    Cold: 'Raises crit multiplier taken (+0.1, +0.05 per stack, max +0.5; freeze at 10)',
    Puncture: 'Raises your crit chance (+5% per stack, max +25%)'
  };
  function effectNow(k, st) {
    if (!st) return STATUS_TEXT[k] || 'No damage effect modelled';
    if (k === 'Viral') return 'Health damage ×' + fmt(st.viralE, 2) + ' on average';
    if (k === 'Corrosive') return 'Armor −' + fmt(st.eCorr * 100, 0) + '% on average';
    if (k === 'Heat') return 'Burns 50%/tick ×6; armor −50% for ' + fmt(st.pHeat * 100, 0) + '% of the time';
    if (k === 'Cold') return 'Crit multiplier +' + fmt(st.eCold, 2) + ' on average';
    if (k === 'Puncture') return 'Crit chance +' + fmt(st.ePun * 100, 0) + '% on average';
    return STATUS_TEXT[k] || 'No damage effect modelled';
  }
  function line(label, a, b, f, cls, higherBetter) {
    var d = '<span class="muted">—</span>';
    if (a > 0 && b > a * 1.0005) d = '<span class="up">+' + fmt((b / a - 1) * 100, 0) + '%</span>';
    else if (a > 0 && b < a * 0.9995 && higherBetter === false) d = '<span class="muted">' + fmt((b / a - 1) * 100, 0) + '%</span>';
    else if (a > 0 && b < a * 0.9995) d = '<span class="down">' + fmt((b / a - 1) * 100, 0) + '%</span>';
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

  function chartSvg(sim, model) {
    var Wd = 640, Ht = 240, L = 54, R = 12, Tp = 14, B = 30, n = sim.mean.length;
    var ymax = 0; sim.p90.concat(sim.mean, model).forEach(function (v) { if (v > ymax) ymax = v; });
    ymax = ymax * 1.08 || 1;
    function X(i) { return L + (i + 0.5) / n * (Wd - L - R); }
    function Y(v) { return Tp + (1 - v / ymax) * (Ht - Tp - B); }
    var band = sim.p90.map(function (v, i) { return X(i) + ',' + Y(v); }).concat(sim.p10.map(function (v, i) { return X(n - 1 - i) + ',' + Y(sim.p10[n - 1 - i]); })).join(' ');
    var mean = sim.mean.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' ');
    var mod = model.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' ');
    var grid = '', ticks = 4, xs = '';
    for (var g = 0; g <= ticks; g++) { var v = ymax * g / ticks; grid += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="ax">' + fmt(v, 0) + '</text>'; }
    var step = n <= 12 ? 2 : n <= 30 ? 5 : 10;
    for (var s = 0; s <= n; s += step) xs += '<text x="' + (L + s / n * (Wd - L - R)) + '" y="' + (Ht - 8) + '" text-anchor="middle" class="ax">' + s + ' s</text>';
    return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" class="chart" role="img" aria-label="Simulated damage per second over ' + n + ' seconds">' + grid + xs +
      '<polygon points="' + band + '" class="band"/><polyline points="' + mod + '" class="mdl"/><polyline points="' + mean + '" class="avg"/></svg>' +
      '<p class="legend"><span><i class="k-avg"></i>Simulation average</span><span><i class="k-band"></i>10–90% of runs</span><span><i class="k-mdl"></i>Analytic model</span></p>';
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
    out.innerHTML = head + '<div class="empty"><h2>Simulating builds…</h2><p>Testing mod combinations against the status-effect model.</p></div>';
    setTimeout(function () {
      if (my !== token) return;
      var key = [w.key, state.idx, state.goal, state.T, state.armor, state.reload, Array.from(disabled).sort().join('|')].join('#');
      var R = cache.get(key);
      if (!R) { R = analyse(w, state.idx); cache.set(key, R); if (cache.size > 12) cache.delete(cache.keys().next().value); }
      draw(R, head);
      out.removeAttribute('aria-busy');
    }, 30);
  }

  function draw(R, head) {
    var w = R.w, cfg = R.built.cfg, ev = R.built.ev, sCfg = R.stock.cfg, sEv = R.stock.ev, melee = w.slot === 'Melee';
    var slots = '';
    for (var i = 0; i < SLOT_COUNT; i++) {
      var c = R.chosen[i];
      slots += c ? '<div class="slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">' + esc(c.name) + (c.verified ? '' : ' <span class="muted" title="Value not re-checked against the wiki">≈</span>') + '</span><span class="fx">' + fxText(c) + '</span><button type="button" class="own-btn" data-act="disable" data-mod="' + esc(c.name) + '">I don’t have this</button></div>'
        : '<div class="slot empty-slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">Free — no further gain from the mod library</span></div>';
    }
    var elems = Object.keys(cfg.modEl).map(function (k) { return k + ' +' + Math.round(cfg.modEl[k] * 100) + '%'; });
    var elemNote = elems.length ? '<p class="muted" style="margin-top:14px;font-size:.9rem">Elements formed by your mods: ' + esc(elems.join(', ')) + '. Mod order matters because elements combine in pairs; the autobuild picks the best pairing.</p>' : '';

    var f0 = function (v) { return fmt(v, 0); };
    var cmp = '<table class="cmp"><thead><tr><th scope="col">Stat</th><th scope="col">Stock</th><th scope="col">Built</th><th scope="col">Change</th></tr></thead><tbody>' +
      line('Total DPS (' + state.T + ' s fight)', sEv.dps, ev.dps, f0, 'key') +
      line('From direct hits', sEv.direct, ev.direct, f0) +
      line('From status effects', sEv.dot, ev.dot, f0) +
      line('Status procs / s', sCfg.lam, cfg.lam, function (v) { return fmt(v, 2); }) +
      line('Crit chance', sCfg.cc, cfg.cc, function (v) { return pct(v, 1); }) +
      line('Crit multiplier', sCfg.cm, cfg.cm, function (v) { return fmt(v, 2) + '×'; }) +
      line('Status chance', sCfg.sc, cfg.sc, function (v) { return pct(v, 1); }) +
      (melee ? '' : line('Pellets per shot', sCfg.P, cfg.P, function (v) { return fmt(v, 2); })) +
      line(melee ? 'Attack speed' : 'Fire rate', sCfg.rate, cfg.rate, function (v) { return fmt(v, 2); }) +
      (cfg.mag ? line('Magazine', sCfg.mag, cfg.mag, f0) + line('Reload time (s)', sCfg.reload, cfg.reload, function (v) { return fmt(v, 2); }, '', false) : '') +
      '</tbody></table>';
    var lift = R.evNone.dps > 0 ? (ev.dps / R.evNone.dps - 1) * 100 : 0;
    var headline = '<p class="muted" style="margin:14px 0 0;font-size:.92rem">Status effects add <strong style="color:var(--text)">' + fmt(lift, 0) + '%</strong> to this build’s DPS (' + fmt(R.evNone.dps, 0) + ' → ' + fmt(ev.dps, 0) + ').</p>';

    // status table
    var types = S.TYPES.filter(function (k) { return cfg.lamT[k] > 1e-6; }).sort(function (a, b) { return (R.contrib[b] || 0) - (R.contrib[a] || 0); });
    var st = ev.steady ? ev.steady.state : null, per = ev.steady ? ev.steady.perType : {};
    var rows = types.map(function (k) {
      var c = R.contrib[k] || 0, share = ev.dps > 0 ? c / ev.dps * 100 : 0;
      var stacks = per[k] ? fmt(per[k].stacks, 1) : '<span class="muted">—</span>';
      return '<tr><td><strong>' + k + '</strong></td><td>' + fmt(cfg.w[k] * 100, 0) + '%</td><td>' + fmt(cfg.lamT[k], 2) + '</td><td>' + stacks + '</td><td>' + esc(effectNow(k, st)) + '</td><td class="num">' + (c > 0.5 ? '+' + fmt(c, 0) + ' <span class="muted">(' + fmt(share, 0) + '%)</span>' : '<span class="muted">—</span>') + '</td></tr>';
    }).join('');
    var statusPanel = '<section class="panel" style="margin-top:20px"><h3>Status effects in this build</h3>' + (rows ?
      '<div class="table-scroll" style="max-height:none"><table class="lib"><thead><tr><th>Status</th><th>Proc share</th><th>Procs/s</th><th>Avg stacks</th><th>Effect</th><th class="num">DPS gained</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="muted" style="margin:12px 0 0;font-size:.88rem">“Proc share” is how often each damage type is picked when a status procs. “DPS gained” is the build’s DPS minus its DPS if that status never procced, so it includes buffs like Viral and Corrosive.</p>'
      : '<p class="muted" style="padding-top:12px">This build barely procs any status effects (status chance ' + pct(cfg.sc, 1) + ').</p>') + '</section>';

    var simPanel = '<section class="panel" style="margin-top:20px"><h3>Fight simulation</h3><div id="simBox"><p class="muted" style="padding-top:12px">Running simulation…</p></div></section>';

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
      '<li>Every pellet rolls crit and status. The status type is chosen by each damage type’s share of the modded damage, so a mostly-Heat weapon mostly procs Heat.</li>' +
      '<li>Bleed, Burn, Poison, Shock and Gas deal their per-tick damage for 6 ticks and stack. Slash ignores armor; the others don’t.</li>' +
      '<li>Viral multiplies health damage, Corrosive and Heat strip armor, Cold adds crit multiplier and Puncture adds crit chance, each with its stack cap.</li>' +
      '<li>Elemental mods combine in pairs, in order (Cold + Toxin → Viral, Heat + Toxin → Gas…). The autobuild tries the possible pairings.</li>' +
      '<li>The optimiser uses an analytic expected-value model (stacks are Poisson-distributed). The chart is a separate shot-by-shot simulation of the final build that checks it.</li>' +
      '<li>Assumptions: single target, no shields, neutral health type, status chance capped at 100% per pellet, area effects ignored, Heat stacks treated like other burns. Conditional mods are counted as always active at full stacks.</li></ul></details>';

    out.innerHTML = head +
      (w.entries.length > 1 ? '<div class="attack-picker"><label class="label" for="attackSel">Attack mode</label><select id="attackSel" class="select">' +
        w.entries.map(function (x, i) { return '<option value="' + i + '"' + (i === state.idx ? ' selected' : '') + '>' + esc(x.AttackName || 'Normal Attack') + '</option>'; }).join('') + '</select></div>' : '') +
      '<div class="build-layout"><section class="panel"><h3>Recommended mods · ' + GOALS[state.goal].label + '</h3><div class="slots">' + slots + '</div>' + elemNote + '</section>' +
      '<section class="panel"><h3>Stock vs. built</h3>' + cmp + headline + '</section></div>' +
      statusPanel + simPanel + offPanel +
      '<div class="notice"><strong>Estimate, not a game-accurate simulator.</strong> Uses max-rank standard mods only and ignores mod capacity, polarities, Rivens, arcanes, faction bonuses and enemy health types. Conditional mods (Galvanized, on-kill, while-aiming) are counted as always active at full stacks. Mod values marked ≈ were not re-checked against the wiki.</div>' +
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
      var env = { armor: state.armor, T: state.T, steps: 48 };
      var t0 = Date.now(), runs = 150, sim = S.simulate(R.built.cfg, env, runs, state.seed);
      var model = S.profile(R.built.cfg, env, Math.ceil(state.T));
      var ms = Date.now() - t0;
      box.innerHTML = '<div class="simstats"><div><span>Simulated DPS</span><strong>' + fmt(sim.dps, 0) + '</strong></div><div><span>Model DPS</span><strong>' + fmt(R.built.ev.dps, 0) + '</strong></div>' +
        '<div><span>Damage in ' + state.T + ' s</span><strong>' + fmt(sim.total, 0) + '</strong></div><div><span>Typical range (10–90%)</span><strong>' + fmt(sim.totalP10, 0) + ' – ' + fmt(sim.totalP90, 0) + '</strong></div></div>' +
        chartSvg(sim, model) +
        '<p class="muted" style="font-size:.88rem;margin:6px 0 12px">' + runs + ' simulated fights (' + ms + ' ms). The first magazine fires before any reload, so the simulation can sit a few percent above the model in short fights.</p>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="resim">Run again</button>';
    }, 20);
  }

  function sync() {
    if (!state.w) return;
    try {
      var p = new URLSearchParams({ weapon: state.w.name, slot: state.w.slot, goal: state.goal, time: state.T, armor: state.armor });
      if (!state.reload) p.set('reload', '0');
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
  function paintControls() {
    Array.prototype.forEach.call(document.querySelectorAll('#goalSeg .seg'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-goal') === state.goal)); });
    Array.prototype.forEach.call(document.querySelectorAll('#timeSeg .seg'), function (b) { b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-time'), 10) === state.T)); });
    document.getElementById('goalHint').textContent = GOALS[state.goal].hint;
    document.getElementById('armorSel').value = String(state.armor);
    document.getElementById('reloadSwitch').checked = state.reload;
  }
  document.getElementById('goalSeg').addEventListener('click', function (ev) {
    var b = ev.target.closest('.seg'); if (!b) return;
    state.goal = b.getAttribute('data-goal'); paintControls(); sync(); render();
  });
  document.getElementById('timeSeg').addEventListener('click', function (ev) {
    var b = ev.target.closest('.seg'); if (!b) return;
    state.T = parseInt(b.getAttribute('data-time'), 10); paintControls(); sync(); render();
  });
  document.getElementById('armorSel').addEventListener('change', function (ev) { state.armor = parseInt(ev.target.value, 10); sync(); render(); });
  document.getElementById('reloadSwitch').addEventListener('change', function (ev) { state.reload = ev.target.checked; sync(); render(); });

  out.addEventListener('click', function (ev) {
    var act = ev.target.closest('[data-act]');
    if (act) {
      var a = act.getAttribute('data-act'), n = act.getAttribute('data-mod');
      if (a === 'resim') { state.seed = (state.seed * 7919 + 13) % 1000003; var R = cache.get([state.w.key, state.idx, state.goal, state.T, state.armor, state.reload, Array.from(disabled).sort().join('|')].join('#')); if (R) { document.getElementById('simBox').innerHTML = '<p class="muted" style="padding-top:12px">Running simulation…</p>'; runSim(R); } return; }
      if (a === 'disable') disabled.add(n);
      else if (a === 'enable') disabled.delete(n);
      else if (a === 'enable-all') disabled.clear();
      saveDisabled(); render();
      return;
    }
    var chip = ev.target.closest('.chip');
    if (chip) { var cw = W.byKey.get(chip.getAttribute('data-key')); choose(cw, cw.mainIdx); }
  });
  W.combobox({ input: input, list: document.getElementById('weaponList'), onSelect: function (w) { choose(w, w.mainIdx); } });
  document.getElementById('clearBtn').addEventListener('click', function () { input.value = ''; state.w = null; token++; render(); input.focus(); });

  paintControls();
  if (W.missingData()) { out.innerHTML = '<div class="empty"><h2>Weapon data not found</h2><p>Make sure the data/ folder sits next to this page.</p></div>'; return; }
  var w0 = W.findFromParams(params);
  if (w0) { var ai = parseInt(params.get('attack'), 10); choose(w0, isNaN(ai) ? w0.mainIdx : ai); } else render();
  window.__WF_BUILD = { optimize: optimize, analyse: analyse, state: state, LIB: LIB };
})();
