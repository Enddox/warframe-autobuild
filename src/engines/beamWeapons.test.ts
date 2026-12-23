import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { beamProfile } from './beam';

function enemy(o: Record<string, unknown> = {}) {
  return Object.assign({ overguard: 0, shield: 0, health: 1e9, armor: 0, mods: {}, bonusGroup: null, weakMult: 3, level: 1 }, o);
}
function beamBase(o: Record<string, unknown> = {}, beam: any = {}) {
  const out: any = Object.assign({
    B0: 100, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0, rate0: 10, mag0: null, reload0: null,
    melee: false, primary: false, isBow: false, battery: false, noMagBonus: false, ammoBase: 1,
    beam: { rampStart: 1, rampTime: 0.6, decayDelay: 0.8, decayTime: 2, ammoPerTick: 1, microwave: false },
  }, o);
  if (out.beam && beam) out.beam = Object.assign({}, out.beam, beam);
  return out;
}

describe('continuous / beam weapon mechanics (wiki)', () => {
  it('identifies Held hitscan weapons and applies per-weapon ramp, ammo and Microwave profiles', () => {
    const k = beamProfile({ Name: 'Kuva Nukor', AttackName: 'Normal Attack', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '1' });
    expect(k).toMatchObject({ rampStart: 0.30, rampTime: 0.6, decayDelay: 0.8, decayTime: 2, ammoPerTick: 0.5, microwave: true });
    expect(beamProfile({ Name: 'Nukor', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '0.5' })?.microwave).toBe(true);
    expect(beamProfile({ Name: 'Basmu', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: 'nil' })).toMatchObject({ rampStart: 0.2, rampTime: 0.5, ammoPerTick: 1, microwave: false });
    expect(beamProfile({ Name: 'Convectrix', AttackName: 'Normal Attack', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '0.5' })?.rampStart).toBe(0.60);
    expect(beamProfile({ Name: 'Convectrix', AttackName: 'Alt-Fire', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '0.5' })?.rampStart).toBe(0.80);
    expect(beamProfile({ Name: 'Phage', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '0.5' })?.rampStart).toBe(0.70);
    expect(beamProfile({ Name: 'Phantasma', AttackName: 'Beam', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '0.5' })?.rampStart).toBe(0.15);
    expect(beamProfile({ Name: 'Ignis', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '0.5' })?.rampStart).toBe(0.35);
    expect(beamProfile({ Name: 'Flux Rifle', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '0.5' })?.rampStart).toBe(0.25);
    // Non-beam weapons do not get a continuous profile.
    expect(beamProfile({ Name: 'Braton', Trigger: 'Auto', ShotType: 'Hit-Scan', AmmoCost: '1' })).toBeNull();
    expect(beamProfile({ Name: 'Lex Prime', Trigger: 'Semi-Auto', ShotType: 'Hit-Scan', AmmoCost: '1' })).toBeNull();
  });

  it('applies 0.5 ammo per tick to Kuva Nukor (154 ticks per 77-round magazine) and Basmu 1/tick', () => {
    const entry = { Name: 'Kuva Nukor', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '1', Radiation: '21' };
    const m = { baseShot: 21, ms: 1, cc: 0.07, cm: 5, sc: 0.5, rate: 10, mag: 77, reload: 2 };
    const base = S.prepare(entry, m, 'Secondary');
    expect(base.beam).toMatchObject({ ammoPerTick: 0.5, microwave: true, rampStart: 0.3 });
    expect(base.ammoBase).toBe(0.5);
    const cfg = S.configure(base, [], {});
    expect(cfg.ammoBase).toBe(0.5);
    expect(cfg.dyn.magCapacity).toBe(77);
    expect(cfg.mag).toBe(154); // 77 / 0.5 ticks before the reload
    expect(cfg.microwave).toBe(true);
  });

  it('ramps target damage from the wiki start percentage to 100% and decays after 0.8 s off target', () => {
    // First shot at t=0 deals 20% of 100 = 20: an enemy with 21 HP survives to tick t=0.1 (33.33).
    const cfg = S.configure(beamBase({ B0: 100, rate0: 10 }, { rampStart: 0.2, rampTime: 0.6 }), [], {});
    expect(F.engageDiscreteOnce(cfg, enemy({ health: 21 }), { T: 10 }).ttk).toBeCloseTo(0.1, 12);
    expect(F.engageDiscreteOnce(S.configure(beamBase({ B0: 100, rate0: 10 }, { rampStart: 1, rampTime: 0.6 }), [], {}), enemy({ health: 21 }), { T: 10 }).ttk).toBe(0);
    // 10-shot magazine at 10/s reaches full ramps; after a 3 s reload (gap 3.1 s) decay returns to 20%.
    const cfg2 = S.configure(beamBase({ B0: 100, rate0: 10, mag0: 10, reload0: 3 }, { rampStart: 0.2, rampTime: 0.6 }), [], {});
    const sim = F.fightSim(cfg2, enemy({ health: 1e9 }), { T: 4.1 }, 1, 1);
    // Magazine damage = 100*(0.2+0.3333+0.4667+0.6+0.7333+0.8667+1+1+1+1) = 720; next shot after decay = 20.
    expect(sim.trace.summary.damage.direct).toBeCloseTo(740, 6);
  });

  it('merges multishot beams into one tick: damage/status summed, single crit roll, forced proc once, DoT double dip', () => {
    const e = enemy({ health: 1e9 });
    // P=2 from +100% multishot. 100 base damage: one merged tick = 200 direct, and Slash procs use 200 base.
    const mod = [{ name: 'Test MS', ms: 1 }];
    const beam = S.configure(beamBase({ B0: 100, share: { Slash: 1 }, sc0: 1 }, { rampStart: 1 }), mod, {});
    const standard = S.configure(beamBase({ B0: 100, share: { Slash: 1 }, sc0: 1, beam: null as any }, { rampStart: 1 }), mod, {});
    expect(standard.beam).toBeNull();
    expect(beam.P).toBe(2);
    expect(beam.dotMult).toBe(2);
    expect(standard.dotMult).toBe(1);
    const beamDot = F.layerRateParts(beam, e, 6, 0, 0).dot.hNon;
    const standardDot = F.layerRateParts(standard, e, 6, 0, 0).dot.hNon;
    expect(beamDot / standardDot).toBeCloseTo(2, 9); // double multishot on damaging status procs

    // Single crit roll for both merged beams: with 50% crit and x2, damage per tick is 200 or 400, never 300.
    for (let seed = 1; seed <= 16; seed++) {
      const cfg = S.configure(beamBase({ B0: 100, rate0: 1, cc0: 0.5, cm0: 2 }, { rampStart: 1 }), mod, {});
      const sim = F.fightSim(cfg, enemy({ health: 1e9 }), { T: 0.1 }, 1, seed);
      const perTick = sim.trace.summary.damage.direct;
      expect(perTick === 200 || perTick === 400, 'seed ' + seed + ' = ' + perTick).toBe(true);
    }

    // Hunter Munitions forced proc happens once per merged interval (not twice for 2 beams).
    const hunter = [{ name: 'Test MS', ms: 1 }, { name: 'Hunter Munitions', forceProc: { type: 'Slash', chance: 1, on: 'crit' } }];
    const cfgForced = S.configure(beamBase({ B0: 100, rate0: 1, cc0: 1, cm0: 1, share: { Impact: 1 } }, { rampStart: 1 }), hunter, {});
    const simForced = F.fightSim(cfgForced, enemy({ health: 1e9 }), { T: 0.1 }, 4, 3);
    expect(simForced.procs.Slash).toBeCloseTo(1, 9); // one forced Slash per tick (T<1 is normalized to 1), not two
  });

  it('models Kuva Nukor Microwave as an infinite unique status for Condition Overload / Galvanized', () => {
    const co = [{ name: 'Condition Overload', dmgPerStatus: 0.8 }];
    const withMw = S.configure(beamBase({ B0: 100, rate0: 10 }, { rampStart: 1, microwave: true }), co, {});
    const without = S.configure(beamBase({ B0: 100, rate0: 10 }, { rampStart: 1, microwave: false }), co, {});
    const simMw = F.fightSim(withMw, enemy({ health: 1e9 }), { T: 1 }, 1, 1);
    const simNo = F.fightSim(without, enemy({ health: 1e9 }), { T: 1 }, 1, 1);
    expect(simMw.trace.summary.damage.direct).toBeCloseTo(100 + 9 * 180, 6); // tick 1 has Microwave (U=1): +80%
    expect(simNo.trace.summary.damage.direct).toBeCloseTo(1000, 6);
    expect(simMw.changedStats).toEqual({});
    expect((simMw.trace.status as any).Microwave).toBeTruthy();
    expect(simMw.trace.status.Microwave.some((v: number) => v > 0)).toBe(true);
  });

  it('uses the 0.5 ammo tick for Kuva Nukor reload cadence', () => {
    const entry = { Name: 'Kuva Nukor', Trigger: 'Held', ShotType: 'Hit-Scan', AmmoCost: '1', Radiation: '21' };
    const m = { baseShot: 21, ms: 1, cc: 0.07, cm: 5, sc: 0.5, rate: 10, mag: 77, reload: 2 };
    const cfg = S.configure(S.prepare(entry, m, 'Secondary'), [], {});
    const sim = F.fightSim(cfg, enemy({ health: 1e18 }), { T: 16 }, 1, 1);
    // 154 ticks at 10/s: first reload starts after the 154th shot around 15.4 s (one reload event by 16 s).
    expect(sim.reloadEvents.length).toBe(1);
    expect(sim.reloadEvents[0].start).toBeGreaterThan(15);
  });
});
