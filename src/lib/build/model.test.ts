import { describe, expect, it } from 'vitest';
import * as S from '../../engines/sim';
import * as F from '../../engines/fight';
import { byKey } from '../catalog';
import { MODS_DATA } from '../../data';
import { applyIncarnon, context, currentArcane, currentEnemy, finish, optimize, setSummary } from './model';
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
    const eb = applyIncarnon(w, w.entries[0], [-1, -1, 0]);
    expect(parseFloat(eb.e.StatusChance || '')).toBeCloseTo(0.22, 12);
    const incEb = applyIncarnon(w, w.entries[1], [-1, -1, 0]);
    expect(parseFloat(incEb.e.StatusChance || '')).toBeCloseTo(1.44, 12);
    const edge = applyIncarnon(w, w.entries[0], [-1, -1, 2]);
    expect(parseFloat(edge.e.CritChance || '')).toBeCloseTo(0.22, 12);
    expect(parseFloat(edge.e.StatusChance || '')).toBeCloseTo(0.168, 12);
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
    expect(R.built.cfg.rate).toBeCloseTo(4.75, 12);
    expect(R.built.cfg.P).toBeCloseTo(28.7, 12);
    expect(R.built.cfg.sc).toBeCloseTo(0.616, 12);
  });

  it('uses a deterministic fixed-seed simulation for the final build', () => {
    const state = parseBuildState(new URLSearchParams('weapon=Strun%20Wraith&slot=Primary&inc=1,0,0'));
    const w = state.w!;
    const ctx = context(w, state.idx, state);
    const R = finish(ctx, optimize(ctx, ctx.lib, {}));
    const a = F.fightSim(R.built.cfg, R.enemy, { T: 10 }, 2, 7);
    const b = F.fightSim(R.built.cfg, R.enemy, { T: 10 }, 2, 7);
    expect(a.mean).toEqual(b.mean);
    expect(a.kills).toBe(b.kills);
  });
});
