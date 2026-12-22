import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import * as E from './enemy';

function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 100, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0, rate0: 1, mag0: 2, reload0: 2,
    melee: false, primary: true, isBow: false, battery: false, noMagBonus: false,
  }, o);
}
function enemy(o: Record<string, unknown> = {}) {
  return Object.assign({ overguard: 0, shield: 0, health: 100, armor: 0, mods: {}, bonusGroup: null, weakMult: 3 }, o);
}

describe('discrete-shot TTK model', () => {
  it('kills on the first shot at t=0 instead of smearing damage over the fire interval', () => {
    const cfg = S.configure(base(), [], {});
    const one = F.engageDiscrete(cfg, enemy({ health: 50 }), { T: 60 });
    expect(one.ttk).toBe(0);
    expect(one.rate).toBeGreaterThan(1000);
    const two = F.engageDiscrete(cfg, enemy({ health: 150 }), { T: 60 });
    expect(two.ttk).toBeCloseTo(1, 12);
    expect(F.engage(cfg, enemy({ health: 150 }), { T: 60 }).ttk).toBeCloseTo(3, 2);
  });

  it('waits a magazine reload after the last shot of the magazine', () => {
    const cfg = S.configure(base(), [], {});
    const three = F.engageDiscrete(cfg, enemy({ health: 250 }), { T: 60 });
    // Shots at t=0 and t=1; after the 2nd shot: +1 s shot delay + 2 s reload -> shot at t=4.
    expect(three.ttk).toBeCloseTo(4, 12);
  });

  it('uses real attack intervals for melee too', () => {
    const cfg = S.configure(base({ rate0: 2, mag0: null, reload0: null, melee: true, primary: false }), [], {});
    expect(F.engageDiscrete(cfg, enemy({ health: 150 }), { T: 60 }).ttk).toBeCloseTo(0.5, 12);
  });

  it('keeps the wiki square-root armor reduction formula', () => {
    expect(S.curves.armorFactor(1000)).toBeCloseTo(1 - 0.9 * Math.sqrt(1000 / 2700), 12);
    expect(S.curves.armorFactor(2700)).toBeCloseTo(0.1, 12);
    const grineer = { scaling: 'grineer', bonus: 'Grineer', mods: {} };
    const e = E.build({ health: 100, shield: 0, armor: 1000, baseLevel: 1 }, grineer, 1, false, false);
    expect(e.armor).toBeCloseTo(1000, 9);
    expect(e.dr).toBeCloseTo(0.9 * Math.sqrt(1000 / 2700), 12);
  });
});
