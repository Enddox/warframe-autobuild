import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/engine-parity.json';
import * as S from './sim';
import * as F from './fight';
import * as E from './enemy';
import * as catalog from '../lib/catalog';
import { ENEMIES_DATA, MODS_DATA } from '../data';
import type { Mod } from '../types/warframe';

interface EngineCase {
  name: string;
  mods: string[];
  arcane: any;
  opts: any;
  expected: Record<string, number>;
}
interface ParityFixture {
  counts: { primary: number; secondary: number; melee: number; all: number };
  weapons: Array<{ name: string; key: string; m: any }>;
  enemyCases: Array<{ subject: string; def: any; level: number; eximus: boolean; steelPath: boolean; expected: any }>;
  enemy: any;
  engineCases: EngineCase[];
  fightSim: { name: string; mods: string[]; opts: any; T: number; runs: number; seed: number; expected: { mean: number[]; kills: number; procs: Record<string, number> } };
}
const data = fixture as unknown as ParityFixture;

function mod(name: string): Mod {
  const all = Object.values(MODS_DATA.families).flatMap((f) => f.mods);
  const m = all.find((x) => x.name === name);
  if (!m) throw new Error(`Missing mod ${name}`);
  return m;
}

function weapon(name: string) {
  const w = catalog.all.find((x) => x.name === name);
  if (!w) throw new Error(`Missing weapon ${name}`);
  return w;
}

describe('catalogue parity with the vanilla app (fixture)', () => {
  it('has the same weapon counts', () => {
    expect(catalog.bySlot.Primary.length).toBe(data.counts.primary);
    expect(catalog.bySlot.Secondary.length).toBe(data.counts.secondary);
    expect(catalog.bySlot.Melee.length).toBe(data.counts.melee);
    expect(catalog.all.length).toBe(data.counts.all);
  });

  it('matches calc() for representative weapons', () => {
    data.weapons.forEach((entry) => {
      const w = weapon(entry.name);
      expect(w.key).toBe(entry.key);
      expect(w.m).toEqual(entry.m);
    });
  });
});

describe('enemy scaling parity (fixture)', () => {
  it('matches build() for faction/level/eximus/Steel Path combinations', () => {
    data.enemyCases.forEach((c) => {
      const a = E.build(c.def, ENEMIES_DATA.factions[c.subject], c.level, c.eximus, c.steelPath);
      expect(a, `${c.subject}/${c.level}/${c.eximus}/${c.steelPath}`).toEqual(c.expected);
    });
  });
});

describe('combat engine parity (fixture)', () => {
  data.engineCases.forEach((c, i) => {
    it(`matches configure/evaluate/engage for case ${i + 1} (${c.name})`, () => {
      const w = weapon(c.name);
      const base = S.prepare(w.entries[0] as unknown as Record<string, unknown>, w.m, w.slot);
      const mods = c.mods.map(mod);
      const opts = { reload: true, weakRate: 0, arcane: c.arcane || null, ...(c.opts || {}) };
      const cfg = S.configure(base, mods, opts);
      expect(cfg.lam).toBeCloseTo(c.expected.lam, 12);
      expect(cfg.rate).toBeCloseTo(c.expected.rate, 12);
      expect(cfg.baseCritEff).toBeCloseTo(c.expected.baseCritEff, 12);
      const ev = F.engage(cfg, data.enemy, { T: 60 });
      expect(ev.ttk).toBeCloseTo(c.expected.ttk, 9);
      expect(ev.rate).toBeCloseTo(c.expected.engageRate, 12);
      const an = S.evaluate(cfg, { armor: data.enemy.armor, T: 60, steps: 48, detail: true });
      expect(an.dps).toBeCloseTo(c.expected.dps, 9);
      expect(an.direct).toBeCloseTo(c.expected.direct, 9);
      expect(an.dot).toBeCloseTo(c.expected.dot, 9);
    });
  });

  it('matches the fixed-seed fightSim snapshot', () => {
    const w = weapon(data.fightSim.name);
    const base = S.prepare(w.entries[0] as unknown as Record<string, unknown>, w.m, w.slot);
    const cfg = S.configure(base, data.fightSim.mods.map(mod), data.fightSim.opts);
    const sim = F.fightSim(cfg, data.enemy, { T: data.fightSim.T }, data.fightSim.runs, data.fightSim.seed);
    expect(sim.mean).toEqual(data.fightSim.expected.mean);
    expect(sim.kills).toBe(data.fightSim.expected.kills);
    expect(sim.procs).toEqual(data.fightSim.expected.procs);
  });
});

describe('status above 100%', () => {
  it('keeps the expected proc rate above 100%', () => {
    const w = weapon('Strun Wraith');
    const entry = w.entries[1];
    const m = catalog.calc(entry, w.slot);
    const base = S.prepare(entry as unknown as Record<string, unknown>, m, w.slot);
    const mods = ['Galvanized Shot', 'Sure Shot', 'Shotgun Savvy', 'Frigid Blast', 'Scattering Inferno', 'Toxic Barrage', 'Shell Shock'].map(mod);
    const cfg = S.configure(base, mods, { reload: true });
    expect(cfg.p).toBeGreaterThan(1);
    expect(cfg.p).toBeCloseTo(2.64, 10);
    expect(cfg.lam).toBeCloseTo(cfg.h * cfg.p, 12);
  });
});
