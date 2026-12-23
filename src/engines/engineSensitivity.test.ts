import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { context } from '../lib/build/model';
import { parseBuildState } from '../lib/build/state';

/* Sensitivity guard: for several representative real builds, compare the deterministic
 * sustained-kill ranking (expected-value event engine, endless respawns with persistent stacks)
 * against the mean inter-kill interval of the stochastic fightSim. Both engines share state
 * rules, but expected fractional procs/crits are smoother than random rolls (random overkill
 * and proc clumping make fightSim slightly slower), so the guard allows a generous band while
 * still catching any rule change that makes the two engines drift apart or invert a ranking. */
type Case = { name: string; query: string; mods: string[]; shield?: boolean };
const CASES: Case[] = [
  {
    name: 'Strun Wraith (shotgun, Galvanized Hell/Savvy, Heat+Toxin)',
    query: 'weapon=Strun%20Wraith&slot=Primary',
    mods: ['Caustic Ruinate', 'Chilling Reload', 'Galvanized Hell', 'Galvanized Savvy', 'Primed Ammo Stock', 'Repeater Clip', 'Scattering Inferno', 'Toxic Barrage'],
  },
  {
    name: 'Lex Prime + Secondary Enervate (pistol, Galvanized Shot/Diffusion)',
    query: 'weapon=Lex%20Prime&slot=Secondary&arc=Secondary%20Enervate',
    mods: ['Galvanized Diffusion', 'Galvanized Shot', 'Kinbound Gunslinger', 'Lethal Torrent', 'Primed Expel Grineer', 'Primed Heated Charge', 'Primed Quickdraw', 'Primed Target Cracker'],
  },
  {
    name: 'Soma Prime (rifle, Galvanized Aptitude/Chamber/Scope, crit)',
    query: 'weapon=Soma%20Prime&slot=Primary',
    mods: ['Galvanized Aptitude', 'Galvanized Chamber', 'Galvanized Scope', 'Malignant Force', 'Primed Cryo Rounds', 'Thermite Rounds', 'Vile Acceleration', 'Vital Sense'],
  },
  {
    name: 'Skana (melee, combo/Galvanized/status)',
    query: 'weapon=Skana&slot=Melee',
    mods: ['Berserker Fury', 'Blood Rush', 'Galvanized Elementalist', 'Galvanized Steel', 'Primed Pressure Point', 'Primed Smite Grineer', 'Strain Infection', 'Weeping Wounds'],
  },
  {
    name: 'Strun Wraith vs shielded Corpus (optional shield gate/recharge on)',
    query: 'weapon=Strun%20Wraith&slot=Primary&cf=Corpus&ch=300&cs=500&ca=0&cb=8&level=60&sg=1',
    mods: ['Galvanized Hell', 'Galvanized Savvy', 'Magnetic Strafe', 'Primed Ammo Stock', 'Primed Chilling Grasp', 'Primed Tactical Pump', 'Repeater Clip', 'Toxic Barrage'],
    shield: true,
  },
];

const T = 60, RUNS = 24, SEED = 7;

function configFor(query: string, modNames: string[]) {
  const st = parseBuildState(new URLSearchParams(query));
  const ctx = context(st.w!, st.idx, st);
  const mods = modNames.map((n) => {
    const m = ctx.lib.find((x) => x.name === n);
    if (!m) throw new Error('sensitivity fixture missing mod ' + n);
    return m;
  });
  const cfg = S.configure(ctx.base, mods, ctx.opts);
  return { cfg, enemy: ctx.enemy, env: { T, shieldMech: !!st.shieldMech } };
}

describe('engine sensitivity: deterministic ranking vs stochastic fightSim', () => {
  for (const c of CASES) {
    it(c.name, () => {
      const { cfg, enemy, env } = configFor(c.query, c.mods);
      const det = F.engageDiscrete(cfg, enemy, env);
      const sim = F.fightSim(cfg, enemy, env, RUNS, SEED);
      expect(det.kills).toBeGreaterThan(0);
      expect(sim.kills).toBeGreaterThan(0);
      expect(sim.ttk).not.toBeNull();
      const simRate = sim.ttk && sim.ttk > 0 ? 1 / sim.ttk : 0;
      const ratio = det.rate / simRate;
      if (c.shield) {
        // Shielded burst/proc clumping is the widest realistic stress case; still both engines
        // must agree on the magnitude and direction (never more than 2x apart).
        expect(ratio).toBeGreaterThan(0.45);
        expect(ratio).toBeLessThan(2.0);
      } else {
        expect(ratio).toBeGreaterThan(0.62);
        expect(ratio).toBeLessThan(1.5);
      }
    });
  }

  it('both engines rank two Soma Prime variants the same way', () => {
    const baseCase = CASES.find((c) => c.name.startsWith('Soma Prime'))!;
    const altMods = baseCase.mods.map((n) => (n === 'Vile Acceleration' ? 'Serration' : n));
    const a = configFor(baseCase.query, baseCase.mods);
    const b = configFor(baseCase.query, altMods);
    const da = F.engageDiscrete(a.cfg, a.enemy, a.env).rate;
    const db = F.engageDiscrete(b.cfg, b.enemy, b.env).rate;
    const sa = F.fightSim(a.cfg, a.enemy, a.env, RUNS, SEED).kills;
    const sb = F.fightSim(b.cfg, b.enemy, b.env, RUNS, SEED).kills;
    expect(Math.sign(da - db)).toBe(Math.sign(sa - sb));
    expect(da).not.toBeCloseTo(db, 6);
  });

  it('shield toggle moves both engines in the same direction', () => {
    const c = CASES.find((x) => x.shield)!;
    const on = configFor(c.query, c.mods);
    // Reconfigure without the shield toggle using the same URL query minus sg=1.
    const off = configFor(c.query.replace('&sg=1', ''), c.mods);
    const detOn = F.engageDiscrete(on.cfg, on.enemy, on.env).rate;
    const detOff = F.engageDiscrete(off.cfg, off.enemy, off.env).rate;
    const simOn = F.fightSim(on.cfg, on.enemy, on.env, RUNS, SEED).kills;
    const simOff = F.fightSim(off.cfg, off.enemy, off.env, RUNS, SEED).kills;
    expect(detOn).toBeLessThan(detOff);
    expect(simOn).toBeLessThan(simOff);
  });
});
