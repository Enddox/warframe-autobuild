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
function simple(share: string, o: Record<string, unknown> = {}, opts: any = {}) {
  const baseObj = base(Object.assign({ B0: 1, share: { [share]: 1 }, sc0: 1, rate0: 1, mag0: null, reload0: null, melee: true, primary: false }, o));
  return S.configure(baseObj, [], opts);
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

  it('applies Slash ticks at +1..+6 s and Electricity ticks at 0..+5 s', () => {
    const slash = simple('Slash', { rate0: 0.1 }), elec = simple('Electricity', { rate0: 0.1 });
    // 1 direct damage + 0.35 per Slash tick. Health 2.0 dies on the third tick at t = 3 s.
    expect(F.engageDiscrete(slash, enemy({ health: 2 }), { T: 60 }).ttk).toBeCloseTo(3, 12);
    // Electricity's first tick lands at t = 0: 1 direct + 0.5 tick kills 1.4 immediately.
    expect(F.engageDiscrete(elec, enemy({ health: 1.4 }), { T: 60 }).ttk).toBe(0);
    expect(F.engageDiscrete(elec, enemy({ health: 1.75 }), { T: 60 }).ttk).toBeCloseTo(1, 12);
  });

  it('rounds DoT ticks down with status duration (wiki formula)', () => {
    const slash = simple('Slash', { rate0: 0.1 });
    slash.durMult = 1.3;
    expect(S.ticksOf(slash, 'Slash')).toBe(7);
    // 1 direct + 6.5 ticks of 0.35 = 3.275 before the 7th tick at t = 7 s (3.625 after it).
    expect(F.engageDiscrete(slash, enemy({ health: 3.4 }), { T: 60 }).ttk).toBeCloseTo(7, 12);
  });

  it('detonates Blast after its 1.5 s fuse', () => {
    const blast = simple('Blast', { rate0: 0.1 });
    // Direct hit 1 at t = 0; 0.3 Blast damage at t = 1.5 kills the remaining 0.2.
    expect(F.engageDiscrete(blast, enemy({ health: 1.2 }), { T: 60 }).ttk).toBeCloseTo(1.5, 12);
  });

  it('expires Viral stacks when their 6 s timer ends', () => {
    const slow = simple('Viral', { rate0: 0.25 }); // 4 s between shots
    expect(F.engageDiscrete(slow, enemy({ health: 2.5 }), { T: 60 }).ttk).toBeCloseTo(4, 12);
    const slower = simple('Viral', { rate0: 1 / 7 }); // shot 2 after Viral expired at 6 s
    expect(F.engageDiscrete(slower, enemy({ health: 2.5 }), { T: 60 }).ttk).toBeCloseTo(14, 12);
  });

  it('applies expected procs above 100% status chance on the same shot', () => {
    const slash = simple('Slash', { sc0: 2, rate0: 0.1 });
    // Two expected Slash procs per shot: 0.7 per tick; 1 direct + 4.2 over six ticks = 5.2 total.
    expect(F.engageDiscrete(slash, enemy({ health: 5.2 }), { T: 60 }).ttk).toBeCloseTo(6, 12);
  });

  it('loops kill-stack arcanes with the discrete shot engine', () => {
    const cfg = simple('Impact', { sc0: 0, B0: 100 }, { arcane: { kind: 'killStacks', per: 0.05, max: 3, dur: 4 } });
    expect(cfg.arc).toBeTruthy();
    const ev = F.engageDiscrete(cfg, enemy({ health: 150 }), { T: 60 });
    expect(ev.ttk).toBeGreaterThan(0);
    expect(ev.rate).toBeGreaterThan(0);
    expect(ev.arcStart).toBeGreaterThan(0);
    // 150 HP with 100 per shot: two shots -> exact second shot time 1 s (not smeared over 1.5 s).
    expect(ev.ttk).toBeCloseTo(1, 12);
  });
});
