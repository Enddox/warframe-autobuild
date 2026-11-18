/* Shared data layer, formulas and UI helpers for Warframe Autobuild. */
(function () {
  'use strict';

  var SLOTS = ['Primary', 'Secondary', 'Melee'];
  var SOURCES = {
    Primary: window.WARFRAME_PRIMARY_WEAPONS,
    Secondary: window.WARFRAME_SECONDARY_WEAPONS,
    Melee: window.WARFRAME_MELEE_WEAPONS
  };
  // The melee dataset has no Incarnon attack rows, so melee Incarnon weapons use an exact-name list.
  var MELEE_INCARNON = new Set(['Ack & Brunt', 'Anku', 'Bo', 'Ceramic Dagger', 'Destreza', 'Dual Ichor', 'Furax',
    'Hate', 'Innodem', 'Magistar', 'Nami Solo', 'Obex', 'Okina', 'Praedos', 'Ruvox', 'Sibear', 'Skana', 'Thalys']);

  /* ---------- helpers ---------- */
  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = parseFloat(v);
    return isFinite(n) ? n : null;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return n.toLocaleString('en-US', { maximumFractionDigits: d === undefined ? 0 : d });
  }
  function pct(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return fmt(n * 100, d === undefined ? 0 : d) + '%';
  }
  function clean(v) {
    if (v === null || v === undefined || v === '' || v === 'nil') return null;
    if (v === 'inf') return '∞';
    return String(v);
  }

  /* ---------- per-attack calculations ---------- */
  function calc(e, slot) {
    var melee = slot === 'Melee';
    var cc = num(e.CritChance) || 0;
    var cm = num(e.CritMultiplier) || 1;
    var critEff = 1 + cc * (cm - 1);
    var total = num(e.TotalDamage) || 0;
    var ms = melee ? 1 : (num(e.Multishot) || 1);
    var sc = num(e.StatusChance) || 0;
    var expDmg = num(e.AvgShotDmg);
    if (expDmg === null) expDmg = total * ms * critEff;
    var rate = melee ? (num(e.FireRate) || 0) : (num(e.EffectiveFireRate) || num(e.FireRate) || 0);
    var baseShot = critEff > 0 ? expDmg / critEff : expDmg;
    var expDps = expDmg * rate;
    var baseDps = baseShot * rate;
    var procsShot = num(e.AvgProcCount);
    if (procsShot === null) procsShot = Math.min(sc, 1) * ms;
    var mag = melee ? null : num(e.Magazine);
    if (mag !== null && mag <= 0) mag = null;
    var reload = melee ? null : num(e.Reload);
    var ammoMax = melee ? null : num(e.AmmoMax);
    var ammoCost = num(e.AmmoCost) || 1;
    var burst = melee ? null : (num(e.BurstDps) !== null ? num(e.BurstDps) : expDps);
    var sustained = null;
    if (!melee) {
      sustained = num(e.SustainedDps);
      if (sustained === null && mag && rate) sustained = expDmg * mag / (mag / rate + (reload || 0));
    }
    var lifetime = null;
    if (!melee) {
      lifetime = num(e.LifetimeDmg);
      if (lifetime === null && ammoMax !== null && mag) lifetime = expDmg * (ammoMax + mag) / ammoCost;
    }
    return {
      total: total, cc: cc, cm: cm, sc: sc, ms: ms, rate: rate, reload: reload, mag: mag,
      critEff: critEff, expDmg: expDmg, baseShot: baseShot, baseDps: baseDps, expDps: expDps,
      critBonus: expDps - baseDps, procs: procsShot * rate, procsShot: procsShot, crits: Math.min(1, cc) * ms * rate,
      burst: burst, sustained: sustained, magDmg: mag ? expDmg * mag : null, lifetime: lifetime
    };
  }

  /* ---------- weapon catalogue ---------- */
  var bySlot = { Primary: [], Secondary: [], Melee: [] };
  var byKey = new Map();
  var snapshot = null;

  SLOTS.forEach(function (slot) {
    var src = SOURCES[slot];
    if (!src || !Array.isArray(src.weapons)) return;
    if (src.downloaded_at_utc && (!snapshot || src.downloaded_at_utc > snapshot)) snapshot = src.downloaded_at_utc;
    var groups = new Map();
    src.weapons.forEach(function (e) {
      if (!e || !e.Name) return;
      if (!groups.has(e.Name)) groups.set(e.Name, []);
      groups.get(e.Name).push(e);
    });
    groups.forEach(function (entries, name) {
      var main = entries.find(function (e) { return e.AttackName === 'Normal Attack'; }) || entries[0];
      var w = {
        key: slot + '|' + name, name: name, slot: slot, entries: entries, main: main, mainIdx: entries.indexOf(main),
        cls: clean(main.Class) || '',
        incarnon: slot === 'Melee' ? MELEE_INCARNON.has(name)
          : entries.some(function (e) { return /incarnon/i.test(e.AttackName || ''); })
      };
      w.m = calc(main, slot);
      bySlot[slot].push(w);
      byKey.set(w.key, w);
    });
    bySlot[slot].sort(function (a, b) { return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }); });
  });
  var all = [].concat(bySlot.Primary, bySlot.Secondary, bySlot.Melee);

  /* ---------- rankings ---------- */
  var rankCache = {};
  function rank(slot, metric, value) {
    if (value === null || value === undefined || !isFinite(value)) return null;
    var k = slot + ':' + metric;
    if (!rankCache[k]) {
      rankCache[k] = bySlot[slot].map(function (w) { return w.m[metric]; })
        .filter(function (v) { return v !== null && v !== undefined && isFinite(v); })
        .sort(function (a, b) { return b - a; });
    }
    var arr = rankCache[k], lo = 0, hi = arr.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (arr[mid] > value) lo = mid + 1; else hi = mid; }
    return { pos: lo + 1, of: arr.length };
  }

  /* ---------- search ---------- */
  function search(q, limit, slot) {
    q = (q || '').toLowerCase().trim();
    if (!q) return [];
    var out = [];
    all.forEach(function (w) {
      if (slot && w.slot !== slot) return;
      var n = w.name.toLowerCase(), s = -1;
      if (n === q) s = 0;
      else if (n.indexOf(q) === 0) s = 1;
      else if (n.indexOf(' ' + q) !== -1) s = 2;
      else if (n.indexOf(q) !== -1) s = 3;
      if (s >= 0) out.push({ w: w, s: s });
    });
    out.sort(function (a, b) { return a.s - b.s || a.w.name.localeCompare(b.w.name); });
    return out.slice(0, limit || 12).map(function (o) { return o.w; });
  }
  function weaponUrl(w, page, extra) {
    var p = new URLSearchParams({ weapon: w.name, slot: w.slot });
    if (extra) Object.keys(extra).forEach(function (k) { p.set(k, extra[k]); });
    return (page || 'detail.html') + '?' + p.toString();
  }
  function findFromParams(params) {
    var name = params.get('weapon') || params.get('name');
    var slot = params.get('slot');
    if (!name) return null;
    if (slot && byKey.has(slot + '|' + name)) return byKey.get(slot + '|' + name);
    return all.find(function (w) { return w.name === name; }) || null;
  }
  function badges(w) {
    return '<span class="badge badge-' + w.slot + ' first">' + w.slot + '</span>' +
      (w.incarnon ? '<span class="badge badge-incarnon">Incarnon</span>' : '');
  }

  /* ---------- accessible combobox ---------- */
  function combobox(opts) {
    var input = opts.input, list = opts.list, items = [], active = -1, open = false, noResultsFor = '';
    function render() {
      var q = input.value.trim();
      if (open && q && !items.length) {
        list.innerHTML = '<li class="no-results" role="option" aria-disabled="true">No weapons match “' + esc(q) + '”</li>';
        list.hidden = false;
      } else {
        list.innerHTML = items.map(function (w, i) {
          return '<li role="option" id="' + list.id + '-o' + i + '" data-i="' + i + '" aria-selected="' + (i === active) + '">' +
            '<span>' + esc(w.name) + '</span><span class="opt-meta">' + badges(w) + '</span></li>';
        }).join('');
        list.hidden = !(open && items.length);
      }
      input.setAttribute('aria-expanded', String(!list.hidden));
      if (active >= 0 && !list.hidden) input.setAttribute('aria-activedescendant', list.id + '-o' + active);
      else input.removeAttribute('aria-activedescendant');
      var el = active >= 0 ? list.querySelector('[data-i="' + active + '"]') : null;
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }
    function pick(i) {
      var w = items[i];
      if (!w) return;
      input.value = w.name; open = false; items = []; active = -1; render();
      opts.onSelect(w);
    }
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('autocomplete', 'off');
    list.setAttribute('role', 'listbox');
    input.addEventListener('input', function () {
      items = search(input.value, opts.limit || 12, opts.slot ? opts.slot() : null);
      active = items.length ? 0 : -1; open = true; render();
    });
    input.addEventListener('focus', function () { if (input.value.trim()) input.select(); });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); if (!open) { open = true; items = search(input.value, 12); } if (items.length) active = (active + 1) % items.length; render(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (items.length) active = (active - 1 + items.length) % items.length; render(); }
      else if (ev.key === 'Enter') { if (open && active >= 0) { ev.preventDefault(); pick(active); } }
      else if (ev.key === 'Escape') { open = false; render(); }
    });
    input.addEventListener('blur', function () { open = false; render(); });
    list.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    list.addEventListener('click', function (ev) {
      var li = ev.target.closest('li[data-i]');
      if (li) pick(parseInt(li.getAttribute('data-i'), 10));
    });
    return { setValue: function (v) { input.value = v; } };
  }

  /* ---------- theme toggle ---------- */
  function initTheme() {
    var btn = document.getElementById('themeToggle');
    if (!btn) return;
    function paint() {
      var light = document.documentElement.getAttribute('data-theme') === 'light';
      btn.querySelector('.tt-label').textContent = light ? 'Dark mode' : 'Light mode';
      btn.querySelector('.tt-icon').textContent = light ? '☾' : '☀';
      btn.setAttribute('aria-label', 'Switch to ' + (light ? 'dark' : 'light') + ' mode');
    }
    btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('wf-theme', next); } catch (e) { /* storage unavailable */ }
      paint();
    });
    paint();
  }
  function initFooter() {
    var el = document.getElementById('snapshot');
    if (el && snapshot) {
      var d = new Date(snapshot);
      if (!isNaN(d)) el.textContent = 'Data snapshot: ' + d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) + '.';
    }
  }
  function missingData() {
    return SLOTS.every(function (s) { return !bySlot[s].length; });
  }

  window.WF = {
    SLOTS: SLOTS, bySlot: bySlot, all: all, byKey: byKey, calc: calc, rank: rank, search: search,
    weaponUrl: weaponUrl, findFromParams: findFromParams, badges: badges, combobox: combobox,
    num: num, esc: esc, fmt: fmt, pct: pct, clean: clean, missingData: missingData
  };
  document.addEventListener('DOMContentLoaded', function () { initTheme(); initFooter(); });
})();
