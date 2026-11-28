/* Mod autobuild: searches the mod library by fighting a concrete enemy (see sim.js, enemy.js and fight.js). */
(function () {
  'use strict';
  var W = WF, S = WFSim, F = WFFight, EN = WFEnemy, esc = W.esc, fmt = W.fmt, pct = W.pct;
  var params = new URLSearchParams(location.search);
  var out = document.getElementById('result');
  var loadTimer = null;
  var input = document.getElementById('weaponSearch');
  var SLOT_COUNT = 8, MAX_ELEMENTS = 4;

  var ARC = (window.WARFRAME_ARCANES && window.WARFRAME_ARCANES.arcanes) || [];
  var LIB = (window.WARFRAME_MODS && window.WARFRAME_MODS.families) || null;
  var INC = (window.WARFRAME_INCARNON && window.WARFRAME_INCARNON.weapons) || {};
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
  var STORE_KEY = 'wf-disabled-mods';
  var disabled = new Set();
  try { JSON.parse(localStorage.getItem(STORE_KEY) || '[]').forEach(function (n) { disabled.add(n); }); } catch (e) { /* storage unavailable */ }
  function saveDisabled() { try { localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(disabled))); } catch (e) { /* storage unavailable */ } }

  function intParam(k, d, lo, hi) { var v = parseInt(params.get(k), 10); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  // Old links used ?enemy=<preset name>: use that preset's numbers as the starting custom stats
  var legacy = ED.enemies.filter(function (e) { return e.name === params.get('enemy'); })[0] || null;
  function incParam(i) {
    var a = (params.get('inc') || '').split(',');
    var n = parseInt(a[i], 10);
    return isFinite(n) ? n : -1;
  }
  var state = {
    w: null, idx: 0, goal: GOALS[params.get('goal')] ? params.get('goal') : 'dps',
    inc: [incParam(0), incParam(1), incParam(2)],
    simPending: true,
    T: TIMES.indexOf(intParam('time', 60, 1, 9999)) >= 0 ? intParam('time', 60, 1, 9999) : 60,
    reload: params.get('reload') !== '0', autoArc: params.get('autoarc') === '1', autoElem: params.get('autoelem') === '1', elemBonus: params.get('elembonus') || '', seed: 1,
    exilus: params.get('exilus') || '', arc: params.get('arc') || '',
    weak: [0, 25, 50, 100].indexOf(intParam('weak', 0, 0, 100)) >= 0 ? intParam('weak', 0, 0, 100) : 0, cond: params.get('cond') !== '0',
    exh: params.get('exh') === '1', budget: BUDGETS[params.get('budget')] ? params.get('budget') : 'fast',
    level: intParam('level', 60, 1, 9999), eximus: params.get('eximus') === '1', sp: params.get('sp') === '1',
    custom: { faction: ED.factions[params.get('cf')] ? params.get('cf') : (legacy ? legacy.faction : 'Grineer'), health: intParam('ch', legacy ? legacy.health : 300, 1, 1e9),
      shield: intParam('cs', legacy ? legacy.shield : 0, 0, 1e9), armor: intParam('ca', legacy ? legacy.armor : 500, 0, 1e9), cap: intParam('cc', legacy ? (legacy.armorCap || 0) : 0, 0, 1e9), base: intParam('cb', legacy ? legacy.baseLevel : 8, 1, 9999) }
  };
  // Riven: a custom mod made by the user (outside the slots). When applied it always takes one of the 8 slots;
  // the autobuild builds the best 7 other mods around it and chooses where it goes (only matters for elemental order).
  var RV_FIELDS = [['dmg', 'rvdmg'], ['cc', 'rvcc'], ['cd', 'rvcd'], ['sc', 'rvsc'], ['ms', 'rvms'], ['fr', 'rvfr'], ['rl', 'rvrl'], ['mag', 'rvmag'],
    ['dur', 'rvdur'], ['impact', 'rvimp'], ['puncture', 'rvpun'], ['slash', 'rvsla'], ['elv', 'rvelv'], ['facv', 'rvfacv']];
  state.rv = { on: params.get('rv') === '1', el: ['Heat', 'Cold', 'Electricity', 'Toxin'].indexOf(params.get('rvel')) >= 0 ? params.get('rvel') : '',
    fac: ['Grineer', 'Corpus', 'Infested'].indexOf(params.get('rvfac')) >= 0 ? params.get('rvfac') : '', stats: {} };
  RV_FIELDS.forEach(function (f) { var v = params.get(f[1]); state.rv.stats[f[0]] = v !== null && isFinite(parseFloat(v)) ? v : ''; });
// Forced mods: up to 8 mods from the weapon's list that must be included.
// The autobuild includes them and picks the remaining mods, choosing slot order.
state.forcedMods = (params.get('fm') || '').split(',').filter(Boolean).slice(0, 8);
  function rvNum(k) { var v = parseFloat(state.rv.stats[k]); return isFinite(v) ? v / 100 : 0; }
  function rivenMod() {
    if (!state.rv.on) return null;
    var m = { name: 'Your Riven', category: 'Riven', verified: true, isRiven: true };
    [['dmg', 'dmg'], ['cc', 'cc'], ['cd', 'cd'], ['sc', 'sc'], ['ms', 'ms'], ['fr', 'fr'], ['rl', 'rl'], ['mag', 'mag'], ['dur', 'dur'], ['impact', 'impact'], ['puncture', 'puncture'], ['slash', 'slash']]
      .forEach(function (p) { if (rvNum(p[0])) m[p[1]] = rvNum(p[0]); });
    if (state.rv.el && rvNum('elv')) { m.elem = rvNum('elv'); m.element = state.rv.el; m.type = 'elem'; }
    if (state.rv.fac && rvNum('facv')) { m.faction = state.rv.fac; m.fdmg = rvNum('facv'); }
    return m;
  }
/* Forced mods: return the list of modeled mods for this weapon's family, usable as selectors */
function forcedModOptions(w) {
  var fam = familyFor(w), modelled = (LIB[fam] && LIB[fam].mods) || [];
  return modelled.filter(function (x) { return x.modeled !== false; }).map(function (x) { return x.name; });
}
/* Build the HTML for the forced-mod selectors (one per forced mod slot) */
function buildForcedModUI(w) {
  var opts = forcedModOptions(w), cur = state.forcedMods.slice();
  var html = '';
  for (var i = 0; i < 8; i++) {
    var selected = cur[i] || '';
    html += '<label class="levelbox"><span>Forced mod #' + (i + 1) + '</span>' +
      '<select class="select" id="fmSel' + i + '"><option value="">— None —</option>' +
      opts.map(function (name) { return '<option value="' + esc(name) + '"' + (selected === name ? ' selected' : '') + '>' + esc(name) + '</option>'; }).join('') +
      '</select></label>';
  }
  return html;
}
/* Paint the forced-mod UI: show/hide fields, set selector values, update count */
function paintForcedMods(w) {
  var fmOn = state.forcedMods.length > 0;
  document.getElementById('fmSwitch').checked = fmOn;
  document.getElementById('fmFields').hidden = !fmOn;
  if (!fmOn || !w) return;
  var container = document.getElementById('fmSelectors');
  var needsRebuild = container.dataset.built !== w.key;
  if (needsRebuild) {
    container.innerHTML = buildForcedModUI(w);
    container.dataset.built = w.key;
    Array.prototype.forEach.call(container.querySelectorAll('select'), function (sel) {
      sel.addEventListener('change', function (ev) {
        var idx = parseInt(sel.id.replace('fmSel', ''), 10);
        var name = sel.value;
        state.forcedMods[idx] = name || '';
        // compact: remove trailing blanks, keep order
        while (state.forcedMods.length && state.forcedMods[state.forcedMods.length - 1] === '') state.forcedMods.pop();
        state.forcedMods = state.forcedMods.slice(0, 8);
        document.getElementById('fmCount').textContent = state.forcedMods.filter(Boolean).length + ' / 8 forced mods';
        sync(); state.simPending = true;
      });
    });
  }
  // set values
  for (var i = 0; i < 8; i++) {
    var sel = document.getElementById('fmSel' + i);
    if (sel) sel.value = state.forcedMods[i] || '';
  }
  document.getElementById('fmCount').textContent = state.forcedMods.filter(Boolean).length + ' / 8 forced mods';
}
  var RV_IDS = { dmg: 'rvDmg', cc: 'rvCc', cd: 'rvCd', sc: 'rvSc', ms: 'rvMs', fr: 'rvFr', rl: 'rvRl', mag: 'rvMag', dur: 'rvDur', impact: 'rvImp', puncture: 'rvPun', slash: 'rvSla', elv: 'rvElv', facv: 'rvFacV' };
  var token = 0, cache = new Map(), activeJob = null;

  /* The enemy is always user-defined: a faction (scaling formulas + weaknesses) and base stats at the base level. */
  function currentEnemy() {
    var c = state.custom, faction = ED.factions[c.faction];
    var def = { name: c.faction + ' enemy', factionName: c.faction, health: c.health, shield: c.shield, armor: c.armor, armorCap: c.cap, baseLevel: c.base };
    return EN.build(def, faction, state.level, state.eximus, state.sp);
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
    add(m.dmgPerStatus, 'direct damage per unique status type');
    add(m.cc, 'crit chance'); add(m.cd, 'crit damage');
    add(m.sc, 'status chance'); add(m.sdmg || m.statusDamage, 'status damage'); add(m.dur, 'status duration');
    add(m.ms, 'multishot');
    add(m.fr, state.w && state.w.slot === 'Melee' ? 'attack speed' : 'fire rate');
    add(m.mag, 'magazine'); add(m.rl, 'reload speed');
    add(m.wpd, 'weak point damage'); add(m.wpcc, 'weak point crit chance');
    if (m.fdmg && m.faction) p.push('×' + (1 + m.fdmg).toFixed(2) + ' damage to ' + m.faction);
    if (m.forceProc) p.push(Math.round(m.forceProc.chance * 100) + '% chance on each ' + (m.forceProc.on === 'crit' ? 'critical hit' : 'hit') + ' to force a ' + m.forceProc.type + ' status');
    if (m.procConvert) p.push(Math.round(m.procConvert.chance * 100) + '% of ' + m.procConvert.from + ' procs also proc ' + m.procConvert.to + (m.procConvert.slowChance ? ' (' + Math.round(m.procConvert.slowChance * 100) + '% below ' + m.procConvert.slowBelow + ' fire rate)' : ''));
    (m.locks || []).forEach(function (l) { p.push(l === 'fr' ? 'fire rate locked' : l === 'ms' ? 'multishot locked' : l + ' locked'); });
    return p.join(' · ');
  }

  /* set bonuses: how many pieces of each set the build uses (weapon pieces only; Warframe/companion pieces would add to the count) */
  function setSummary(mods) {
    var sets = (window.WARFRAME_MODS && window.WARFRAME_MODS.sets) || {}, count = {}, out = [];
    mods.forEach(function (m) { if (m.set) count[m.set] = (count[m.set] || 0) + 1; });
    Object.keys(count).forEach(function (name) {
      var s = sets[name]; if (!s) return;
      var t = s.tiers[Math.min(count[name], s.tiers.length) - 1];
      out.push({ name: name, n: count[name], of: s.pieces, text: s.tierText.replace('{t}', t), affects: !!s.affectsWeaponDamage, why: s.why });
    });
    return out;
  }

  /* Arcane slot (needs an Arcane Adapter): arcanes whose slot matches the weapon's slot */
  function arcaneOptions(w) { return ARC.filter(function (a) { return a.slot === w.slot; }); }
  function currentArcane(w) {
    var a = arcaneOptions(w).filter(function (x) { return x.name === state.arc; })[0];
    if (!a) return null;
    var r = a.ranks[0];   // max rank only
    if (a.kind === 'critStacks') return { name: a.name, kind: 'critStacks', bonus: a.critPerHit, reset: r.resetBigCrits };
    if (a.kind === 'flatOnProc') return { name: a.name, kind: 'flatOnProc', flat: r.flatDamage || 0 };
    if (a.kind === 'flareStacks') { var maxStacks = Math.ceil((r.maxDamage || 0) / Math.max(r.damagePerStack || 0.01, 0.01)); return { name: a.name, kind: 'flareStacks', per: r.damagePerStack || 0, max: maxStacks, dur: a.durationS || 10 }; }
    if (a.kind === 'conditionalCrit') return { name: a.name, kind: 'conditionalCrit', bonus: r.bonus || 0 };
    if (a.kind === 'ammoEfficiency') return { name: a.name, kind: 'ammoEfficiency', ammoEff: r.ammoEfficiency || 0, modeled: a.modeled || false };
    return { name: a.name, kind: 'killStacks', per: r.damagePerStack, max: a.maxStacks, dur: a.durationS, rl: r.reloadSpeed || 0 };
  }
  function arcaneInfo(w) {
    var c = currentArcane(w);
    if (!c) return '';
    if (c.kind === 'critStacks') return '+' + Math.round(c.bonus * 100) + '% absolute crit chance per hit; the stacks reset after ' + c.reset + ' big critical hit' + (c.reset > 1 ? 's' : '') + ' (orange or red crits)';
    if (c.kind === 'flatOnProc') return 'Deals ' + c.flat + ' flat damage on every status proc (matches the proc type). Not affected by damage mods or crit; scales with proc rate.';
    if (c.kind === 'flareStacks') return 'Each Heat proc adds 1 stack of secondary damage for ' + c.dur + ' s, up to ' + c.max + ' stacks (' + Math.round(c.per * 100) + '% per stack, max ' + Math.round(c.per * c.max * 100) + '% base damage). ALL stacks share one timer: every Heat proc refreshes it for all stacks; if ' + c.dur + ' s pass without a Heat proc, all stacks are lost at once. Estimated from Heat proc rate.';
    if (c.kind === 'conditionalCrit') return '+' + Math.round(c.bonus * 100) + '% critical chance while Overshields are active. Counted as always active (Overshields assumed present). Multiplicative: base crit × ' + c.bonus + '.';
    if (c.kind === 'ammoEfficiency') return '+' + Math.round(c.ammoEff * 100) + '% Ammo Efficiency while sliding or aim gliding with Dual Pistols. Reduces ammo cost per shot: Base * (1 - ' + c.ammoEff + '). Hard capped at +75%. Cannot be equipped on Exalted Weapons.';
    return '+' + Math.round(c.per * 100) + '% damage per kill stack (up to ' + c.max + ' stacks = +' + Math.round(c.per * c.max * 100) + '%), ' + c.dur + ' s timer' + (c.rl ? '; passive +' + Math.round(c.rl * 100) + '% reload speed' : '; the passive reload bonus needs max rank');
  }
  function arcaneCard(w, pctStr) { pctStr = pctStr || '';
    var opts = arcaneOptions(w), cur = currentArcane(w);
    if (!cur && state.arc) state.arc = '';
    var body;
    if (!opts.length) body = '<span class="muted" style="font-size:.88rem">No arcanes in the library for this weapon type yet. Add them to data/arcanes.js.</span>';
    else body = '<label class="sr-only" for="arcSel">Arcane</label><select id="arcSel" class="select"><option value="">— None —</option>' +
      opts.map(function (a) { return '<option value="' + esc(a.name) + '"' + (cur && cur.name === a.name ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select>';
    body += '<span class="fx" id="arcFx">' + esc(arcaneInfo(w)) + '</span>';
    var autoToggle = '<label style="margin-left:8px;font-size:.85rem"><input type="checkbox" id="autoArcChk" ' + (state.autoArc ? 'checked' : '') + '> Auto arcanes</label>';
     return '<div class="slot exilus-slot arcane-slot"><span class="n">ARCANE SLOT</span>' + body + autoToggle + (pctStr ? ' <span class="muted" style="font-size:.78rem">' + pctStr + '</span>' : '') +
      '<span class="muted exilus-note">Needs an Arcane Adapter.</span></div>';
  }

  /* Exilus slot: every weapon has 8 general slots plus 1 Exilus slot; only Exilus mods fit in it. */
  function exilusOptions(w, entry) {
    return LIB[familyFor(w)].mods.filter(function (m) { return m.exilus && applicable(m, entry); });
  }
  function exilusCard(w, entry) {
    var opts = exilusOptions(w, entry), cur = opts.filter(function (m) { return m.name === state.exilus; })[0] || null;
    if (!cur) state.exilus = '';
    var body;
    if (!opts.length) body = '<span class="muted" style="font-size:.88rem">No Exilus mods in the library for this weapon type yet. Add mods with <code>"exilus": true</code> to data/mods.js.</span>';
    else body = '<label class="sr-only" for="exilusSel">Exilus mod</label><select id="exilusSel" class="select"><option value="">— Empty —</option>' +
      opts.map(function (m) { return '<option value="' + esc(m.name) + '"' + (cur === m ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') + '</select>' +
      '<span class="fx" id="exilusFx">' + exilusInfo(cur) + '</span>';
    return '<div class="slot exilus-slot"><span class="n">EXILUS SLOT</span>' + body +
      '<span class="muted exilus-note">Needs an Exilus Weapon Adapter. Only Exilus mods fit here, and the wiki lists only utility mods (ammo, recoil, zoom, projectile speed…), so this slot does not change the time to kill.</span></div>';
  }
  function exilusInfo(m) { return m ? esc(m.note || 'Utility mod.') : ''; }

  /* weapon trigger required by a mod (Semi-Pistol Cannonade): matches plain semi-auto triggers only */
  function normTrigger(t) { return String(t || '').toLowerCase().replace(/\s+/g, '').replace(/-auto$/, ''); }
  function applicable(mod, entry) {
    if (!mod.requiresTrigger) return true;
    return normTrigger(entry.Trigger) === normTrigger(mod.requiresTrigger);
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
  function optimize(ctx, lib, env, flags) {
    env = env || {}; if (!env.T) env.T = state.T || 60;
    flags = flags || {};
    var fixed = ctx.fixed || [], slotsFree = SLOT_COUNT - fixed.length, maxEl = MAX_ELEMENTS - elemCount(fixed);
    var base = ctx.base, goal = state.goal;
    function score(mods) { return F.evaluateBuild(base, fixed.concat(mods), ctx.enemy, env, goal, ctx.opts).score; }
    function scoreCoarse(mods) { return F.evaluateBuild(base, fixed.concat(mods), ctx.enemy, { T: state.T || 60, coarse: true }, goal, ctx.opts).score; }
    var elems = lib.filter(function (m) { return m.elem; }), plain = lib.filter(function (m) { return !m.elem; });
    function fill(fixed, pool, sc0) {
      var score = sc0 || scoreCoarse;
      var chosen = fixed.slice(), cur = score(chosen);
      while (chosen.length < slotsFree) {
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
            if (elemCount(trial) > maxEl) continue;
            var sc2 = score(trial);
            if (S.better(sc2, swapScore)) { bestSwap = cand; swapScore = sc2; }
          }
          if (bestSwap) { chosen[i] = bestSwap; cur = swapScore; improved = true; }
        }
        if (chosen.length < slotsFree) {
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
      if (cur.length >= maxEl) return;
      for (var j = start; j < elems.length; j++) {
        if (conflicts(elems[j], cur)) continue;
        cur.push(elems[j]); rec(j + 1, cur); cur.pop();
      }
    })(0, []);
    // Stage 1 (cheap): score every elemental set on top of a fixed plain-mod base; stage 2: fill + polish only the best sets.
    // flags.thorough skips the pre-selection and fills every set (slow; used to check the shortcut loses nothing).
    var chosenSets = subsets;
    if (!flags.thorough && subsets.length > 60) {
      var p0 = fill([], plain, scoreCoarse).mods;
      chosenSets = subsets.map(function (E) {
        var mods = E.concat(p0.filter(function (m) { return !conflicts(m, E); }).slice(0, slotsFree - E.length));
        return { E: E, score: scoreCoarse(mods) };
      }).sort(function (a, c) { return S.better(a.score, c.score) ? -1 : S.better(c.score, a.score) ? 1 : 0; }).slice(0, 40).map(function (o) { return o.E; });
    }
    var cands = chosenSets.map(function (E) { return fill(E, plain, scoreCoarse); });
    cands.sort(function (a, b) { return S.better(a.score, b.score) ? -1 : S.better(b.score, a.score) ? 1 : 0; });
    var best = null;
    cands.slice(0, 12).forEach(function (c) {
      var p = polish(c.mods, c.score);
      if (!best || S.better(p.score, best.score)) best = p;
    });
    return fixed.concat(best.mods);
  }

  function applyIncarnon(w, entry) {
    var data = INC[w.name];
    if (!data) return { e: entry, evoRl: 0 };
    var sel = state.inc || [-1, -1, -1];
    if (!(sel[0] >= 0 || sel[1] >= 0 || sel[2] >= 0)) return { e: entry, evoRl: 0 };
    var e = Object.assign({}, entry);
    var isInc = /incarnon/i.test(e.AttackName || '');
    var isAoe = /aoe/i.test(e.AttackName || '');
    var evoRl = 0, changed = false;
    // EVO2: flat base damage per pellet (both forms); Blazing Barrel also adds multishot.
    var ev2 = data.evo2 && data.evo2[sel[0]];
    if (ev2 && !isAoe) {
      var baseDmg = parseFloat(e.BaseDamage);
      if (!isFinite(baseDmg)) baseDmg = (parseFloat(e.TotalDamage) || 0) / Math.max(1, parseFloat(e.Multishot) || 1);
      var oldBase = baseDmg;
      var ms = parseFloat(e.Multishot) || 1;
      if (ev2.dmgPerPellet) baseDmg += ev2.dmgPerPellet;
      if (ev2.msPerStack && ev2.maxStacks) ms += ev2.msPerStack * ev2.maxStacks;
      // The flat damage is per pellet and is spread proportionally over the weapon's existing
      // damage types. Scale the type values too, so the entry itself sums to the new base damage
      // and every later step (elemental mods, status damage, DoTs) starts from that value.
      var scale = oldBase > 0 ? baseDmg / oldBase : 1;
      if (scale !== 1) S.TYPES.forEach(function (k) {
        if (e[k] === undefined || e[k] === null || e[k] === '') return;
        var v = parseFloat(e[k]);
        if (isFinite(v)) e[k] = String(v * scale);
      });
      e.BaseDamage = String(baseDmg);
      e.Multishot = String(ms);
      e.TotalDamage = String(baseDmg * ms);
      changed = true;
    }
    // EVO3: reload speed stacks additively with reload mods, so it reaches sim.js through opts.
    var ev3 = data.evo3 && data.evo3[sel[1]];
    if (ev3 && ev3.reloadSpeed && !isInc) evoRl = ev3.reloadSpeed;
    // EVO4: base-form stats on Normal Attack, Incarnon-form status on Incarnon attacks.
    var ev4 = data.evo4 && data.evo4[sel[2]];
    if (ev4) {
      var sc = parseFloat(e.StatusChance) || 0, cc = parseFloat(e.CritChance) || 0;
      if (isInc) {
        if (ev4.incarnonStatus) { e.StatusChance = String(sc + ev4.incarnonStatus); changed = true; }
      } else {
        if (ev4.baseStatus) { e.StatusChance = String(sc + ev4.baseStatus); changed = true; }
        if (ev4.baseCrit) { e.CritChance = String(cc + ev4.baseCrit); changed = true; }
      }
    }
    if (changed) {
      // Recompute the derived values. TotalDamage is the total per shot (not per pellet),
      // so AvgShotDmg = TotalDamage x critEff; W.calc() uses it instead of its per-projectile fallback.
      var total = parseFloat(e.TotalDamage) || 0;
      var cc2 = parseFloat(e.CritChance) || 0, cm2 = parseFloat(e.CritMultiplier) || 1;
      var critEff = 1 + cc2 * (cm2 - 1);
      e.AvgShotDmg = String(total * critEff);
      e.BaseDps = ''; e.BurstDps = ''; e.SustainedDps = ''; e.LifetimeDmg = '';
    }
    return { e: e, evoRl: evoRl };
  }

  function context(w, idx) {
    var e = w.entries[idx];
    // Elemental Bonus (Kuva/Coda/Tenet): +60% of base damage of a chosen element, applied as base damage.
    if (state.elemBonus) {
      var eb = Object.assign({}, e);
      var baseDmg = parseFloat(e.BaseDamage) || 0;
      var cur = parseFloat(eb[state.elemBonus]) || 0;
      eb[state.elemBonus] = String(cur + baseDmg * 0.6);
      e = eb;
    }
    var inc = applyIncarnon(w, e);
    e = inc.e;
    var m = W.calc(e, w.slot), base = S.prepare(e, m, w.slot);
    var fam = familyFor(w), modelled = LIB[fam].mods.filter(function (x) { return x.modeled !== false; });
    var lib = modelled.filter(function (x) { return !disabled.has(x.name) && applicable(x, e) && (state.cond || !x.conditional); });
    var riven = rivenMod();
    // Forced mods: resolve names to mod objects from the weapon's lib
    var forced = state.forcedMods.filter(Boolean).map(function (name) {
      return lib.find(function (x) { return x.name === name; }) || null;
    }).filter(Boolean);
    return { w: w, e: e, m: m, base: base, fam: fam, modelled: modelled, lib: lib, fixed: (riven ? [riven] : []).concat(forced), opts: { reload: state.reload, weakRate: state.weak / 100, evoRl: inc.evoRl || 0, arcane: currentArcane(w) }, enemy: currentEnemy() };
  }
  function finish(ctx, chosen, exh) {
    var base = ctx.base, opts = ctx.opts, enemy = ctx.enemy, env = { T: state.T || 60 };
    var built = F.evaluateBuild(base, chosen, enemy, env, state.goal, opts);
    var stockOpts = Object.assign({}, opts, { arcane: null });
    var stock = F.evaluateBuild(base, [], enemy, env, state.goal, stockOpts);
    var noProcs = Object.assign({}, built.cfg); noProcs.lamT = {}; S.TYPES.forEach(function (k) { noProcs.lamT[k] = 0; });
    var evNone = F.engage(noProcs, enemy, env);
    var evNoArc = null;
    if (opts.arcane) evNoArc = F.evaluateBuild(base, chosen, enemy, env, state.goal, Object.assign({}, opts, { arcane: null })).ev;
    var contrib = {};
    S.TYPES.forEach(function (k) {
      if (built.cfg.lamT[k] > 1e-6) { var r0 = F.engage(without(built.cfg, k), enemy, env).rate; contrib[k] = r0 > 0 ? built.ev.rate / r0 - 1 : 0; }
    });
    var steady = S.evaluate(built.cfg, { armor: enemy.armor, T: 60, steps: 48, detail: true }).steady;
    return { w: ctx.w, e: ctx.e, m: ctx.m, base: base, modelled: ctx.modelled, lib: ctx.lib, chosen: built.mods, built: built, stock: stock,
      evNone: evNone, evNoArc: evNoArc, contrib: contrib, steady: steady, enemy: enemy, fam: ctx.fam, exh: exh || null };
  }

  /* ---------- exhaustive search ---------- */
  function binom(n, k) { if (k < 0 || k > n) return 0; var r = 1; for (var i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }

  /* iterates every conflict-free combination of r mods from pool (at most MAX_ELEMENTS elementals) */
  function Enumerator(pool, r, maxEl) {
    maxEl = maxEl === undefined ? MAX_ELEMENTS : maxEl;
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
          if (!conflicts(mod, chosen) && !(mod.elem && ne >= maxEl)) {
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

  function startExhaustive(ctx, heurAll, ui) {
    var fixed = ctx.fixed || [], slotsFree = SLOT_COUNT - fixed.length, maxEl = MAX_ELEMENTS - elemCount(fixed);
    var heurMods = heurAll.filter(function (m) { return fixed.indexOf(m) < 0; });                  // the Riven is fixed: only the free slots are searched
    var base = ctx.base, lib = ctx.lib, goal = state.goal, enemy = ctx.enemy, size = Math.min(slotsFree, lib.length);
    var budget = BUDGETS[state.budget].combos, K = lib.length;
    while (K > Math.max(size, heurMods.length) && binom(K, size) > budget) K--;
    function ev(mods, env) { return F.evaluateBuild(base, fixed.concat(mods), enemy, env, goal, ctx.opts); }
    var heurScore = ev(heurMods, {}).score;
    var pool = heurMods.slice(), rest = lib.filter(function (x) { return pool.indexOf(x) < 0; });
    if (pool.length + rest.length > K) {
      var ranked = rest.map(function (cand) {
        var bestSc = null;
        if (heurMods.length < slotsFree && !conflicts(cand, heurMods)) bestSc = ev(heurMods.concat(cand), {}).score;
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
    var r = Math.min(size, pool.length), en = new Enumerator(pool, r, maxEl);
    var scanEnv = { T: state.T || 60, coarse: true };                                   // coarse pass; finalists are re-scored precisely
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
      ui.done(fixed.concat(best.mods), { complete: !cancelled && pool.length === lib.length, cancelled: cancelled, tested: tested, pool: pool.length, lib: lib.length, r: r,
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
      var own = x.modeled === false ? '<span class="muted">—</span>' : !applicable(x, state.w.entries[state.idx]) ? '<span class="muted">Not usable on this weapon</span>' : (!state.cond && x.conditional) ? '<span class="muted">Conditional mods are off</span>' : disabled.has(x.name)
        ? '<button type="button" class="own-btn on" data-act="enable" data-mod="' + esc(x.name) + '">I have it now</button>'
        : '<button type="button" class="own-btn" data-act="disable" data-mod="' + esc(x.name) + '">I don’t have this</button>';
      return '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.category || '') + '</td><td>' + fx + (fx && note ? '<br>' : '') + note + '</td><td>' + (x.verified ? 'Checked' : 'Not re-checked') + '</td><td>' + own + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  function chartSvg(sim, dmgPerSec) {
    var Wd = 640, Ht = 240, L = 54, R = 12, Tp = 14, B = 30, n = sim.T, T = sim.T;
    // dmgPerSec[i] = real damage applied in second i (from fightSim run 0)
    var dpsRaw = dmgPerSec || [];
    var dps = [];
    for (var i = 0; i <= n; i++) {
      var v = dpsRaw[i];
      dps.push(isFinite(v) ? v : 0);
    }
    var dpsP10 = [], dpsP90 = [];
    for (var i = 0; i <= n; i++) { dpsP10.push(0); dpsP90.push(0); } // single run: no percentiles
    var ymax = 0; dps.forEach(function (v) { if (v > ymax) ymax = v; });
    ymax = Math.max(ymax * 1.08, 1);
    function fmtBig(v) { if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M'; if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k'; return Math.round(v).toString(); }
    function X(i) { return L + i / n * (Wd - L - R); }
    function Xt(t) { return L + t / T * (Wd - L - R); }
    function Y(v) { return Tp + (1 - v / ymax) * (Ht - Tp - B); }
    var pts = function (arr) { return arr.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' '); };
    var band = pts(dpsP90) + ' ' + dpsP10.map(function (v, i) { return X(n - i) + ',' + Y(dpsP10[n - i]); }).join(' ');
    var grid = '', xs = '', g, s, step = n <= 40 ? 10 : n <= 130 ? 20 : 60;
    for (g = 0; g <= 4; g++) { var v = ymax * g / 4; grid += '<line x1="' + L + '" x2="' + (Wd - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="ax">' + fmtBig(v) + '</text>'; }
    for (s = 0; s <= n; s += step) xs += '<text x="' + X(s) + '" y="' + (Ht - 8) + '" text-anchor="middle" class="ax">' + s + ' s</text>';
    // Reload bands (from run 0)
    var reloadBands = '';
    (sim.reloadEvents || []).forEach(function (re) {
      var x1 = Xt(re.start), x2 = Xt(Math.min(re.end, T));
      reloadBands += '<rect x="' + Math.min(x1, x2) + '" y="' + Tp + '" width="' + Math.abs(x2 - x1) + '" height="' + (Ht - Tp - B) + '" class="rlb"/>';
    });
    return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" class="chart" role="img" aria-label="Effective DPS over ' + T + ' seconds">' + grid + xs + reloadBands +
      '<polygon points="' + band + '" class="band"/><polyline points="' + pts(dps) + '" class="avg"/></svg>' +
      '<p class="legend"><span><i class="k-avg"></i>Effective DPS (damage/s)</span><span><i class="k-band"></i>10–90% of runs</span><span><i class="k-rl"></i>Reload</span></p>';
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
    var loadStart = Date.now();
    out.innerHTML = head + '<div class="empty"><h2>Fighting ' + esc(currentEnemy().name) + '…</h2><p><span class="loading">⟳ Calculating build…</span> <span id="loadElapsed" style="font-size:.9rem">0 s</span><br><span class="muted">Testing mod combinations against the enemy.</span></p></div>';
    if (activeJob) { activeJob.cancel(); activeJob = null; }
    setTimeout(function () {
      if (my !== token) return;
      var key = cacheKey(), R = cache.get(key);
      if (R) { draw(R, head, Date.now() - loadStart); out.removeAttribute('aria-busy'); return; }
      var ctx = context(w, state.idx);
       // Auto elemental bonus: try each available element, keep the best.
       if (state.autoElem) {
         var ebOpts = ['Impact', 'Heat', 'Cold', 'Electricity', 'Toxin', 'Magnetic', 'Radiation'];
         var bestR2 = null, bestRate2 = -Infinity, savedElem = state.elemBonus;
         ebOpts.forEach(function (el) {
           state.elemBonus = el;
           var c2 = context(w, state.idx);
           var h2 = optimize(c2, c2.lib, {});
           var r2 = finish(c2, h2);
           if (r2.built.ev.rate > bestRate2) { bestRate2 = r2.built.ev.rate; bestR2 = r2; bestR2._autoElem = el; }
         });
         state.elemBonus = bestR2._autoElem;
         R = bestR2; remember(key, R); draw(R, head, Date.now() - loadStart); out.removeAttribute('aria-busy'); return;
       }
       if (state.autoArc) {
          var arcOpts = [{ name: '', rank: 0 }].concat(arcaneOptions(w).map(function (a) { return { name: a.name, rank: 0 }; }));
          var bestR = null, bestRate = -Infinity;
          arcOpts.forEach(function (ao) {
            state.arc = ao.name;
            var c2 = context(w, state.idx);
            var h2 = optimize(c2, c2.lib, {});
            var r2 = finish(c2, h2);
            var rate = (r2 && r2.built && r2.built.ev) ? r2.built.ev.rate : 0;
            if (rate > bestRate) { bestRate = rate; bestR = r2; bestR._autoArc = ao.name || 'None'; }
          });
          state.arc = (bestR._autoArc === 'None') ? '' : bestR._autoArc;
          R = bestR; remember(key, R); draw(R, head, Date.now() - loadStart); out.removeAttribute('aria-busy'); return;
        }
        var heur = optimize(ctx, ctx.lib, {});
      if (!state.exh) { R = finish(ctx, heur); remember(key, R); draw(R, head, Date.now() - loadStart); out.removeAttribute('aria-busy'); return; }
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
          draw(R2, head, Date.now() - loadStart); out.removeAttribute('aria-busy');
        }
      });
      activeJob = job; job.start();
    }, 30);
  }
  function rivenKey() { return state.rv.on ? JSON.stringify([state.rv.el, state.rv.fac, state.rv.stats]) : ''; }
  function cacheKey() {
    var c = state.custom;
    return [rivenKey(), state.w.key, state.idx, state.goal, state.T, state.reload, state.weak, state.cond, state.arc, state.autoArc, state.elemBonus, state.autoElem, state.exh ? state.budget : 'quick', state.level, state.eximus, state.sp, state.inc.join(','),
      [c.faction, c.health, c.shield, c.armor, c.cap, c.base].join(','), Array.from(disabled).sort().join('|')].join('#');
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
    var e = R.enemy, ev = R.built.ev, faction = ED.factions[state.custom.faction];
    var weak = [], res = [];
    Object.keys(faction.mods).forEach(function (k) { (faction.mods[k] > 0 ? weak : res).push(k + ' ' + (faction.mods[k] > 0 ? '+' : '−') + Math.abs(faction.mods[k] * 100) + '%'); });
    function cell(label, v, sub) { return '<div><span>' + label + '</span><strong>' + v + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
    var cells = '';
    if (e.overguard > 0) cells += cell('Overguard', fmt(e.overguard, 0), ev.tOverguard ? 'gone in ' + fmtTime(ev.tOverguard) : '');
    if (e.shield > 0) cells += cell('Shield', fmt(e.shield, 0), ev.tShield ? 'gone in ' + fmtTime(ev.tShield) : '');
    cells += cell('Health', fmt(e.health, 0));
    cells += cell('Armor', e.armor > 0 ? fmt(e.armor, 0) : '0', e.armor > 0 ? fmt(e.dr * 100, 0) + '% damage reduction' + (e.armorCapped ? ' · capped (would be ' + fmt(e.armorUncapped, 0) + ')' : (e.armorCap ? ' · unit cap ' + fmt(e.armorCap, 0) : '')) : 'no reduction');
    cells += cell('Total to remove', fmt(e.pool, 0));
    return '<section class="panel" style="margin-bottom:20px"><h3>Target · ' + esc(e.name) + ' · level ' + (e.steelPath ? e.inputLevel + ' + 100 Steel Path = ' + e.level : e.level) + (e.eximus ? ' · Eximus' : '') + '</h3>' +
      '<div class="simstats enemystats">' + cells + '</div>' +
      '<p class="muted" style="margin:0;font-size:.92rem">' + esc(e.faction || faction.scaling) + ' · Weak to: <strong style="color:var(--text)">' + esc(weak.join(', ') || 'nothing in particular') + '</strong> · Resists: <strong style="color:var(--text)">' + esc(res.join(', ') || 'nothing in particular') + '</strong></p></section>';
  }

  function incarnonPanel(w) {
    var data = INC[w.name];
    if (!data) return '';
    function options(arr, sel) {
      return '<option value="-1"' + (sel < 0 ? ' selected' : '') + '>— None —</option>' +
        arr.map(function (x, i) {
          var parts = [];
          if (x.dmgPerPellet) parts.push('+' + x.dmgPerPellet + ' dmg/pellet');
          if (x.msPerStack && x.maxStacks) parts.push('+' + (x.msPerStack * x.maxStacks).toFixed(2) + ' multishot');
          if (x.reloadSpeed) parts.push('+' + Math.round(x.reloadSpeed * 100) + '% reload');
          if (x.baseStatus) parts.push('+' + (x.baseStatus * 100).toFixed(1).replace(/\.0$/, '') + '% base status');
          if (x.baseCrit) parts.push('+' + (x.baseCrit * 100).toFixed(1).replace(/\.0$/, '') + '% base crit');
          if (x.incarnonStatus) parts.push('+' + Math.round(x.incarnonStatus * 100) + '% Incarnon status');
          var text = x.name + (parts.length ? ' · ' + parts.join(', ') : '');
          return '<option value="' + i + '"' + (sel === i ? ' selected' : '') + '>' + esc(text) + '</option>';
        }).join('');
    }
    return '<section class="panel" style="margin-bottom:14px"><h3>Incarnon Genesis · ' + esc(w.name) + '</h3>' +
      '<p class="muted" style="margin:0 0 12px;font-size:.9rem">' + esc(data.genesis) + ' installed. EVO1 (Incarnon Form) is always unlocked. Pick one perk per tier; leave a tier on None to ignore it.</p>' +
      '<div class="scenario">' +
        '<label class="levelbox"><span>EVO2</span><select class="select" id="incEvo2" aria-label="EVO2 evolution">' + options(data.evo2 || [], state.inc[0]) + '</select></label>' +
        '<label class="levelbox"><span>EVO3</span><select class="select" id="incEvo3" aria-label="EVO3 evolution">' + options(data.evo3 || [], state.inc[1]) + '</select></label>' +
        '<label class="levelbox"><span>EVO4</span><select class="select" id="incEvo4" aria-label="EVO4 evolution">' + options(data.evo4 || [], state.inc[2]) + '</select></label>' +
      '</div>' +
      '<p class="muted" style="margin:10px 0 0;font-size:.85rem">EVO2 damage/multishot applies to Normal Attack and Incarnon Form (not the AoE); the flat damage is per pellet and raises the weapon\'s base damage before mods. EVO3 reload and EVO4 base crit/status apply to Normal Attack; EVO4 Incarnon status applies to Incarnon Form. Blazing Barrel is modeled at 5 stacks. Status above 100% is modeled as guaranteed procs plus a fractional extra proc. Not modeled: weakpoint charge, transformation and the separate Incarnon magazine.</p></section>';
  }

  function draw(R, head, loadMs) {
    if (loadTimer) { clearInterval(loadTimer); loadTimer = null; }
    var w = R.w, cfg = R.built.cfg, ev = R.built.ev, sCfg = R.stock.cfg, sEv = R.stock.ev, melee = w.slot === 'Melee', e = R.enemy;
    var loadHtml = loadMs ? '<p class="muted" style="font-size:.85rem; margin-top:6px">Calculated in ' + (loadMs / 1000).toFixed(1) + ' s</p>' : '';
    // Per-slot DPS contribution: rate of the full build vs. the build without that mod.
    var slotPct = [];
    var fullRate = (ev.dps || ev.rate) || 0;
    var opts = R.opts;
    for (var si = 0; si < SLOT_COUNT; si++) {
      var cc = R.chosen[si];
      if (!cc || cc.isRiven) { slotPct.push(null); continue; }
      var without = R.chosen.filter(function (m, idx) { return idx !== si; });
      var wBuild = F.evaluateBuild(R.base, without, R.enemy, { T: state.T || 60 }, state.goal, opts);
      var wRate = (wBuild && wBuild.ev) ? wBuild.ev.rate : 0;
      var baseRate = (R.stock && R.stock.ev && (R.stock.ev.dps || R.stock.ev.rate)) ? (R.stock.ev.dps || R.stock.ev.rate) : (fullRate || 1);
      var p = (fullRate - wRate) / baseRate * 100;
      slotPct.push(p);
    }
    // Elemental bonus contribution % (relative to base weapon).
    var ebPct = 0, ebPctStr = '0.0';
    if (state.elemBonus || state.autoElem) {
      var optsNoEb = Object.assign({}, R.opts);
      // remove elemBonus by forcing empty
      var savedEb = state.elemBonus, savedAuto = state.autoElem;
      state.elemBonus = ''; state.autoElem = false;
      var noEbCtx = context(w, state.idx);
      var noEbBuild = F.evaluateBuild(noEbCtx.base, R.chosen, noEbCtx.enemy, { T: state.T || 60 }, state.goal, optsNoEb);
      state.elemBonus = savedEb; state.autoElem = savedAuto;
      var noEbRate = (noEbBuild && noEbBuild.ev) ? (noEbBuild.ev.dps || noEbBuild.ev.rate) : 0;
      var baseRate2 = (R.stock && R.stock.ev && (R.stock.ev.dps || R.stock.ev.rate)) ? (R.stock.ev.dps || R.stock.ev.rate) : (fullRate || 1);
      ebPct = (fullRate - noEbRate) / baseRate2 * 100;
      ebPctStr = (ebPct >= 1000 || ebPct <= -1000) ? ((ebPct/1000).toFixed(1) + 'k') : ebPct.toFixed(1);
    }
    var slots = '';
    for (var i = 0; i < SLOT_COUNT; i++) {
      var c = R.chosen[i];
      var _p = slotPct[i];
      var _ps = (_p == null) ? '' : ((_p >= 1000 || _p <= -1000) ? ((_p/1000).toFixed(1) + 'k') : _p.toFixed(1));
      var pctStr = (slotPct[i] != null) ? ' <span class="muted" style="font-size:.78rem">(' + (_p >= 0 ? '+' : '') + _ps + '% DPS)</span>' : '';
      slots += c && c.isRiven ? '<div class="slot riven-slot"><span class="n">SLOT ' + (i + 1) + ' · RIVEN</span><span class="name">Your Riven</span><span class="fx">' + (fxText(c) || 'no stats yet') + '</span><span class="muted" style="font-size:.78rem">Locked in. Turn the Riven off above to remove it.</span></div>'
        : c ? '<div class="slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">' + esc(c.name) + (c.verified ? '' : ' <span class="muted" title="Value not re-checked against the wiki">≈</span>') + pctStr + '</span><span class="fx">' + fxText(c) + '</span><button type="button" class="own-btn" data-act="disable" data-mod="' + esc(c.name) + '">I don’t have this</button></div>'
        : '<div class="slot empty-slot"><span class="n">SLOT ' + (i + 1) + '</span><span class="name">Free — no further gain from the mod library</span></div>';
    }
    // Arcane contribution % (relative to base weapon).
    var arcPctStr = '';
    var curArc = currentArcane(w);
    if (curArc) {
      var optsNoArc = { reload: state.reload, weakRate: state.weak / 100, arcane: null };
      var noArcBuild = F.evaluateBuild(R.base, R.chosen, R.enemy, { T: state.T || 60 }, state.goal, optsNoArc);
      var noArcRate = (noArcBuild && noArcBuild.ev) ? noArcBuild.ev.rate : 0;
      var baseRate = (R.stock && R.stock.ev && (R.stock.ev.dps || R.stock.ev.rate)) ? (R.stock.ev.dps || R.stock.ev.rate) : (fullRate || 1);
      var ap = (fullRate - noArcRate) / baseRate * 100;
      var aps = (ap >= 1000 || ap <= -1000) ? ((ap/1000).toFixed(1) + 'k') : ap.toFixed(1);
      arcPctStr = '(' + (ap >= 0 ? '+' : '') + aps + '% DPS)';
    }
    slots += exilusCard(w, R.e) + arcaneCard(w, arcPctStr);
    var elOrder = R.chosen.filter(function (x) { return x.elem; });
    var elems = cfg.elemResult.map(function (r) { return r.parts.length > 1 ? r.type + ' (' + r.parts.join(' + ') + ')' : r.type; });
    var natives = ['Heat', 'Cold', 'Electricity', 'Toxin'].filter(function (k) { return R.base.share[k] > 0; });
    var elemNote = elOrder.length ? '<p class="muted" style="margin-top:14px;font-size:.9rem">Slots are read left to right, top to bottom. ' +
      (elOrder.length > 1 ? 'Place the elemental mods in this order: <strong style="color:var(--text)">' + esc(elOrder.map(function (x) { return x.name; }).join(' → ')) + '</strong>. ' : '') +
      'Resulting elements: <strong style="color:var(--text)">' + esc(elems.join(' · ')) + '</strong>.' +
      (natives.length ? ' This weapon’s innate ' + esc(natives.join(' + ')) + ' counts as a 9th slot and joins the combination.' : '') + '</p>' : '';

    var setLines = setSummary(R.chosen).map(function (x) {
      return '<p class="muted" style="margin-top:10px;font-size:.9rem"><strong style="color:var(--text)">' + esc(x.name) + ' set</strong> · ' + x.n + ' of ' + x.of + ' pieces on this weapon (Warframe pieces add to the count): ' + esc(x.text) + '. ' +
        (x.affects ? 'This bonus is included in the calculation.' : 'Not counted: ' + esc(x.why)) + '</p>';
    }).join('');
    elemNote += setLines;
    var f0 = function (v) { return fmt(v, 0); }, t = function (v) { return fmtTime(v, false); };
    var sT = fmtTime(sEv.ttk, sEv.capped), bT = fmtTime(ev.ttk, ev.capped);
    var cmp = '<table class="cmp"><thead><tr><th scope="col">Stat</th><th scope="col">Stock</th><th scope="col">Built</th><th scope="col">Change</th></tr></thead><tbody>' +
      '<tr class="key"><td>Time to kill</td><td>' + sT + '</td><td>' + bT + '</td><td>' + (isFinite(sEv.ttk) && isFinite(ev.ttk) && sEv.ttk > ev.ttk * 1.0005 ? '<span class="up">' + fmt((ev.ttk / sEv.ttk - 1) * 100, 0) + '%</span>' : '<span class="muted">—</span>') + '</td></tr>' +
      line('Kills per minute', 60 * sEv.rate, 60 * ev.rate, function (v) { return fmt(v, v < 10 ? 2 : 1); }) +
      line('Effective DPS vs this enemy', e.pool * sEv.rate, e.pool * ev.rate, f0) +
      line('Status procs / s', sCfg.lam, cfg.lam, function (v) { return fmt(v, 2); }) +
       line('Critical hits / s', Math.min(1, sCfg.cc) * sCfg.rate * sCfg.P, Math.min(1, cfg.cc) * cfg.rate * cfg.P, function (v) { return fmt(v, 2); }) +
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

    if (R.evNoArc) {
      var gainArc = R.evNoArc.rate > 0 ? (ev.rate / R.evNoArc.rate - 1) * 100 : 0, arcTxt;
      if (cfg.arcCrit) {
        arcTxt = ' ' + esc(state.arc) + ' raises this build’s average crit chance from <strong style="color:var(--text)">' + pct(cfg.cc, 0) + '</strong> to <strong style="color:var(--text)">' + pct(cfg.ccAvg, 0) + '</strong> and makes it kill <strong style="color:var(--text)">' + fmt(gainArc, 0) + '%</strong> faster (' + fmtTime(R.evNoArc.ttk, R.evNoArc.capped) + ' → ' + bT + ').' +
          ' Its gain is largest when your own crit chance is low and shrinks as it rises, so it can replace crit chance mods.';
      } else {
        arcTxt = ' ' + esc(state.arc) + ' makes it kill <strong style="color:var(--text)">' + fmt(gainArc, 0) + '%</strong> faster (' + fmtTime(R.evNoArc.ttk, R.evNoArc.capped) + ' → ' + bT + '); you keep about <strong style="color:var(--text)">' + fmt(ev.arcStart || 0, 1) + '</strong> stacks when each fight starts (' + fmt((ev.arcAvg || 0), 1) + ' on average during it).';
      }
      headline = headline.replace(/<\/p>$/, '') + arcTxt + '</p>';
    }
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
      '<li>The enemy is defined by you: its faction and its base stats at the base level. They scale with the wiki’s Enemy Level Scaling formulas (health, shield, armor, Eximus bonus, Overguard). Weaknesses and resistances are the faction’s damage type modifiers.</li>' +
      '<li>Damage hits Overguard first, then shields, then health. Armor only reduces health damage (90% × armor / 2700); Toxin skips shields; Slash status damage ignores armor and weaknesses; Magnetic boosts shield and Overguard damage; Viral boosts health damage.</li>' +
      '<li>Every pellet rolls crit and status. The status type is chosen by each damage type’s share of the modded damage, so a mostly-Heat weapon mostly procs Heat.</li>' +
      '<li>Bleed, Burn, Poison, Shock and Gas deal their per-tick damage for 6 ticks and stack. Corrosive and Heat strip armor, Cold adds crit multiplier and Puncture adds crit chance, each with its stack cap.</li>' +
      '<li>Elements combine like in the game: mods are read left to right, top to bottom; only the first mod of each element sets its position; the weapon’s innate elements count as a 9th slot; the distinct elements then combine in pairs (1st + 2nd, 3rd + 4th).</li>' +
      '<li>The optimiser uses an analytic expected-value model (stacks are Poisson-distributed, and they build up from the moment the enemy spawns). The chart is a separate shot-by-shot simulation of the final build: when the enemy dies it respawns at once with fresh stacks, and kills are counted.</li>' +
      '<li>Weak point hits (set with “Weak point hits”) multiply damage by the enemy’s weak point multiplier (3× unless stated) and use weak point crit chance. Pistol Acuity adds 1.5× per +100% weak point damage and locks multishot.</li>' +
      '<li>Faction mods (Expel…) multiply all damage against their faction only. Status damage multiplies the damage of status procs. Status duration lengthens debuff stacks and adds DoT ticks. Hemorrhage turns a share of Impact procs into extra Slash procs.</li>' +
      '<li>Weapon arcanes (Arcane Adapter slot): Secondary Merciless adds damage per kill stack (additive with damage mods) and, at max rank, +30% reload speed; because stacks depend on how fast you kill, the model fights the enemy over and over until the stack count settles. Secondary Enervate adds +10% absolute crit chance per hit and resets after a number of big crits; its average crit chance is computed from that cycle (it matches the wiki’s formula within 0.8 percentage points).</li>' +
      '<li>Weapons have 8 general slots plus one Exilus slot (it needs an Exilus Weapon Adapter). Only Exilus mods fit in the Exilus slot, and the wiki lists only utility mods there, so the slot does not change the time to kill; pick the one you prefer.</li>' +
      '<li>Cannonade mods only fit semi-auto triggers and lock fire rate; Acuity mods lock multishot. Locked stats ignore every bonus and penalty.</li>' +
      '<li>Armor reduces health damage linearly (90% × armor / 2700, capped at 2700 armor for 90%). Steel Path adds 100 levels and multiplies health and shields by 2.5.</li>' +
      '<li>Incarnon Genesis: for the Strun Wraith, the evolution panel applies the selected perks. EVO2 damage/multishot goes to Normal Attack and Incarnon Form; EVO3 reload and EVO4 base crit/status go to Normal Attack; EVO4 Incarnon status goes to Incarnon Form. Weakpoint charge, transformation and the separate Incarnon magazine are not modeled.</li>' +
      '<li>Status chance above 100% is modeled like the game: floor(sc) guaranteed procs per hit plus the fraction as a chance of one extra proc (110% = 1 proc + 10% chance of 2). The analytic model uses the expected proc rate; the shot-by-shot simulation rolls it exactly.</li>' +
      '<li>Not modelled: shield gate, shield regeneration, area effects, enemy abilities, punch through and Steel Path. Conditional mods are counted as always active at full stacks unless you turn them off.</li></ul></details>';

    out.innerHTML = head + loadHtml + exhBanner(R) + enemyPanel(R) +
      (w.entries.length > 1 ? '<div class="attack-picker"><label class="label" for="attackSel">Attack mode</label><select id="attackSel" class="select">' +
        w.entries.map(function (x, i) { return '<option value="' + i + '"' + (i === state.idx ? ' selected' : '') + '>' + esc(x.AttackName || 'Normal Attack') + '</option>'; }).join('') + '</select></div>' : '') +
      incarnonPanel(w) +
      '<div class="build-layout one"><section class="panel"><h3>Elemental Bonus (Kuva/Coda/Tenet)</h3><div class="scenario"><label class="levelbox"><span>Element</span><select class="select" id="elemBonusSel"><option value="">— None —</option>' + ['Impact','Heat','Cold','Electricity','Toxin','Magnetic','Radiation'].map(function (el) { return '<option value="' + el + '"' + (state.elemBonus === el ? ' selected' : '') + '>' + el + '</option>'; }).join('') + '</select></label><label class="switch"><input type="checkbox" id="autoElemChk" ' + (state.autoElem ? 'checked' : '') + '><span class="track"></span>Auto elemental bonus</label>' + (state.elemBonus || state.autoElem ? ' <span class="muted" style="font-size:.78rem">(' + (ebPct >= 0 ? '+' : '') + ebPctStr + '% DPS)</span>' : '') + '</div></section>' +
     '<section class="panel"><h3>Recommended mods · ' + GOALS[state.goal].label + '</h3><div class="slots">' + slots + '</div>' + elemNote + '</section>' +
      '<section class="panel"><h3>Stock vs. built</h3>' + cmp + headline + '</section></div>' +
      statusPanel + simPanel + offPanel +
      '<div class="notice"><strong>Estimate, not a game-accurate simulator.</strong> Uses max-rank standard mods only and ignores mod capacity, polarities, Rivens, arcanes and enemy abilities. Enemy base stats come from the wiki; the scaling formulas were derived by the community from in-game testing. Mod values marked ≈ were not re-checked against the wiki.</div>' +
      how + '<details class="how"><summary>Mod library · ' + esc(LIB[R.fam].label) + '</summary>' + libHtml + '</details>';

    var sel = document.getElementById('attackSel');
    if (sel) sel.addEventListener('change', function () { state.idx = parseInt(sel.value, 10); state.simPending = true; sync(); renderIfPending(); });
    [['incEvo2', 0], ['incEvo3', 1], ['incEvo4', 2]].forEach(function (p) {
      var el = document.getElementById(p[0]);
      if (el) el.addEventListener('change', function () {
        state.inc[p[1]] = parseInt(el.value, 10);
        state.simPending = true; sync(); renderIfPending();
      });
    });
    runSim(R);
  }

  function runSim(R) {
    var box = document.getElementById('simBox'), my = token;
    if (!box) return;
    setTimeout(function () {
      if (my !== token) return;
      var t0 = Date.now(), runs = state.T >= 120 ? 60 : 120, sim = F.fightSim(R.built.cfg, R.enemy, { T: state.T }, runs, state.seed), ms = Date.now() - t0;
      var bc = R.built.cfg, bev = R.built.ev;
      var changed = '';
      var ttk = bev.ttk, killsModel = state.T / ttk;
      // Stats during simulation for every stack-based arcane equipped in the build.
      // Format: "Arcano: maxStacks = Stat valorBuilt - maxSim" (e.g. Secondary Enervate: 7 = Crit chance 10% - 17%).
      // Shows every equipped stack arcane, even if its stacks never left 0 during the sim.
      var rows = [];
      var statInfo = {
        enS: { name: 'Secondary Enervate', stat: 'Crit chance', cur: function () { return pct(bc.cc, 1); }, max: function (s) { return pct(bc.cc + s.max * 0.10, 1); }, active: function () { return !!bc.arcCrit; }, key: 'enS' },
        gsN: { name: 'Galvanized Shot', stat: 'Direct damage', cur: function () { return '100%'; }, max: function (s) { return (100 + s.max * 40) + '%'; }, active: function () { return !!bc.gsStacks; }, key: 'gsN' },
        gcN: { name: 'Galvanized Crosshairs', stat: 'Crit damage', cur: function () { return fmt(bc.cm * 100, 0) + '%'; }, max: function (s) { return fmt((bc.cm + s.max * 0.40) * 100, 0) + '%'; }, active: function () { return !!bc.gcStacks; }, key: 'gcN' },
        gdN: { name: 'Galvanized Diffusion', stat: 'Multishot', cur: function () { return fmt(bc.P, 2) + 'x'; }, max: function (s) { return fmt(bc.P * (1 + s.max * 0.30), 2) + 'x'; }, active: function () { return !!bc.gdStacks; }, key: 'gdN' },
        arcN: { name: 'Secondary Merciless', stat: 'Damage', cur: function () { return '100%'; }, max: function (s) { return (100 + s.max * (bc.arc ? bc.arc.per * 100 : 0)) + '%'; }, active: function () { return !!bc.arc; }, key: 'arcN' },
        flareStacks: { name: 'Cascadia Flare', stat: 'Damage', cur: function () { return '100%'; }, max: function (s) { return (100 + s.max * (bc.arcFlare ? bc.arcFlare.per * 100 : 0)) + '%'; }, active: function () { return !!bc.arcFlare; }, key: 'flareStacks' }
      };
      Object.keys(statInfo).sort().forEach(function (k) {
        var info = statInfo[k];
        if (!info.active()) return;
        var s = sim.changedStats && sim.changedStats[info.key] ? sim.changedStats[info.key] : { min: 0, max: 0 };
        rows.push('<span class="stack">' + esc(info.name) + ': ' + s.max + ' = ' + esc(info.stat) + ' ' + info.cur() + ' - ' + info.max(s) + '</span>');
      });
      if (rows.length) {
        changed = '<div class="stackstats"><span style="font-weight:bold">Stats during simulation:</span> ' + rows.join('  ') + '</div>';
      }
      box.innerHTML = '<div class="simstats"><div><span>Kills in ' + (state.T >= 120 ? state.T / 60 + ' min' : state.T + ' s') + '</span><strong>' + fmt(sim.kills, 1) + '</strong><small>' + sim.killsP10 + '–' + sim.killsP90 + ' typical</small></div>' +
        '<div><span>Time to kill (simulated)</span><strong>' + (sim.ttk === null ? 'no kills' : fmtTime(sim.ttk)) + '</strong>' + (sim.killedRuns < 1 && sim.ttk !== null ? '<small>only in ' + fmt(sim.killedRuns * 100, 0) + '% of runs</small>' : '') + '</div>' +
        '<div><span>Time to kill (model)</span><strong>' + fmtTime(ttk, R.built.ev.capped) + '</strong></div>' +
        '<div><span>Kills (model)</span><strong>' + fmt(killsModel, 1) + '</strong></div></div>' +
        changed +
        chartSvg(sim, sim.dmgPerSec) +
        '<p class="muted" style="font-size:.88rem;margin:6px 0 12px">' + runs + ' simulated fights (' + ms + ' ms). The simulated time to kill averages only enemies that died within the fight, so it reads low when kills are rare; the first magazine also fires before any reload.</p>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="resim">Run again</button>';
    }, 20);
  }

  function sync() {
    if (!state.w) return;
    try {
      var p = new URLSearchParams({ weapon: state.w.name, slot: state.w.slot, goal: state.goal, time: state.T, level: state.level });
      if (state.eximus) p.set('eximus', '1');
      if (state.sp) p.set('sp', '1');
      var c = state.custom; p.set('cf', c.faction); p.set('ch', c.health); p.set('cs', c.shield); p.set('ca', c.armor); if (c.cap) p.set('cc', c.cap); p.set('cb', c.base);
      if (!state.reload) p.set('reload', '0');
      if (state.weak) p.set('weak', state.weak);
      if (state.exilus) p.set('exilus', state.exilus);
      if (state.rv.on) {
        p.set('rv', '1'); if (state.rv.el) p.set('rvel', state.rv.el); if (state.rv.fac) p.set('rvfac', state.rv.fac);
        RV_FIELDS.forEach(function (f) { if (state.rv.stats[f[0]] !== '') p.set(f[1], state.rv.stats[f[0]]); });
      }
      if (state.arc) { p.set('arc', state.arc); }
      if (state.autoArc) p.set('autoarc', '1');
      if (state.inc.some(function (v) { return v >= 0; })) p.set('inc', state.inc.join(','));
      if (state.forcedMods.length) p.set('fm', state.forcedMods.join(','));
      if (state.elemBonus) p.set('elembonus', state.elemBonus);
      if (state.autoElem) p.set('autoelem', '1');
      if (!state.cond) p.set('cond', '0');
      if (state.exh) { p.set('exh', '1'); p.set('budget', state.budget); }
      if (state.idx !== state.w.mainIdx) p.set('attack', state.idx);
      history.replaceState(null, '', location.pathname + '?' + p.toString());
    } catch (e) { /* file:// restrictions */ }
  }
  function choose(w, idx) {
    if (state.w && state.w.name !== w.name) state.inc = [-1, -1, -1];
    state.w = w; state.idx = idx; input.value = w.name;
    document.title = 'Autobuild · ' + w.name + ' · Warframe Autobuild';
    sync(); state.simPending = true; // do NOT simulate: user must click Simular
  }

  /* ---------- controls ---------- */
  var levelIn = document.getElementById('levelIn');
  (function fillEnemyControls() {
    document.getElementById('cFaction').innerHTML = Object.keys(ED.factions).map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + '</option>'; }).join('');
    document.getElementById('levelChips').innerHTML = [30, 60, 100, 150, 200, 300].map(function (l) { return '<button type="button" class="chip" data-level="' + l + '">Level ' + l + '</button>'; }).join('');
  })();
  function paintControls() {
    Array.prototype.forEach.call(document.querySelectorAll('#goalSeg .seg'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-goal') === state.goal)); });
    Array.prototype.forEach.call(document.querySelectorAll('#timeSeg .seg'), function (b) { b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-time'), 10) === state.T)); });
    document.getElementById('goalHint').textContent = GOALS[state.goal].hint;
    document.getElementById('reloadSwitch').checked = state.reload;
    document.getElementById('condSwitch').checked = state.cond;
    document.getElementById('rvSwitch').checked = state.rv.on; document.getElementById('rvFields').hidden = !state.rv.on;
    Object.keys(RV_IDS).forEach(function (k) { document.getElementById(RV_IDS[k]).value = state.rv.stats[k]; });
    document.getElementById('rvEl').value = state.rv.el; document.getElementById('rvFac').value = state.rv.fac;
    var rvEmpty = state.rv.on && !RV_FIELDS.some(function (f) { return state.rv.stats[f[0]] !== '' && rvNum(f[0]) !== 0; });
    document.getElementById('rvHint').style.color = rvEmpty ? 'var(--pink)' : '';
    document.getElementById('rvHint').textContent = rvEmpty ? 'Your Riven has no stats yet, so it only takes up a slot. Type its numbers above.' : 'Make your Riven here, outside the slots. When applied, it always takes one of the 8 slots and the autobuild finds the best 7 other mods around it, choosing where it goes. Type the numbers exactly as the game shows them (negative values are fine, blank counts as 0). Since Hotfix 44.1.3 every Riven uses the same stat range (the old 1.2 disposition), so no weapon-specific multiplier is involved.';
    paintForcedMods(state.w);
    document.getElementById('weakSel').value = String(state.weak);
    document.getElementById('exhSwitch').checked = state.exh;
    var bs = document.getElementById('exhBudget'); bs.hidden = !state.exh; bs.value = state.budget;
    levelIn.value = state.level; document.getElementById('eximusSwitch').checked = state.eximus; document.getElementById('spSwitch').checked = state.sp;
    var simBtn = document.getElementById('simBtn');
    if (simBtn) simBtn.classList.toggle('pending', state.simPending);
    var c = state.custom;
    document.getElementById('cFaction').value = c.faction; document.getElementById('cHealth').value = c.health; document.getElementById('cShield').value = c.shield;
    document.getElementById('cArmor').value = c.armor; document.getElementById('cCap').value = c.cap || ''; document.getElementById('cBase').value = c.base;
    var fac = ED.factions[c.faction], weak = [], res = [];
    Object.keys(fac.mods).forEach(function (k) { (fac.mods[k] > 0 ? weak : res).push(k); });
    document.getElementById('enemyHint').textContent = c.faction + ' · weak to ' + (weak.join(', ') || 'nothing in particular') + ' · resists ' + (res.join(', ') || 'nothing in particular') + '. Enter the BASE stats from the enemy’s wiki page (for example the Butcher: health 50, armor 5, base level 1), not the values shown at a high level: they scale with the level you choose, and armor is capped at 2700. If the unit has its own lower armor cap (the Butcher: 360), enter it in “Armor cap”.';
    Array.prototype.forEach.call(document.querySelectorAll('#levelChips .chip'), function (b) { b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-level'), 10) === state.level)); });
  }
  function changed() { paintControls(); sync(); state.simPending = true; }
  function renderIfPending() {
    if (state.simPending) {
      state.simPending = false;
      var btn = document.getElementById('simBtn');
      if (btn) btn.classList.remove('pending');
      render();
    }
  }
  document.getElementById('goalSeg').addEventListener('click', function (ev) { var b = ev.target.closest('.seg'); if (!b) return; state.goal = b.getAttribute('data-goal'); changed(); });
  document.getElementById('timeSeg').addEventListener('click', function (ev) { var b = ev.target.closest('.seg'); if (!b) return; state.T = parseInt(b.getAttribute('data-time'), 10); changed(); });
  levelIn.addEventListener('change', function () { var v = parseInt(levelIn.value, 10); state.level = isFinite(v) ? Math.min(9999, Math.max(1, v)) : state.level; changed(); });
  document.getElementById('levelChips').addEventListener('click', function (ev) { var b = ev.target.closest('[data-level]'); if (!b) return; state.level = parseInt(b.getAttribute('data-level'), 10); changed(); });
  document.getElementById('eximusSwitch').addEventListener('change', function (ev) { state.eximus = ev.target.checked; changed(); });
  document.getElementById('spSwitch').addEventListener('change', function (ev) { state.sp = ev.target.checked; changed(); });
  [['cFaction', 'faction', false], ['cHealth', 'health', true], ['cShield', 'shield', true], ['cArmor', 'armor', true], ['cCap', 'cap', true], ['cBase', 'base', true]].forEach(function (f) {
    document.getElementById(f[0]).addEventListener('change', function (ev) {
      if (f[1] === 'cap' && ev.target.value.trim() === '') { state.custom.cap = 0; changed(); return; }   // blank = no unit cap
      var v = f[2] ? parseInt(ev.target.value, 10) : ev.target.value;
      if (f[2]) v = isFinite(v) ? Math.max(f[1] === 'health' || f[1] === 'base' ? 1 : 0, v) : state.custom[f[1]];
      state.custom[f[1]] = v; changed();
    });
  });
  document.getElementById('rvSwitch').addEventListener('change', function (ev) { state.rv.on = ev.target.checked; changed(); });
  document.getElementById('fmSwitch').addEventListener('change', function (ev) {
    if (ev.target.checked) {
      if (state.forcedMods.length === 0 && state.w) {
        var opts = forcedModOptions(state.w);
        if (opts.length) state.forcedMods = [opts[0]];
      }
    } else {
      state.forcedMods = [];
    }
    changed();
  });
  Object.keys(RV_IDS).forEach(function (k) {
    document.getElementById(RV_IDS[k]).addEventListener('change', function (ev) { state.rv.stats[k] = ev.target.value.trim(); changed(); });
  });
  document.getElementById('rvEl').addEventListener('change', function (ev) { state.rv.el = ev.target.value; changed(); });
  document.getElementById('rvFac').addEventListener('change', function (ev) { state.rv.fac = ev.target.value; changed(); });
  document.getElementById('exhSwitch').addEventListener('change', function (ev) { state.exh = ev.target.checked; changed(); });
  document.getElementById('exhBudget').addEventListener('change', function (ev) { state.budget = ev.target.value; sync(); state.simPending = true; });
  document.getElementById('reloadSwitch').addEventListener('change', function (ev) { state.reload = ev.target.checked; changed(); });
  document.getElementById('condSwitch').addEventListener('change', function (ev) { state.cond = ev.target.checked; changed(); });
  document.getElementById('weakSel').addEventListener('change', function (ev) { state.weak = parseInt(ev.target.value, 10); changed(); });

  out.addEventListener('change', function (ev) {
    if (ev.target.id === 'arcSel') { state.arc = ev.target.value; sync(); state.simPending = true; return; }
     if (ev.target.id === 'autoArcChk') { state.autoArc = ev.target.checked; sync(); state.simPending = true; return; }
     if (ev.target.id === 'elemBonusSel') { state.elemBonus = ev.target.value; sync(); state.simPending = true; return; }
     if (ev.target.id === 'autoElemChk') { state.autoElem = ev.target.checked; sync(); state.simPending = true; return; }

    if (ev.target.id !== 'exilusSel') return;
    state.exilus = ev.target.value; sync();
    var fx = document.getElementById('exilusFx');
    var m = state.exilus ? exilusOptions(state.w, state.w.entries[state.idx]).filter(function (x) { return x.name === state.exilus; })[0] : null;
    if (fx) fx.innerHTML = exilusInfo(m);
  });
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
      saveDisabled(); state.simPending = true;
      return;
    }
    var chip = ev.target.closest('.chip');
    if (chip && chip.getAttribute('data-key')) { var cw = W.byKey.get(chip.getAttribute('data-key')); choose(cw, cw.mainIdx); }
  });
  W.combobox({ input: input, list: document.getElementById('weaponList'), onSelect: function (w) { choose(w, w.mainIdx); } });
  document.getElementById('clearBtn').addEventListener('click', function () { input.value = ''; state.w = null; token++; state.simPending = true; input.focus(); });
  document.getElementById('simBtn').addEventListener('click', function () {
    var btn = document.getElementById('simBtn');
    btn.classList.remove('pending');
    renderIfPending();
  });

  if (W.missingData()) { out.innerHTML = '<div class="empty"><h2>Weapon data not found</h2><p>Make sure the data/ folder sits next to this page.</p></div>'; return; }
  var w0 = W.findFromParams(params);
  if (w0) { var ai = parseInt(params.get('attack'), 10); choose(w0, isNaN(ai) ? w0.mainIdx : ai); } else { state.simPending = true; }
  paintControls();
  window.__WF_BUILD = { setSummary: setSummary, optimize: optimize, context: context, finish: finish, state: state, LIB: LIB, startExhaustive: startExhaustive };
})();
