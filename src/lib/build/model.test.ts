import { describe, expect, it } from 'vitest';
import * as S from '../../engines/sim';
import * as F from '../../engines/fight';
import { byKey } from '../catalog';
import { MODS_DATA } from '../../data';
import { applicable, applyIncarnon, cacheKey, context, currentArcane, currentEnemy, finish, forcedModOptions, fxText, optimize, setSummary, SLOT_COUNT } from './model';
import { parseBuildState } from './state';

function strun() {
  const w = byKey.get('Primary|Strun Wraith');
  if (!w) throw new Error('Strun Wraith missing');
  return w;
}

function mod(name: string) {
  const all = Object.values(MODS_DATA.families).flatMap((f) => f.mods);
  const m = all.find((x) => x.name === name);
  if (!m) throw new Error('Missing mod ' + name);
  return m;
}

describe('Incarnon Genesis — Strun Wraith', () => {
  it('applies EVO2 per pellet, spreads damage proportionally and raises base damage before mods', () => {
    const w = strun();
    const base = w.entries[0];
    const r = applyIncarnon(w, base, [0, -1, -1]);
    expect(r.e.BaseDamage).toBe('64');
    expect(r.e.Multishot).toBe('10');
    expect(r.e.TotalDamage).toBe('640');
    expect(r.e.Impact).toBe('41.6');
    expect(r.e.Puncture).toBe('9.600000000000001');
    expect(r.e.Slash).toBe('12.8');
    const sum = S.TYPES.reduce((a, k) => a + (parseFloat(String(r.e[k] ?? '0')) || 0), 0);
    expect(sum).toBeCloseTo(64, 9);
    expect(r.e.AvgShotDmg).toBe('778.24');
  });

  it('adds Blazing Barrel multishot on both forms and keeps the AoE unchanged', () => {
    const w = strun();
    const normal = applyIncarnon(w, w.entries[0], [1, -1, -1]);
    expect(normal.e.Multishot).toBe('10.25');
    expect(normal.e.TotalDamage).toBe('656');
    const inc = applyIncarnon(w, w.entries[1], [1, -1, -1]);
    expect(inc.e.BaseDamage).toBe('124');
    expect(inc.e.Multishot).toBe('1.25');
    expect(inc.e.TotalDamage).toBe('155');
    const aoe = applyIncarnon(w, w.entries[2], [1, -1, -1]);
    expect(aoe.e.BaseDamage).toBe('200');
    expect(aoe.e.Multishot).toBe('1');
  });

  it('applies EVO3 reload additively and EVO4 stats to the right form', () => {
    const w = strun();
    const r = applyIncarnon(w, w.entries[0], [-1, 0, 1]);
    expect(r.evoRl).toBe(0.6);
    expect(parseFloat(r.e.CritChance || '')).toBeCloseTo(0.30, 12);
    const incComm = applyIncarnon(w, w.entries[1], [-1, -1, 1]);
    expect(r.evoRl).toBe(0.6);
    expect(parseFloat(incComm.e.CritChance || '')).toBeCloseTo(0.68, 12);
    const eb = applyIncarnon(w, w.entries[0], [-1, -1, 0]);
    expect(parseFloat(eb.e.StatusChance || '')).toBeCloseTo(0.22, 12);
    const incEb = applyIncarnon(w, w.entries[1], [-1, -1, 0]);
    expect(parseFloat(incEb.e.StatusChance || '')).toBeCloseTo(1.44, 12);
    const edge = applyIncarnon(w, w.entries[0], [-1, -1, 2]);
    expect(parseFloat(edge.e.CritChance || '')).toBeCloseTo(0.22, 12);
    expect(parseFloat(edge.e.StatusChance || '')).toBeCloseTo(0.168, 12);
    const incEdge = applyIncarnon(w, w.entries[1], [-1, -1, 2]);
    expect(parseFloat(incEdge.e.CritChance || '')).toBeCloseTo(0.60, 12);
    expect(parseFloat(incEdge.e.StatusChance || '')).toBeCloseTo(0.92, 12);
    const aoeEdge = applyIncarnon(w, w.entries[2], [-1, -1, 2]);
    expect(parseFloat(aoeEdge.e.CritChance || '')).toBeCloseTo(0.60, 12);
    expect(parseFloat(aoeEdge.e.StatusChance || '')).toBeCloseTo(0.92, 12);
    expect(applyIncarnon(w, w.entries[1], [-1, 0, -1]).evoRl).toBe(0);
  });

  it('uses each Strun variant’s wiki values for EVO2 and EVO4', () => {
    const cases: Array<[string, Record<string, number>]> = [
      ['Strun', { dmg: 54, base: 25, ms: 12, crit: 0.075, status: 0.05, incBase: 100, incCrit: 0.44, incStatus: 0.4, ebBase: 0.11, ebInc: 1.32, comm: 0.16, edgeCrit: 0.04, edgeStatus: 0.04, edgeInc: 0.48 }],
      ['Mk1-Strun', { dmg: 68, base: 18, ms: 10, crit: 0.075, status: 0.06, incBase: 100, incCrit: 0.44, incStatus: 0.4, ebBase: 0.11, ebInc: 1.1, comm: 0.1, edgeCrit: 0.02, edgeStatus: 0.02, edgeInc: 0.2 }],
      ['Strun Wraith', { dmg: 24, base: 40, ms: 10, crit: 0.18, status: 0.12, incBase: 100, incCrit: 0.56, incStatus: 0.44, ebBase: 0.1, ebInc: 1, comm: 0.12, edgeCrit: 0.04, edgeStatus: 0.048, edgeInc: 0.48 }],
      ['Strun Prime', { dmg: 2, base: 54, ms: 12, crit: 0.24, status: 0.0667, incBase: 100, incCrit: 0.48, incStatus: 0.46, ebBase: 0.113, ebInc: 1.36, comm: 0.12, edgeCrit: 0.04, edgeStatus: 0.04, edgeInc: 0.48 }],
    ];
    for (const [name, x] of cases) {
      const w = byKey.get('Primary|' + name)!;
      expect(w, name).toBeTruthy();
      const tenno = applyIncarnon(w, w.entries[0], [0, -1, -1]);
      expect(parseFloat(tenno.e.BaseDamage || ''), name + ' EVO2 normal').toBeCloseTo(x.base + x.dmg, 9);
      expect(parseFloat(tenno.e.Multishot || ''), name + ' EVO2 ms').toBeCloseTo(x.ms, 9);
      expect(parseFloat(tenno.e.TotalDamage || ''), name + ' EVO2 total').toBeCloseTo((x.base + x.dmg) * x.ms, 6);
      const incTenno = applyIncarnon(w, w.entries[1], [0, -1, -1]);
      expect(parseFloat(incTenno.e.BaseDamage || ''), name + ' EVO2 Incarnon').toBeCloseTo(x.incBase + x.dmg, 9);
      const blazing = applyIncarnon(w, w.entries[0], [1, -1, -1]);
      expect(parseFloat(blazing.e.Multishot || ''), name + ' Blazing').toBeCloseTo(x.ms + 0.25, 9);
      expect(parseFloat(blazing.e.TotalDamage || ''), name + ' Blazing total').toBeCloseTo((x.base + x.dmg) * (x.ms + 0.25), 6);
      const incBlazing = applyIncarnon(w, w.entries[1], [1, -1, -1]);
      expect(parseFloat(incBlazing.e.Multishot || ''), name + ' Incarnon Blazing').toBeCloseTo(1.25, 9);
      expect(parseFloat(incBlazing.e.TotalDamage || ''), name + ' Incarnon Blazing total').toBeCloseTo((x.incBase + x.dmg) * 1.25, 6);

      const eb = applyIncarnon(w, w.entries[0], [-1, -1, 0]);
      expect(parseFloat(eb.e.StatusChance || ''), name + ' Elemental Balance').toBeCloseTo(x.status + x.ebBase, 9);
      const incEb = applyIncarnon(w, w.entries[1], [-1, -1, 0]);
      expect(parseFloat(incEb.e.StatusChance || ''), name + ' Incarnon Elemental Balance').toBeCloseTo(x.incStatus + x.ebInc, 9);

      const comm = applyIncarnon(w, w.entries[0], [-1, -1, 1]);
      expect(parseFloat(comm.e.CritChance || ''), name + ' Commodore normal').toBeCloseTo(x.crit + x.comm, 9);
      const incComm = applyIncarnon(w, w.entries[1], [-1, -1, 1]);
      expect(parseFloat(incComm.e.CritChance || ''), name + ' Commodore Incarnon').toBeCloseTo(x.incCrit + x.comm, 9);

      const edge = applyIncarnon(w, w.entries[0], [-1, -1, 2]);
      expect(parseFloat(edge.e.CritChance || ''), name + ' Brutal Edge crit').toBeCloseTo(x.crit + x.edgeCrit, 9);
      expect(parseFloat(edge.e.StatusChance || ''), name + ' Brutal Edge status').toBeCloseTo(x.status + x.edgeStatus, 9);
      const incEdge = applyIncarnon(w, w.entries[1], [-1, -1, 2]);
      expect(parseFloat(incEdge.e.CritChance || ''), name + ' Incarnon Brutal Edge crit').toBeCloseTo(x.incCrit + x.edgeCrit, 9);
      expect(parseFloat(incEdge.e.StatusChance || ''), name + ' Incarnon Brutal Edge status').toBeCloseTo(x.incStatus + x.edgeInc, 9);
    }
  });
});

describe('build state and optimizer', () => {
  it('computes the default enemy and set summary', () => {
    const state = parseBuildState(new URLSearchParams('weapon=Strun%20Wraith&slot=Primary&inc=1,0,0'));
    expect(state.w?.name).toBe('Strun Wraith');
    expect(state.inc).toEqual([1, 0, 0]);
    const enemy = currentEnemy(state);
    expect(enemy.level).toBe(60);
    expect(enemy.armor).toBe(2700);
    expect(enemy.dr).toBeCloseTo(0.9, 12);
    const summary = setSummary([mod('Vigilante Armaments'), mod('Vigilante Fervor'), mod('Hunter Munitions')]);
    const vig = summary.find((x) => x.name === 'Vigilante');
    expect(vig).toBeTruthy();
    expect(vig?.n).toBe(2);
    expect(vig?.of).toBe(6);
    expect(vig?.affects).toBe(true);
    expect(vig?.text).toContain('10% chance');
  });

  it('maps arcane ranks to model fields', () => {
    const w = strun();
    expect(currentArcane(w, 'Secondary Enervate')).toBeNull();
    const lex = byKey.get('Secondary|Lex Prime')!;
    const en = currentArcane(lex, 'Secondary Enervate');
    expect(en).toMatchObject({ kind: 'critStacks', bonus: 0.1, reset: 6 });
    const flare = currentArcane(lex, 'Cascadia Flare');
    expect(flare).toMatchObject({ kind: 'flareStacks', per: 0.12, max: 40, dur: 10 });
    const merc = currentArcane(lex, 'Secondary Merciless');
    expect(merc).toMatchObject({ kind: 'killStacks', per: 0.3, max: 12, rl: 0.3 });
  });

  it('optimizes Strun Wraith with Incarnon evolutions and matches the analytic model', () => {
    const state = parseBuildState(new URLSearchParams('weapon=Strun%20Wraith&slot=Primary&inc=1,0,0'));
    const w = state.w!;
    const ctx = context(w, state.idx, state);
    expect(ctx.opts.evoRl).toBe(0.6);
    const chosen = optimize(ctx, ctx.lib, {});
    expect(chosen.length).toBe(8);
    const R = finish(ctx, chosen);
    expect(R.stock.ev.rate).toBeGreaterThan(0);
    expect(R.built.ev.rate).toBeGreaterThan(R.stock.ev.rate);
    expect(R.chosen.length).toBe(8);
    expect(R.built.cfg.lam).toBeGreaterThan(0);
    expect(R.built.cfg.rate).toBeCloseTo(5.125, 12);
    expect(R.built.cfg.P).toBeCloseTo(33.825, 12);
    expect(R.built.cfg.sc).toBeCloseTo(0.66, 12);
  }, 120_000);

  it('uses a deterministic fixed-seed simulation for the final build', () => {
    const state = parseBuildState(new URLSearchParams('weapon=Strun%20Wraith&slot=Primary&inc=1,0,0'));
    const w = state.w!;
    const ctx = context(w, state.idx, state);
    const R = finish(ctx, optimize(ctx, ctx.lib, {}));
    const a = F.fightSim(R.built.cfg, R.enemy, { T: 10 }, 2, 7);
    const b = F.fightSim(R.built.cfg, R.enemy, { T: 10 }, 2, 7);
    expect(a.mean).toEqual(b.mean);
    expect(a.kills).toBe(b.kills);
  }, 120_000);
});

describe('Vesper 77 laser sight and Leaded Gas', () => {
  function vesper() {
    const w = byKey.get('Secondary|Vesper 77');
    if (!w) throw new Error('Vesper 77 missing');
    return w;
  }
  function vesperState(extra = '') {
    return parseBuildState(new URLSearchParams('weapon=Vesper%2077&slot=Secondary' + extra));
  }

  it('models the aiming +40% critical damage passive as additive with crit damage mods and conditional', () => {
    const w = vesper();
    const state = vesperState();
    const ctx = context(w, state.idx, state);
    expect(ctx.opts.passive).toMatchObject({ cd: 0.4 });
    expect(S.configure(ctx.base, [], {}).cm).toBeCloseTo(2.6, 12);
    expect(S.configure(ctx.base, [], ctx.opts).cm).toBeCloseTo(3.64, 12);
    const tc = mod('Target Cracker');
    expect(S.configure(ctx.base, [tc], ctx.opts).cm).toBeCloseTo(2.6 * (1 + 0.4 + 0.6), 12);
    const off = context(w, state.idx, { ...state, cond: false });
    expect(off.opts.passive).toBeNull();
    expect(S.configure(ctx.base, [tc], off.opts).cm).toBeCloseTo(2.6 * (1 + 0.6), 12);
  });

  it('only offers Leaded Gas for Vesper 77 with weak point hits above 0% and conditional mods on', () => {
    const w = vesper();
    const lex = byKey.get('Secondary|Lex Prime')!;
    const lg = mod('Leaded Gas');
    expect(forcedModOptions(w)).toContain('Leaded Gas');
    expect(forcedModOptions(lex)).not.toContain('Leaded Gas');
    expect(applicable(lg, w.entries[w.mainIdx])).toBe(true);
    expect(applicable(lg, lex.entries[lex.mainIdx])).toBe(false);
    const state = vesperState('&weak=50');
    expect(context(w, state.idx, state).lib.some((x) => x.name === 'Leaded Gas')).toBe(true);
    expect(context(w, state.idx, { ...state, weak: 0 }).lib.some((x) => x.name === 'Leaded Gas')).toBe(false);
    expect(context(w, state.idx, { ...state, cond: false }).lib.some((x) => x.name === 'Leaded Gas')).toBe(false);
    const lexState = parseBuildState(new URLSearchParams('weapon=Lex%20Prime&slot=Secondary&weak=50'));
    expect(context(lex, lexState.idx, lexState).lib.some((x) => x.name === 'Leaded Gas')).toBe(false);
  });

  it('applies Leaded Gas as +300% Gas damage, +300% status chance and +300% Gas status damage', () => {
    const w = vesper();
    const state = vesperState('&weak=50');
    const ctx = context(w, state.idx, state);
    const lg = mod('Leaded Gas');
    const cfg = S.configure(ctx.base, [lg], ctx.opts);
    expect(cfg.A.Gas).toBeCloseTo(3 * 180, 9);
    expect(cfg.A.Impact + cfg.A.Puncture).toBeCloseTo(180, 9);
    expect(cfg.sc).toBeCloseTo(0.26 * 4, 12);
    expect(cfg.bonus.Gas).toBeCloseTo(3, 12);
    expect(cfg.lamT.Gas).toBeGreaterThan(0);
    expect(S.evaluate(cfg, { armor: 0, T: 60, steps: 48, detail: true }).steady.perType.Gas.dps).toBeGreaterThan(0);
    const noLg = S.configure(ctx.base, [], ctx.opts);
    expect(noLg.A.Gas || 0).toBe(0);
    expect(noLg.lamT.Gas || 0).toBe(0);
  });

  it('picks Leaded Gas in the Vesper 77 build when weak point hits are on', () => {
    const w = vesper();
    const state = vesperState('&weak=50');
    const ctx = context(w, state.idx, state);
    const chosen = optimize(ctx, ctx.lib, {});
    expect(chosen.some((x) => x.name === 'Leaded Gas')).toBe(true);
    const R = finish(ctx, chosen);
    expect(R.built.cfg.A.Gas).toBeCloseTo(540, 9);
    expect(R.built.cfg.bonus.Gas).toBeCloseTo(3, 12);
  }, 120_000);
});

describe('Forced mods', () => {
  const vesper = () => byKey.get('Secondary|Vesper 77')!;
  const stateFor = (params: string) => parseBuildState(new URLSearchParams('weapon=Vesper%2077&slot=Secondary&weak=50' + params));
  const fullBuild = ['Pistol Acuity', 'Primed Target Cracker', 'Galvanized Diffusion', 'Galvanized Crosshairs', 'Pistol Pestilence', 'Crack Shot', 'Primed Heated Charge', 'Kinbound Gunslinger'];

  it('includes forced mods and exilus in the cache key', () => {
    const none = stateFor('');
    const forced = stateFor('&fm=Pistol%20Acuity');
    const exilus = stateFor('&exilus=Steady%20Hands');
    expect(cacheKey(forced)).not.toBe(cacheKey(none));
    expect(cacheKey(exilus)).not.toBe(cacheKey(none));
    expect(cacheKey(forced)).not.toBe(cacheKey(exilus));
  });

  it('never lets the autobuild pick a forced mod a second time', () => {
    const w = vesper();
    const state = stateFor('&fm=Pistol%20Acuity');
    const ctx = context(w, state.idx, state);
    expect(ctx.fixed.map((m) => m.name)).toEqual(['Pistol Acuity']);
    expect(ctx.lib.some((m) => m.name === 'Pistol Acuity')).toBe(false);
    const chosen = optimize(ctx, ctx.lib, {});
    expect(chosen).toHaveLength(SLOT_COUNT);
    expect(chosen.filter((m) => m.name === 'Pistol Acuity')).toHaveLength(1);
    const R = finish(ctx, chosen);
    expect(R.chosen.filter((m) => m.name === 'Pistol Acuity')).toHaveLength(1);
    expect(R.chosen).toHaveLength(SLOT_COUNT);
  }, 120_000);

  it('keeps all 8 forced mods and adds no free picks when every slot is forced', () => {
    const w = vesper();
    const state = stateFor('&fm=' + encodeURIComponent(fullBuild.join(',')));
    const ctx = context(w, state.idx, state);
    expect(ctx.fixed.map((m) => m.name)).toEqual(fullBuild);
    expect(ctx.lib.some((m) => fullBuild.includes(m.name))).toBe(false);
    const chosen = optimize(ctx, ctx.lib, {});
    expect(chosen.map((m) => m.name)).toEqual(fullBuild);
    const R = finish(ctx, chosen);
    const finalNames = R.chosen.map((m) => m.name);
    expect(finalNames).toHaveLength(SLOT_COUNT);
    expect(new Set(finalNames).size).toBe(SLOT_COUNT);
    for (const name of fullBuild) expect(finalNames).toContain(name);
  }, 120_000);

  it('fills only the last slot when seven mods are forced', () => {
    const w = vesper();
    const seven = fullBuild.slice(0, 7);
    const state = stateFor('&fm=' + encodeURIComponent(seven.join(',')));
    const ctx = context(w, state.idx, state);
    const chosen = optimize(ctx, ctx.lib, {});
    const names = chosen.map((m) => m.name);
    expect(chosen).toHaveLength(SLOT_COUNT);
    expect(new Set(names).size).toBe(SLOT_COUNT);
    for (const name of seven) expect(names).toContain(name);
    const R = finish(ctx, chosen);
    expect(R.chosen).toHaveLength(SLOT_COUNT);
    expect(new Set(R.chosen.map((m) => m.name)).size).toBe(SLOT_COUNT);
    for (const name of seven) expect(R.chosen.some((m) => m.name === name)).toBe(true);
  }, 120_000);

  it('deduplicates forced mods from old URLs and keeps slot positions', () => {
    const dup = parseBuildState(new URLSearchParams('weapon=Vesper%2077&slot=Secondary&fm=Pistol%20Acuity,Pistol%20Acuity'));
    expect(dup.forcedMods).toEqual(['Pistol Acuity']);
    const gap = parseBuildState(new URLSearchParams('weapon=Vesper%2077&slot=Secondary&fm=,,Leaded%20Gas'));
    expect(gap.forcedMods[2]).toBe('Leaded Gas');
    expect(gap.forcedMods.filter(Boolean)).toEqual(['Leaded Gas']);
  });

  it('shows the enhanced Kinbound values only while both set mods are in the build', () => {
    const hs = mod('Kinbound Hornet Strike'), gs = mod('Kinbound Gunslinger');
    expect(fxText(hs)).toBe('+220% base damage · ×1.33 damage to Sentient');
    expect(fxText(gs)).toBe('+132% fire rate · ×1.33 damage to Sentient');
    expect(fxText(hs, false, true)).toBe('+275% base damage · ×1.70 damage to Sentient');
    expect(fxText(gs, false, true)).toBe('+165% fire rate · ×1.70 damage to Sentient');
  });

  it('caps forced mods to 7 when a Riven already takes one slot', () => {
    const w = vesper();
    const state = stateFor('&rv=1&rvdmg=100&fm=' + encodeURIComponent(fullBuild.join(',')));
    expect(state.forcedMods).toHaveLength(SLOT_COUNT - 1);
    const ctx = context(w, state.idx, state);
    expect(ctx.fixed).toHaveLength(SLOT_COUNT);
    expect(ctx.fixed[0].name).toBe('Your Riven');
    expect(ctx.fixed.slice(1).map((m) => m.name)).toEqual(fullBuild.slice(0, 7));
    expect(ctx.lib.some((m) => fullBuild.slice(0, 7).includes(m.name))).toBe(false);
    expect(ctx.lib.some((m) => m.name === fullBuild[7])).toBe(true);
  });
});
