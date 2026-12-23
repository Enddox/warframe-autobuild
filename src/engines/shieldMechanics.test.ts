import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import * as E from './enemy';
import * as SH from './shield';
import { parseBuildState, buildParams } from '../lib/build/state';
import { currentEnemy } from '../lib/build/model';

function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 100, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0, rate0: 1, mag0: null, reload0: null,
    melee: false, primary: true, isBow: false, battery: false, noMagBonus: false,
  }, o);
}
function enemy(o: Record<string, unknown> = {}) {
  return Object.assign({ overguard: 0, shield: 0, health: 100, armor: 0, mods: {}, bonusGroup: null, weakMult: 3, level: 1 }, o);
}

describe('optional enemy shield gate & recharge and armor caps', () => {
  it('wiki shield gate: 0.1 s, 5% direct damage leaks, weak points bypass it', () => {
    expect(SH.SHIELD_GATE_DURATION).toBe(0.1);
    expect(SH.shieldGateMultiplier(0)).toBeCloseTo(0.05, 12);
    expect(SH.shieldGateMultiplier(1)).toBe(1);
    const cfg = S.configure(base({ B0: 100 }), [], {});
    const e = enemy({ shield: 20, health: 10 });
    // Toggle off (default): the breaking hit carries 80 excess into health and kills at t=0.
    expect(F.engageDiscreteOnce(cfg, e, { T: 60 }).ttk).toBe(0);
    // Toggle on: only 5% of the 80 excess leaks (4 HP), so the enemy survives to the next shot at 1 s.
    expect(F.engageDiscreteOnce(cfg, e, { T: 60, shieldMech: true }).ttk).toBeCloseTo(1, 12);
    // A weak-point hit bypasses the gate completely and kills at t=0.
    const weak = S.configure(base({ B0: 100 }), [], { weakRate: 1 });
    expect(F.engageDiscreteOnce(weak, e, { T: 60, shieldMech: true }).ttk).toBe(0);
    // The optional toggle also affects the fast analytic model (finite and slower than without gate).
    const aOff = F.engage(cfg, e, { T: 60, maxT: 60 });
    const aOn = F.engage(cfg, e, { T: 60, maxT: 60, shieldMech: true });
    expect(aOn.ttk).toBeGreaterThan(aOff.ttk);
    expect(isFinite(aOn.ttk)).toBe(true);
  });

  it('Shield-break DoT/gate distinction: direct hits are gated, status ticks still damage health', () => {
    const b = base({ B0: 20, share: { Electricity: 1 }, sc0: 1, rate0: 0.1 });
    const cfg = S.configure(b, [], {});
    const e = enemy({ shield: 20, health: 100 });
    // Shot at t=0 breaks exactly 20 shield and applies Electricity whose first tick lands at t=0.
    const sim = F.fightSim(cfg, e, { T: 0.2, shieldMech: true }, 1, 1);
    expect(sim.trace.summary.damage.dot).toBeGreaterThan(0);
    expect(sim.trace.states.health[0]).toBeLessThan(100);
    // Without the toggle the same status tick also hits health; gate only ever scaled direct hits.
    const simOff = F.fightSim(cfg, e, { T: 0.2 }, 1, 1);
    expect(simOff.trace.states.health[0]).toBeCloseTo(sim.trace.states.health[0], 9);
  });

  it('recharges enemy shields after a level-scaled delay and Magnetic blocks regeneration', () => {
    expect(SH.shieldRechargeDelay(0)).toBe(0);
    expect(SH.shieldRechargeDelay(2)).toBeCloseTo(3, 12); // breaking counts as 200% damage -> 3 s max
    expect(SH.shieldRechargePctPerSec(80)).toBeGreaterThan(SH.shieldRechargePctPerSec(1));
    expect(SH.shieldRechargePctPerSec(120)).toBeGreaterThan(SH.shieldRechargePctPerSec(80) * 1.5);
    const cfg = S.configure(base({ B0: 10, rate0: 0.2 }), [], {});
    const e = enemy({ shield: 100, health: 1e9, level: 1 });
    // Shot at t=0 takes 10 shield. Next shot is at t=5, so after the delay the shield regenerates to full.
    const sim = F.fightSim(cfg, e, { T: 4, shieldMech: true }, 1, 1);
    const sh = sim.trace.states.shield;
    const at = (t: number) => sh[Math.min(sh.length - 1, Math.round(t / sim.trace.dt))];
    expect(at(0.5)).toBeCloseTo(90, 6); // still in recharge delay
    expect(at(3.9)).toBeCloseTo(100, 6); // regenerated back to full
    const off = F.fightSim(cfg, e, { T: 4 }, 1, 1);
    expect(off.trace.states.shield[Math.round(3.9 / off.trace.dt)]).toBeCloseTo(90, 6);
    // Magnetic status prevents shield regeneration for its duration.
    const mag = S.configure(base({ B0: 10, share: { Magnetic: 1 }, sc0: 1, rate0: 0.2 }), [], {});
    const simMag = F.fightSim(mag, e, { T: 4, shieldMech: true }, 1, 2);
    expect(simMag.trace.states.shield[simMag.trace.states.shield.length - 1]).toBeLessThan(95);
  });

  it('applies the optional per-unit armor cap before damage reduction', () => {
    const grineer = { scaling: 'grineer', mods: {}, bonus: 'Grineer' };
    const uncapped = E.build({ health: 100, armor: 100, baseLevel: 1 }, grineer, 100, false, false);
    const capped = E.build({ health: 100, armor: 100, baseLevel: 1, armorCap: 360 }, grineer, 100, false, false);
    expect(uncapped.armorUncapped).toBeGreaterThan(360);
    expect(uncapped.armor).toBeGreaterThan(360);
    expect(capped.armor).toBe(360);
    expect(capped.armorCapped).toBe(true);
    expect(capped.armorUncapped).toBe(uncapped.armorUncapped);
    // Custom enemy URL passes the cap through (Butcher-style 360 cap).
    const st = parseBuildState(new URLSearchParams('weapon=Skana&slot=Melee&cf=Grineer&ch=50&ca=5&cc=360&cb=1&sg=1'));
    expect(st.shieldMech).toBe(true);
    expect(st.custom.cap).toBe(360);
    expect(currentEnemy(st).armorCap).toBe(360);
    const p = buildParams(st);
    expect(p.get('sg')).toBe('1');
    expect(p.get('cc')).toBe('360');
  });
});
