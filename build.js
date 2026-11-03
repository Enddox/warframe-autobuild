/* Mod autobuild: greedy search over a small library of max-rank standard mods. */
(function () {
  'use strict';
  var W = WF, esc = W.esc, fmt = W.fmt, pct = W.pct;
  var params = new URLSearchParams(location.search);
  var out = document.getElementById('result');
  var input = document.getElementById('weaponSearch');
  var SLOT_COUNT = 8;

  var LIB = (window.WARFRAME_MODS && window.WARFRAME_MODS.families) || null;
  if (!LIB) {
    out.innerHTML = '<div class="empty"><h2>Mod data not found</h2><p>Make sure data/mods.js sits next to the other data files.</p></div>';
    return;
  }
  var GOALS = {
    dps: { label: 'Max DPS', hint: 'Highest average damage per second.' },
    crit: { label: 'Crit focus', hint: 'Maximise critical effectiveness first, then DPS.' },
    status: { label: 'Status focus', hint: 'Maximise status procs per second first, then DPS.' }
  };
  var state = { w: null, idx: 0, goal: GOALS[params.get('goal')] ? params.get('goal') : 'dps' };

  function familyFor(w) {
    if (w.slot === 'Melee') return 'melee';
    if (w.slot === 'Secondary') return 'pistol';
    return w.cls === 'Shotgun' ? 'shotgun' : 'rifle';
  }
  function fxText(m) {
    var p = [];
    function add(v, label) { if (v) p.push((v > 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + '% ' + label); }
    add(m.dmg, 'damage'); add(m.elem, 'elemental'); add(m.cc, 'crit chance'); add(m.cd, 'crit damage');
    add(m.sc, 'status'); add(m.ms, 'multishot');
    add(m.fr, state.w && state.w.slot === 'Melee' ? 'attack speed' : 'fire rate');
    return p.join(' · ');
  }

  /* All additive bonuses of the same kind stack together, then multiply the base stat (as in game). */
  function stats(base, mods) {
    var b = { dmg: 0, crit: 0, cd: 0, sc: 0, ms: 0, fr: 0 };
    mods.forEach(function (m) {
      b.dmg += (m.dmg || 0) + (m.elem || 0); b.cc += m.cc || 0; b.cd += m.cd || 0; b.sc += m.sc || 0; b.ms += m.ms || 0; b.fr += m.fr || 0;
    });
    var cc = base.cc * (1 + b.cc), cm = base.cm * (1 + b.cd), sc = base.sc * (1 + b.sc);
    var ms = base.ms * (1 + b.ms), rate = base.rate * (1 + b.fr);
    var critEff = 1 + cc * (cm - 1);
    var perShot = base.baseShot * (1 + b.dmg) * (1 + b.ms) * critEff;
    var procsShot = Math.min(sc, 1) * ms;
    return { cc: cc, cm: cm, sc: sc, ms: ms, rate: rate, critEff: critEff, perShot: perShot, dps: perShot * rate, procs: procsShot * rate };
  }
  function baseOf(m) { return { cc: m.cc, cm: m.cm, sc: m.sc, ms: m.ms, rate: m.rate, baseShot: m.baseShot }; }
  function scoreOf(s, goal) { return goal === 'crit' ? [s.critEff, s.dps] : goal === 'status' ? [s.procs, s.dps] : [s.dps]; }
  function better(a, b) {            // is score a strictly better than b (relative tolerance)?
    for (var i = 0; i < a.length; i++) {
      var tol = 1e-9 * Math.max(1, Math.abs(a[i]), Math.abs(b[i]));
      if (a[i] > b[i] + tol) return true;
      if (a[i] < b[i] - tol) return false;
    }
    return false;
  }
  function scoresEqual(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      var tol = 1e-9 * Math.max(1, Math.abs(a[i]), Math.abs(b[i]));
      if (Math.abs(a[i] - b[i]) > tol) return false;
    }
    return true;
  }
  function conflicts(mod, chosen) {
    return chosen.some(function (c) {
      return (mod.excludes || []).indexOf(c.name) >= 0 || (c.excludes || []).indexOf(mod.name) >= 0;
    });
  }
  function greedy(base, lib, goal) {
    var chosen = [], elems = 0, cur = scoreOf(stats(base, chosen), goal);
    while (chosen.length < SLOT_COUNT) {
      var best = null, bestScore = cur;
      lib.forEach(function (mod) {
        if (chosen.indexOf(mod) >= 0) return;
        if (conflicts(mod, chosen)) return;
        if (mod.type === 'elem' && elems >= 2) return;    // elementals combine; keep the build to two
        var sc = scoreOf(stats(base, chosen.concat(mod)), goal);
        // First pick any mod that strictly improves score.
        // If none improves, keep the first mod that does not make things worse (fills remaining slots).
        if (better(sc, bestScore) || (scoresEqual(sc, bestScore) && best === null)) {
          best = mod; bestScore = sc;
        }
      });
      if (!best) break;   // nothing improves nor maintains score; stop
      chosen.push(best); if (best.type === 'elem') elems++; cur = bestScore;
    }
    return chosen;
  }

  /* Greedy search can lock in one side of a conflict too early, so try every way of resolving
     the exclusions (keep A or keep B) and keep whichever finished build scores best. */
  function autobuild(base, lib, goal) {
    var variants = [lib];
    lib.forEach(function (mod) {
      (mod.excludes || []).forEach(function (name) {
        variants.push(lib.filter(function (x) { return x !== mod; }));
        variants.push(lib.filter(function (x) { return x.name !== name; }));
      });
    });
    var best = null, bestScore = null;
    variants.forEach(function (v) {
      var chosen = greedy(base, v, goal), sc = scoreOf(stats(base, chosen), goal);
      if (!best || better(sc, bestScore)) { best = chosen; bestScore = sc; }
    });
    return best;
  }

  function render() {
    var w = state.w;
    if (!w) {
      out.innerHTML = '<div class="empty"><h2>Choose a weapon to generate a build</h2><p>Search above, or try one of these:</p><div class="chips" style="justify-content:center">' +
        ['Soma Prime', 'Braton', 'Lex Prime', 'Kunai', 'Skana Prime', 'Tigris Prime'].map(function (n) {
          var x = W.all.filter(function (a) { return a.name === n; })[0];
          return x ? '<button type="button" class="chip" data-key="' + esc(x.key) + '">' + esc(x.name) + '</button>' : '';
        }).join('') + '</div></div>';
      return;
    }
    var e = w.entries[state.idx], m = W.calc(e, w.slot);
    var head = '<div class="weapon-head"><div><h2>' + esc(w.name) + '</h2><div class="meta">' + W.badges(w) + '<span>' + esc(w.cls || '') + '</span></div></div>' +
      '<a class="btn btn-ghost" href="' + esc(W.weaponUrl(w)) + '">View full stats</a></div>';
    if (/exalted/i.test(w.cls)) {
      out.innerHTML = head + '<div class="empty"><h2>Exalted weapons can’t be modded</h2><p>They are powered by their Warframe, so standard weapon mods don’t apply.</p></div>';
      return;
    }
    if (!m.expDmg || !m.rate) {
      out.innerHTML = head + '<div class="empty"><h2>Not enough data for this attack</h2><p>Pick another attack mode to build for.</p></div>';
      return;
    }
    var fam = familyFor(w), lib = LIB[fam].mods, base = baseOf(m);
    var chosen = autobuild(base, lib, state.goal);
    var a = stats(base, []), b = stats(base, chosen);

    var slots = '';
    for (var i = 0; i < SLOT_COUNT; i++) {
      var c = chosen[i];
      slots += c ? '<div class="slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">' + esc(c.name) + (c.verified ? '' : ' <span class="muted" title="Value not re-checked against the wiki">≈</span>') + '</span><span class="fx">' + fxText(c) + '</span></div>'
        : '<div class="slot empty-slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">Free — no further gain from the mod library</span></div>';
    }
    function d(x, y) { return y > x * 1.0005 ? '<span class="up">+' + fmt((y / x - 1) * 100, 0) + '%</span>' : '<span class="muted">—</span>'; }
    function line(label, x, y, f, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td><td>' + f(x) + '</td><td>' + f(y) + '</td><td>' + d(x, y) + '</td></tr>'; }
    var melee = w.slot === 'Melee';
    var cmp = '<table class="cmp"><thead><tr><th scope="col">Stat</th><th scope="col">Stock</th><th scope="col">Built</th><th scope="col">Change</th></tr></thead><tbody>' +
      line('Expected DPS', a.dps, b.dps, function (v) { return fmt(v, 0); }, 'key') +
      line('Damage per ' + (melee ? 'hit' : 'shot'), a.perShot, b.perShot, function (v) { return fmt(v, 0); }) +
      line('Crit chance', a.cc, b.cc, function (v) { return pct(v, 1); }) +
      line('Crit multiplier', a.cm, b.cm, function (v) { return fmt(v, 2) + '×'; }) +
      line('Status chance', a.sc, b.sc, function (v) { return pct(v, 1); }) +
      (melee ? '' : line('Multishot', a.ms, b.ms, function (v) { return fmt(v, 2); })) +
      line(melee ? 'Attack speed' : 'Fire rate', a.rate, b.rate, function (v) { return fmt(v, 2); }) +
      line('Status procs / s', a.procs, b.procs, function (v) { return fmt(v, 2); }) + '</tbody></table>';

    var libRows = lib.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td>' + fxText(x) + '</td><td>' + (x.verified ? 'Checked' : 'Not re-checked') + '</td></tr>'; }).join('');
    out.innerHTML = head +
      (w.entries.length > 1 ? '<div class="attack-picker"><label class="label" for="attackSel">Attack mode</label><select id="attackSel" class="select">' +
        w.entries.map(function (x, i) { return '<option value="' + i + '"' + (i === state.idx ? ' selected' : '') + '>' + esc(x.AttackName || 'Normal Attack') + '</option>'; }).join('') + '</select></div>' : '') +
      '<div class="build-layout"><section class="panel"><h3>Recommended mods · ' + GOALS[state.goal].label + '</h3><div class="slots">' + slots + '</div></section>' +
      '<section class="panel"><h3>Stock vs. built</h3>' + cmp + '</section></div>' +
      '<div class="notice"><strong>Estimate, not a simulator.</strong> Uses max-rank standard mods only and ignores mod capacity, polarities, conditional and Galvanized mods, Rivens, arcanes, faction bonuses and enemy armor. ' +
      'Mod values marked ≈ were not re-checked against the wiki and may change with game updates.</div>' +
      '<details class="how"><summary>Mod library used (' + esc(LIB[fam].label) + ')</summary><table class="lib"><thead><tr><th>Mod</th><th>Max-rank effect</th><th>Source</th></tr></thead><tbody>' + libRows + '</tbody></table></details>';
    var sel = document.getElementById('attackSel');
    if (sel) sel.addEventListener('change', function () { state.idx = parseInt(sel.value, 10); sync(); render(); document.getElementById('attackSel').focus(); });
  }
  function sync() {
    if (!state.w) return;
    try {
      var p = new URLSearchParams({ weapon: state.w.name, slot: state.w.slot, goal: state.goal });
      if (state.idx !== state.w.mainIdx) p.set('attack', state.idx);
      history.replaceState(null, '', location.pathname + '?' + p.toString());
    } catch (e) { /* file:// restrictions */ }
  }
  function choose(w, idx) {
    state.w = w; state.idx = idx || 0; input.value = w.name;
    document.title = 'Autobuild · ' + w.name + ' · Warframe Autobuild';
    sync(); render();
  }

  var goalSeg = document.getElementById('goalSeg');
  function paintGoals() {
    Array.prototype.forEach.call(goalSeg.querySelectorAll('.seg'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-goal') === state.goal)); });
    document.getElementById('goalHint').textContent = GOALS[state.goal].hint;
  }
  goalSeg.addEventListener('click', function (ev) {
    var b = ev.target.closest('.seg'); if (!b) return;
    state.goal = b.getAttribute('data-goal'); paintGoals(); sync(); render();
  });
  out.addEventListener('click', function (ev) {
    var chip = ev.target.closest('.chip');
    if (chip) { var cw = W.byKey.get(chip.getAttribute('data-key')); choose(cw, cw.mainIdx); }
  });
  W.combobox({ input: input, list: document.getElementById('weaponList'), onSelect: function (w) { choose(w, w.mainIdx); } });
  document.getElementById('clearBtn').addEventListener('click', function () { input.value = ''; state.w = null; render(); input.focus(); });

  paintGoals();
  if (W.missingData()) { out.innerHTML = '<div class="empty"><h2>Weapon data not found</h2><p>Make sure the data/ folder sits next to this page.</p></div>'; return; }
  var w0 = W.findFromParams(params);
  if (w0) { var ai = parseInt(params.get('attack'), 10); choose(w0, isNaN(ai) ? w0.mainIdx : ai); } else render();
  window.__WF_BUILD = { stats: stats, autobuild: autobuild, LIB: LIB, baseOf: baseOf };
})();

</script>

</body>
</html>
