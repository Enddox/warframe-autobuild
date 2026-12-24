import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { dynamicBuffReport } from '../lib/build/buffReport';

function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 100, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0, rate0: 1, mag0: null, reload0: null,
    melee: false, primary: true, isBow: false, battery: false, noMagBonus: false,
  }, o);
}
function enemy(o: Record<string, unknown> = {}) {
  return Object.assign({ overguard: 0, shield: 0, health: 100, armor: 0, mods: {}, bonusGroup: null, weakMult: 3 }, o);
}

describe('dynamic stack report and all-run buff tracking', () => {
  it('aggregates buff extrema over every run, not only the traced first run', () => {
    const b = base({ B0: 10, cc0: 0.45, cm0: 2, rate0: 8 });
    const cfg = S.configure(b, [], { arcane: { name: 'Secondary Enervate', kind: 'critStacks', bonus: 0.1, reset: 2 } });
    const e = enemy({ health: 1e9 });
    // Find a seed where some later run goes higher than trace run #1 (proves the aggregate is not run #1 only).
    let seed = 1;
    let best: ReturnType<typeof F.fightSim> | null = null;
    for (let s0 = 1; s0 <= 80; s0++) {
      const trial = F.fightSim(cfg, e, { T: 5 }, 6, s0);
      const higher = Object.keys(trial.buffStats).some((k) => trial.buffStats[k].max > (trial.trace.buffSeries[k] ? Math.max(...trial.trace.buffSeries[k]) : 0));
      if (higher) { seed = s0; best = trial; break; }
    }
    expect(best, 'a seed where a later run raises a buff max').toBeTruthy();
    const all = best!;
    expect(all.buffStats).toBeDefined();
    expect(Object.keys(all.buffStats)).toEqual(expect.arrayContaining(['enS', 'gdN', 'gcN', 'chipHeads', 'plated']));
    // The same six runs evaluated one by one reproduce the aggregate exactly.
    const aggMin: Record<string, number> = {}, aggMax: Record<string, number> = {};
    for (let r = 0; r < 6; r++) {
      const one = F.fightSim(cfg, e, { T: 5 }, 1, (seed + r * 7919) >>> 0);
      for (const k of Object.keys(one.buffStats)) {
        aggMin[k] = aggMin[k] === undefined ? one.buffStats[k].min : Math.min(aggMin[k], one.buffStats[k].min);
        aggMax[k] = aggMax[k] === undefined ? one.buffStats[k].max : Math.max(aggMax[k], one.buffStats[k].max);
      }
    }
    for (const k of Object.keys(all.buffStats)) {
      expect(all.buffStats[k].min, k).toBe(aggMin[k]);
      expect(all.buffStats[k].max, k).toBe(aggMax[k]);
      if (all.buffStats[k].max > all.buffStats[k].min) expect(all.changedStats[k]).toEqual(all.buffStats[k]);
      else expect(all.changedStats[k]).toBeUndefined();
    }
  });

  it('reports Galvanized Diffusion with the real multishot range and not the double-counted one', () => {
    const b = base({ ms0: 4, rate0: 5 });
    const cfg = S.configure(b, [{ name: 'Galvanized Diffusion', ms: 2.3 }], {});
    const e = enemy({ health: 100 });
    const sim = F.fightSim(cfg, e, { T: 6 }, 1, 1);
    expect(sim.buffStats.gdN).toEqual({ min: 0, max: 4 });
    const row = dynamicBuffReport(cfg, sim.buffStats).find((r) => r.key === 'gdN')!;
    expect(row.name).toBe('Galvanized Diffusion');
    expect(row.head).toBe('0 – 4 / 4 stacks');
    // Base multishot without kill stacks = 4 x (1 + (230% - 120%)) = 8.4x; full stacks add 4 x 120% = 4.8x -> 13.2x.
    expect(row.detail).toBe('Multishot 8.4x – 13.2x');
    expect(row.detail).not.toContain('18');
    expect(row.changed).toBe(true);
  });

  it('uses the equipped Galvanized name, shows observed stacks below cap, and adds the cap value', () => {
    const b = base({ B0: 100, rate0: 1 }); // 100 damage per shot, enemy has 150 HP: one kill every two shots (t = 1, 3)
    const e = enemy({ health: 150 });
    for (const [modName, gs, y, cap, capPct] of [
      ['Galvanized Shot', 1.2, 3.5, 3, '+120%'],
      ['Galvanized Aptitude', 0.8, 2.5, 2, '+80%'],
      ['Galvanized Savvy', 0.8, 2.5, 2, '+80%'],
    ] as const) {
      const cfg = S.configure(b, [{ name: modName, dmgPerStatus: gs }], {});
      const sim = F.fightSim(cfg, e, { T: y }, 1, 2);
      const expectedMax = y > 3 ? 2 : 1;
      expect(sim.buffStats.gsN, modName).toEqual({ min: 0, max: expectedMax });
      const row = dynamicBuffReport(cfg, sim.buffStats).find((r) => r.key === 'gsN')!;
      expect(row.name).toBe(modName);
      expect(row.cap).toBe(cap);
      expect(row.head).toBe(`0 – ${expectedMax} / ${cap} stacks`);
      expect(row.detail).toBe(`Direct damage per unique status type +0% – +${expectedMax * 40}% (cap ${cap}: Direct damage per unique status type ${capPct})`);
      expect(row.hint).toContain('per unique status type');
    }
  });

  it('names the equipped kill-stack arcane and reports Primary Crux status chance and ammo efficiency', () => {
    const b = base({ B0: 10, sc0: 0.2, rate0: 5 });
    const merc = S.configure(b, [], { arcane: { name: 'Primary Merciless', kind: 'killStacks', per: 0.3, max: 12, dur: 4 } });
    const simM = F.fightSim(merc, enemy({ health: 20 }), { T: 2 }, 1, 3);
    const rowM = dynamicBuffReport(merc, simM.buffStats).find((r) => r.key === 'arcN')!;
    expect(rowM.name).toBe('Primary Merciless');
    expect(rowM.detail).toMatch(/^Base damage \+0% – \+\d+%/);
    expect(rowM.head).toMatch(/\/ 12 stacks$/);

    const crux = S.configure(b, [], { weakRate: 1, arcane: { name: 'Primary Crux', kind: 'crux', perSc: 0.3, perAmmo: 0.06, dur: 10, cap: 10 } });
    const simC = F.fightSim(crux, enemy({ health: 1e9 }), { T: 0.9 }, 1, 4);
    expect(simC.buffStats.crux.max).toBeGreaterThan(0);
    const rowC = dynamicBuffReport(crux, simC.buffStats).find((r) => r.key === 'crux')!;
    expect(rowC.name).toBe('Primary Crux');
    expect(rowC.head).toMatch(/^0 – \d+ \/ 10 stacks$/);
    expect(rowC.detail).toContain('Status chance');
    expect(rowC.detail).toContain('Ammo efficiency');
    expect(rowC.hint).toContain('weak-point hit');
  });

  it('lists configured dynamic buffs that never triggered, with zero stacks and the cap value', () => {
    const b = base({ B0: 100, rate0: 2 });
    const cfg = S.configure(b, [{ name: 'Galvanized Diffusion', ms: 2.3 }], { arcane: { name: 'Secondary Deadhead', kind: 'killStacks', per: 1.2, max: 3, dur: 24, weakOnly: true } });
    const noKills = F.fightSim(cfg, enemy({ health: 1e9 }), { T: 2 }, 1, 5);
    expect(noKills.buffStats.gdN).toEqual({ min: 0, max: 0 });
    expect(noKills.changedStats.gdN).toBeUndefined();
    const rows = dynamicBuffReport(cfg, noKills.buffStats);
    const gd = rows.find((r) => r.key === 'gdN')!;
    expect(gd.active).toBe(false);
    expect(gd.detail).toBe('Multishot 2.1x (cap 4: Multishot 3.3x)');
    const arc = rows.find((r) => r.key === 'arcN')!;
    expect(arc.name).toBe('Secondary Deadhead');
    expect(arc.head).toBe('0 / 3 stacks');
    expect(arc.detail).toBe('Base damage +0% (cap 3: Base damage +360%)');
  });

  it('applies Shotgun Chipflip at its real base values in the shot-by-shot engine and reports both binary buffs', () => {
    const b = base({ B0: 10, ms0: 3, cc0: 0.2, cm0: 2, sc0: 0, rate0: 2 });
    const arcane = { name: 'Shotgun Chipflip', kind: 'chipflip', pellets: 3, critChance: 1.5, critDamage: 1.5, dur: 5 };
    const plain = S.configure(b, [], { weakRate: 0.5 });
    const chip = S.configure(b, [], { weakRate: 0.5, arcane });
    expect(chip.arcChip.upHead).toBeGreaterThan(0.5);
    expect(chip.dyn.ccStatic).toBeCloseTo(0.2, 12); // base crit is not reduced by the analytic uptime
    expect(chip.dyn.cmStatic).toBeCloseTo(2, 12);
    expect(chip.dyn.ccWpStatic).toBeCloseTo(0.2, 12);
    const e = enemy({ health: 1e9 });
    const simPlain = F.fightSim(plain, e, { T: 20 }, 2, 7);
    const simChip = F.fightSim(chip, e, { T: 20 }, 2, 7);
    const dmg = (sim: ReturnType<typeof F.fightSim>) => {
      const d = sim.trace.summary.damage;
      return (d.direct || 0) + (d.dot || 0);
    };
    expect(dmg(simChip)).toBeGreaterThan(dmg(simPlain) * 1.05);
    expect(simChip.buffStats.chipHeads.max).toBe(1);
    expect(simChip.buffStats.chipTails.max).toBe(1);
    const rows = dynamicBuffReport(chip, simChip.buffStats);
    const heads = rows.find((r) => r.key === 'chipHeads')!;
    const tails = rows.find((r) => r.key === 'chipTails')!;
    expect(heads.name).toBe('Shotgun Chipflip (Heads)');
    expect(heads.head).toBe('inactive – active');
    expect(heads.detail).toBe('Crit chance 20% – 50%');
    expect(tails.name).toBe('Shotgun Chipflip (Tails)');
    expect(tails.detail).toBe('Crit damage 2x – 5x');
  });

  it('reports Primary Plated Round as a damage bonus and Secondary Enervate as uncapped flat crit stacks', () => {
    const b = base({ B0: 10, cc0: 0.2, cm0: 2, ms0: 1, rate0: 5, mag0: 5, reload0: 1 });
    const cfg = S.configure(b, [], {
      arcane: { name: 'Primary Plated Round', kind: 'platedRound', dur: 10 },
    });
    const sim = F.fightSim(cfg, enemy({ health: 1e9 }), { T: 3 }, 1, 3);
    expect(sim.buffStats.plated.max).toBeCloseTo(cfg.dyn.arcPlated!.full, 9);
    const plated = dynamicBuffReport(cfg, sim.buffStats).find((r) => r.key === 'plated')!;
    expect(plated.name).toBe('Primary Plated Round');
    expect(plated.head).toBe('inactive – active');
    expect(plated.detail).toContain('Base damage +0% – +');
    expect(plated.hint).toContain('Full reload');

    const en = S.configure(base({ B0: 1, rate0: 2 }), [], { arcane: { name: 'Secondary Enervate', kind: 'critStacks', bonus: 0.1, reset: 6 } });
    const simE = F.fightSim(en, enemy({ health: 1e9 }), { T: 1.2 }, 1, 4);
    expect(simE.buffStats.enS?.max).toBeGreaterThan(0);
    const rowE = dynamicBuffReport(en, simE.buffStats).find((r) => r.key === 'enS')!;
    expect(rowE.name).toBe('Secondary Enervate');
    expect(rowE.cap).toBeNull();
    expect(rowE.head).toMatch(/^0 – \d+ stacks$/);
    expect(rowE.detail).toMatch(/^Crit chance 0% – \d+%$/);
    expect(rowE.hint).toContain('No fixed stack cap');
  });

  it('can skip per-shot buff bookkeeping for trace:false runs without changing the fight', () => {
    const b = base({ B0: 60, cc0: 0.25, cm0: 2, rate0: 4 });
    const cfg = S.configure(b, [{ name: 'Galvanized Diffusion', ms: 2.3 }], {});
    const e = enemy({ health: 150 });
    const fast = F.fightSim(cfg, e, { T: 8, trace: false }, 3, 9);
    const full = F.fightSim(cfg, e, { T: 8 }, 3, 9);
    expect(fast.buffStats).toEqual({});
    expect(fast.kills).toBe(full.kills);
    expect(full.buffStats.gdN.max).toBeGreaterThan(0);
  });
});
