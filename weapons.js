/* Weapon table: filter, search, sort. Everything renders instantly (Doherty Threshold). */
(function () {
  'use strict';
  var W = WF, esc = W.esc, fmt = W.fmt, pct = W.pct;
  var params = new URLSearchParams(location.search);
  var state = {
    slot: W.SLOTS.indexOf(params.get('slot')) >= 0 ? params.get('slot') : 'Primary',
    q: params.get('q') || '', cls: params.get('class') || '',
    inc: params.get('incarnon') === '1', adv: params.get('advanced') === '1',
    sort: params.get('sort') || 'name', dir: params.get('dir') === 'desc' ? 'desc' : 'asc'
  };

  function n(id, label, get, f, tip, extra) {
    return Object.assign({ id: id, label: label, type: 'num', val: get, f: f, tip: tip }, extra || {});
  }
  var COLS = [
    { id: 'name', label: 'Name', type: 'text', val: function (w) { return w.name; }, tip: 'Weapon name. Select to open its detail page.',
      html: function (w) { return '<a class="wname" href="' + esc(W.weaponUrl(w)) + '">' + esc(w.name) + '</a>' + (w.incarnon ? '<span class="badge badge-incarnon">Incarnon</span>' : ''); } },
    { id: 'class', label: 'Class', type: 'text', val: function (w) { return w.cls || null; }, tip: 'Weapon class, such as Rifle, Shotgun or Sword.' },
    { id: 'trigger', label: 'Trigger', type: 'text', ranged: true, val: function (w) { return W.clean(w.main.Trigger); }, tip: 'How the weapon fires: Auto, Semi, Burst, Charge, Held…' },
    n('damage', 'Damage', function (w) { return w.m.total; }, function (v) { return fmt(v, 1); }, 'Total base damage of the main attack, before critical hits.'),
    n('crit', 'Crit', function (w) { return w.m.cc; }, function (v) { return pct(v, 1); }, 'Critical chance.'),
    n('critmult', 'Crit mult.', function (w) { return w.m.cm; }, function (v) { return fmt(v, 2) + '×'; }, 'Critical multiplier.'),
    n('status', 'Status', function (w) { return w.m.sc; }, function (v) { return pct(v, 1); }, 'Status chance.'),
    n('rate', 'Fire rate', function (w) { return w.m.rate; }, function (v) { return fmt(v, 2); }, 'Shots per second (attack speed for melee).'),
    n('reload', 'Reload', function (w) { return w.m.reload; }, function (v) { return fmt(v, 2) + 's'; }, 'Reload time in seconds.', { ranged: true }),
    n('mastery', 'MR', function (w) { return W.num(w.main.Mastery); }, function (v) { return fmt(v); }, 'Mastery Rank required.'),
    n('critEff', 'Crit effectiveness', function (w) { return w.m.critEff; }, function (v) { return pct(v, 0); }, '1 + crit chance × (crit multiplier − 1): average damage multiplier from criticals.', { adv: true }),
    n('expDmg', 'Expected dmg', function (w) { return w.m.expDmg; }, function (v) { return fmt(v, 0); }, 'Average damage per shot including multishot and criticals.', { adv: true }),
    n('baseDps', 'Base DPS', function (w) { return w.m.baseDps; }, function (v) { return fmt(v, 0); }, 'Damage per second ignoring criticals.', { adv: true }),
    n('expDps', 'Expected DPS', function (w) { return w.m.expDps; }, function (v) { return fmt(v, 0); }, 'Average damage per second including criticals.', { adv: true }),
    n('critBonus', 'Crit DPS bonus', function (w) { return w.m.critBonus; }, function (v) { return fmt(v, 0); }, 'Extra damage per second gained from criticals.', { adv: true }),
    n('procs', 'Procs / s', function (w) { return w.m.procs; }, function (v) { return fmt(v, 2); }, 'Average status procs per second.', { adv: true }),
     n('crits', 'Crits / s', function (w) { return w.m.crits; }, function (v) { return fmt(v, 2); }, 'Average critical hits per second.', { adv: true }),
    n('burst', 'Burst DPS', function (w) { return w.m.burst; }, function (v) { return fmt(v, 0); }, 'Damage per second while firing, without reloads.', { adv: true, ranged: true }),
    n('sustained', 'Sustained DPS', function (w) { return w.m.sustained; }, function (v) { return fmt(v, 0); }, 'Damage per second including reload time.', { adv: true, ranged: true }),
    n('magDmg', 'Magazine dmg', function (w) { return w.m.magDmg; }, function (v) { return fmt(v, 0); }, 'Expected damage from one full magazine.', { adv: true, ranged: true }),
    n('lifetime', 'Lifetime dmg', function (w) { return w.m.lifetime; }, function (v) { return fmt(v, 0); }, 'Expected damage from all ammunition.', { adv: true, ranged: true })
  ];

  var els = {
    seg: document.getElementById('slotSeg'), q: document.getElementById('q'), clear: document.getElementById('clearQ'),
    cls: document.getElementById('classSel'), inc: document.getElementById('incSwitch'), adv: document.getElementById('advSwitch'),
    head: document.getElementById('thead'), body: document.getElementById('tbody'), summary: document.getElementById('summary'),
    empty: document.getElementById('empty'), tableCard: document.getElementById('tableCard'), reset: document.getElementById('resetFilters')
  };

  function visibleCols() {
    var melee = state.slot === 'Melee';
    return COLS.filter(function (c) { return (!c.adv || state.adv) && (!c.ranged || !melee); })
      .map(function (c) { return c.id === 'rate' ? Object.assign({}, c, { label: melee ? 'Attack speed' : 'Fire rate' }) : c; });
  }
  function compare(a, b, col, dir) {
    var va = col.val(a), vb = col.val(b), aNull = va === null || va === undefined, bNull = vb === null || vb === undefined;
    if (aNull && bNull) return 0;
    if (aNull) return 1;                     // empty values always sink to the bottom
    if (bNull) return -1;
    var r = col.type === 'num' ? va - vb : String(va).localeCompare(String(vb), 'en', { numeric: true, sensitivity: 'base' });
    return dir === 'asc' ? r : -r;
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return W.bySlot[state.slot].filter(function (w) {
      return (!state.inc || w.incarnon) && (!state.cls || w.cls === state.cls) && (!q || w.name.toLowerCase().indexOf(q) !== -1);
    });
  }
  function syncUrl() {
    var p = new URLSearchParams();
    if (state.slot !== 'Primary') p.set('slot', state.slot);
    if (state.q) p.set('q', state.q);
    if (state.cls) p.set('class', state.cls);
    if (state.inc) p.set('incarnon', '1');
    if (state.adv) p.set('advanced', '1');
    if (state.sort !== 'name' || state.dir !== 'asc') { p.set('sort', state.sort); p.set('dir', state.dir); }
    var s = p.toString();
    try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); } catch (e) { /* file:// restrictions */ }
  }
  function fillClasses() {
    var set = {};
    W.bySlot[state.slot].forEach(function (w) { if (w.cls) set[w.cls] = true; });
    var names = Object.keys(set).sort();
    if (state.cls && !set[state.cls]) state.cls = '';
    els.cls.innerHTML = '<option value="">All classes</option>' + names.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === state.cls ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
  }
  function render() {
    var cols = visibleCols();
    var sortCol = COLS.filter(function (c) { return c.id === state.sort; })[0];
    if (!sortCol || cols.indexOf(cols.filter(function (c) { return c.id === state.sort; })[0]) < 0) { state.sort = 'name'; state.dir = 'asc'; sortCol = COLS[0]; }
    var rows = filtered().slice().sort(function (a, b) { return compare(a, b, sortCol, state.dir); });

    els.head.innerHTML = '<tr>' + cols.map(function (c) {
      var sorted = c.id === state.sort ? (state.dir === 'asc' ? 'ascending' : 'descending') : 'none';
      return '<th scope="col" class="' + (c.type === 'num' ? 'num' : '') + '" data-id="' + c.id + '" aria-sort="' + sorted + '" title="' + esc(c.tip) + '">' +
        '<button type="button" class="th-btn">' + esc(c.label) + '<span class="sort-ind" aria-hidden="true"></span></button></th>';
    }).join('') + '</tr>';

    els.body.innerHTML = rows.map(function (w) {
      return '<tr data-key="' + esc(w.key) + '">' + cols.map(function (c) {
        var v = c.val(w), cell;
        if (c.html) cell = c.html(w);
        else if (v === null || v === undefined) cell = '<span class="muted">—</span>';
        else cell = c.type === 'num' ? c.f(v) : esc(v);
        return '<td class="' + (c.type === 'num' ? 'num' : '') + '">' + cell + '</td>';
      }).join('') + '</tr>';
    }).join('');

    var total = W.bySlot[state.slot].length;
    els.summary.textContent = 'Showing ' + rows.length + ' of ' + total + ' ' + state.slot.toLowerCase() + ' weapons' + (state.inc ? ' (Incarnon only)' : '') + '.';
    els.empty.hidden = rows.length > 0;
    els.tableCard.hidden = rows.length === 0;
    els.q.value = state.q;
    els.clear.hidden = !state.q;
    els.inc.checked = state.inc; els.adv.checked = state.adv;
    Array.prototype.forEach.call(els.seg.querySelectorAll('.seg'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-slot') === state.slot));
    });
    syncUrl();
  }

  /* ---------- events ---------- */
  Array.prototype.forEach.call(els.seg.querySelectorAll('.seg'), function (b) {
    b.querySelector('.count').textContent = W.bySlot[b.getAttribute('data-slot')].length;
    b.addEventListener('click', function () { state.slot = b.getAttribute('data-slot'); state.cls = ''; fillClasses(); render(); });
  });
  els.q.addEventListener('input', function () { state.q = els.q.value; render(); });
  els.clear.addEventListener('click', function () { state.q = ''; render(); els.q.focus(); });
  els.cls.addEventListener('change', function () { state.cls = els.cls.value; render(); });
  els.inc.addEventListener('change', function () { state.inc = els.inc.checked; render(); });
  els.adv.addEventListener('change', function () { state.adv = els.adv.checked; render(); });
  els.reset.addEventListener('click', function () { state.q = ''; state.cls = ''; state.inc = false; fillClasses(); render(); });
  els.head.addEventListener('click', function (ev) {
    var th = ev.target.closest('th[data-id]');
    if (!th) return;
    var id = th.getAttribute('data-id'), col = COLS.filter(function (c) { return c.id === id; })[0];
    if (state.sort === id) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
    else { state.sort = id; state.dir = col.type === 'num' ? 'desc' : 'asc'; }   // numbers: biggest first
    render();
  });
  els.body.addEventListener('click', function (ev) {
    if (ev.target.closest('a')) return;
    var tr = ev.target.closest('tr[data-key]');
    if (tr) location.href = W.weaponUrl(W.byKey.get(tr.getAttribute('data-key')));
  });

  if (W.missingData()) {
    document.getElementById('summary').textContent = 'Weapon data files could not be loaded. Make sure the data/ folder sits next to this page.';
    els.tableCard.hidden = true;
    return;
  }
  fillClasses();
  render();
})();
