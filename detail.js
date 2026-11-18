/* Weapon detail page. */
(function () {
  'use strict';
  var W = WF, esc = W.esc, fmt = W.fmt, pct = W.pct;
  var out = document.getElementById('result');
  var input = document.getElementById('weaponSearch');
  var params = new URLSearchParams(location.search);
  var current = null, attackIdx = 0;

  var TYPES = [
    ['Impact', '#8c93a8'], ['Puncture', '#a7adc0'], ['Slash', '#c7ccdb'],
    ['Heat', '#ff8a4c'], ['Cold', '#6ad4ff'], ['Electricity', '#b78cff'], ['Toxin', '#6fdc7d'],
    ['Blast', '#ffb84d'], ['Radiation', '#ffe46b'], ['Gas', '#7fe0b0'], ['Magnetic', '#6a8cff'],
    ['Viral', '#e6e6e6'], ['Corrosive', '#b5d85a'], ['Void', '#d36bff']
  ];
  var PERF = [
    ['Crit effectiveness', 'critEff', function (v) { return pct(v, 0); }, 'Average damage multiplier from criticals'],
    ['Expected damage per shot', 'expDmg', function (v) { return fmt(v, 0); }],
    ['Base DPS (no crits)', 'baseDps', function (v) { return fmt(v, 0); }],
    ['Expected DPS', 'expDps', function (v) { return fmt(v, 0); }],
    ['Crit DPS bonus', 'critBonus', function (v) { return fmt(v, 0); }],
    ['Status procs per second', 'procs', function (v) { return fmt(v, 2); }],
     ['Critical hits per second', 'crits', function (v) { return fmt(v, 2); }],
    ['Burst DPS', 'burst', function (v) { return fmt(v, 0); }, '', true],
    ['Sustained DPS', 'sustained', function (v) { return fmt(v, 0); }, '', true],
    ['Magazine damage', 'magDmg', function (v) { return fmt(v, 0); }, '', true],
    ['Lifetime damage', 'lifetime', function (v) { return fmt(v, 0); }, '', true]
  ];

  function row(label, value, cls) {
    return '<div class="row"><dt>' + esc(label) + '</dt><dd' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</dd></div>';
  }
  function text(v) { var c = W.clean(v); return c === null ? '<span class="muted">—</span>' : esc(c); }
  function numText(v, d, suffix) { var n = W.num(v); return n === null ? '<span class="muted">—</span>' : fmt(n, d) + (suffix || ''); }
  function panel(title, rows, cls) { return '<section class="panel ' + (cls || '') + '"><h3>' + esc(title) + '</h3><dl class="rows" style="margin:0">' + rows + '</dl></section>'; }

  function suggestions() {
    var picks = ['Soma Prime', 'Braton', 'Lex Prime', 'Kunai', 'Skana Prime', 'Tenet Tetra', 'Paris Prime'];
    var found = picks.map(function (n) { return W.all.filter(function (w) { return w.name === n; })[0]; }).filter(Boolean);
    return found.map(function (w) { return '<button type="button" class="chip" data-key="' + esc(w.key) + '">' + esc(w.name) + '</button>'; }).join('');
  }
  function showEmpty() {
    current = null;
    document.title = 'Weapon Detail · Warframe Autobuild';
    out.innerHTML = '<div class="empty"><h2>Pick a weapon to see its stats</h2><p>Type a name above, or start with one of these:</p>' +
      '<div class="chips" style="justify-content:center">' + suggestions() + '</div></div>';
  }

  function show(w, idx) {
    current = w; attackIdx = Math.min(Math.max(idx || 0, 0), w.entries.length - 1);
    var e = w.entries[attackIdx], m = W.calc(e, w.slot), melee = w.slot === 'Melee';
    document.title = w.name + ' · Warframe Autobuild';
    input.value = w.name;
    try {
      var p = new URLSearchParams({ weapon: w.name, slot: w.slot });
      if (attackIdx !== w.mainIdx) p.set('attack', attackIdx);
      history.replaceState(null, '', location.pathname + '?' + p.toString());
    } catch (err) { /* file:// restrictions */ }

    var h = '<div class="weapon-head"><div><h2>' + esc(w.name) + '</h2><div class="meta">' + W.badges(w) +
      '<span>' + esc(w.cls || 'Unknown class') + '</span><span>Mastery rank ' + numText(e.Mastery) + '</span></div></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="' + esc(W.weaponUrl(w, 'build.html')) + '">Build mods →</a>' +
      '<a class="btn btn-ghost" href="weapons.html?slot=' + w.slot + '&q=' + encodeURIComponent(w.name) + '">Find in table</a></div></div>';

    if (w.entries.length > 1) {
      h += '<div class="attack-picker"><label class="label" for="attackSel">Attack mode</label><select id="attackSel" class="select">' +
        w.entries.map(function (x, i) { return '<option value="' + i + '"' + (i === attackIdx ? ' selected' : '') + '>' + esc(x.AttackName || 'Normal Attack') + '</option>'; }).join('') +
        '</select><span class="muted" style="font-size:.88rem">' + w.entries.length + ' modes</span></div>';
    }

    h += '<div class="grid-cards">';
    // 1 Damage & crit
    h += panel('Damage & critical',
      row('Total damage', numText(e.TotalDamage, 1)) +
      row('Critical chance', m.cc ? pct(m.cc, 1) : '0%') +
      row('Critical multiplier', fmt(m.cm, 2) + '×') +
      row('Status chance', pct(m.sc, 1)) +
      (melee ? '' : row('Multishot', fmt(m.ms, 2))) +
      row('Avg. damage per ' + (melee ? 'hit' : 'shot'), fmt(m.expDmg, 1)));

    // 2 Damage types
    var total = 0, types = [];
    TYPES.forEach(function (t) { var v = W.num(e[t[0]]) || 0; if (v > 0) { types.push([t[0], t[1], v]); total += v; } });
    h += '<section class="panel"><h3>Damage types</h3>' + (types.length ? types.map(function (t) {
      return '<div class="dtype"><span>' + t[0] + '</span><span class="bar-bg"><i style="width:' + (t[2] / total * 100).toFixed(1) + '%;background:' + t[1] + '"></i></span><b>' + fmt(t[2], 1) + '</b></div>';
    }).join('') : '<p class="muted" style="padding-top:12px">No damage breakdown available for this attack.</p>') + '</section>';

    // 3 Fire & ammo / melee
    if (melee) {
      h += panel('Melee',
        row('Attack speed', fmt(m.rate, 2)) + row('Range', numText(e.MeleeRange, 2, ' m')) +
        row('Sweep radius', numText(e.SweepRadius, 2, ' m')) + row('Combo duration', numText(e.ComboDur, 1, ' s')) +
        row('Forced procs', text(e.ForcedProcs)));
    } else {
      h += panel('Fire & ammo',
        row('Trigger', text(e.Trigger)) + row('Fire rate', fmt(num(e.FireRate), 2)) + row('Effective fire rate', fmt(m.rate, 2)) +
        row('Magazine', m.mag ? fmt(m.mag) : '<span class="muted">—</span>') + row('Reload', m.reload !== null ? fmt(m.reload, 2) + ' s' : '<span class="muted">—</span>') +
        row('Max ammo', numText(e.AmmoMax)) + row('Ammo per shot', numText(e.AmmoCost, 2)) +
        row('Shot type', text(e.ShotType)) + row('Projectile speed', numText(e.ShotSpeed, 1)) + row('Accuracy', numText(e.Accuracy, 1)));
    }
    function num(v) { return W.num(v); }

    // 4 Performance with rankings
    var perf = PERF.filter(function (p) { return !p[4] || !melee; }).map(function (p) {
      var v = m[p[1]], r = W.rank(w.slot, p[1], v);
      var rk = r ? '<span class="pbar" aria-hidden="true"><i style="width:' + Math.max(3, (1 - (r.pos - 1) / r.of) * 100).toFixed(0) + '%"></i></span>' +
        '<span class="rank" title="Ranked among ' + r.of + ' ' + w.slot.toLowerCase() + ' weapons">#' + r.pos + ' <small>/ ' + r.of + '</small></span>' : '';
      return row(p[0], '<span>' + (v === null ? '—' : p[2](v)) + '</span>' + rk);
    }).join('');
    h += panel('Performance & rankings', perf, 'wide');

    // 5 General
    h += panel('General information',
      row('Slot', esc(w.slot)) + row('Class', text(e.Class)) + row('Family', text(e.Family)) +
      row('Riven', /exalted/i.test(w.cls) ? '<span class="muted">Not available</span>' : 'Fixed range (like the old 1.2 disposition)') + row('Mastery rank', numText(e.Mastery)) +
      (melee ? '' : row('Silent', e.IsSilent === 'true' ? 'Yes' : 'No')) +
      row('Introduced', text(e.Introduced) + (W.clean(e.IntroducedDate) ? ' <span class="muted">(' + esc(e.IntroducedDate) + ')</span>' : '')) +
      row('Internal name', text(e.InternalName), 'mono'));
    h += '</div>';

    h += '<details class="how"><summary>How are these numbers calculated?</summary><ul>' +
      '<li><code>Crit effectiveness = 1 + crit chance × (crit multiplier − 1)</code></li>' +
      '<li><code>Expected damage</code> uses the wiki’s average-per-shot value, which already includes multishot and crits.</li>' +
      '<li><code>Expected DPS = expected damage × fire rate</code>; <code>Base DPS</code> removes the crit bonus.</li>' +
      '<li><code>Sustained DPS</code> adds reload time between magazines; <code>Burst DPS</code> ignores it.</li>' +
      '<li>Rankings compare this attack with the main attack of every ' + w.slot.toLowerCase() + ' weapon. Ties share a position.</li></ul></details>';
    out.innerHTML = h;

    var sel = document.getElementById('attackSel');
    if (sel) sel.addEventListener('change', function () { show(w, parseInt(sel.value, 10)); document.getElementById('attackSel').focus(); });
  }

  out.addEventListener('click', function (ev) {
    var chip = ev.target.closest('.chip');
    if (chip) { var cw = W.byKey.get(chip.getAttribute('data-key')); show(cw, cw.mainIdx); }
  });
  W.combobox({ input: input, list: document.getElementById('weaponList'), onSelect: function (w) { show(w, w.mainIdx); } });
  document.getElementById('clearBtn').addEventListener('click', function () { input.value = ''; showEmpty(); input.focus(); });

  if (W.missingData()) { out.innerHTML = '<div class="empty"><h2>Weapon data not found</h2><p>Make sure the data/ folder sits next to this page.</p></div>'; return; }
  var w = W.findFromParams(params);
  if (w) { var ai = parseInt(params.get('attack'), 10); show(w, isNaN(ai) ? w.mainIdx : ai); }
  else if (params.get('weapon') || params.get('name')) {
    out.innerHTML = '<div class="empty"><h2>Weapon not found</h2><p>We couldn’t find “' + esc(params.get('weapon') || params.get('name')) + '”. Try searching again.</p><div class="chips" style="justify-content:center">' + suggestions() + '</div></div>';
  } else showEmpty();
})();
