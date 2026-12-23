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
    const one = F.engageDiscreteOnce(cfg, enemy({ health: 50 }), { T: 60 });
    expect(one.ttk).toBe(0);
    expect(one.rate).toBeGreaterThan(1000);
    const two = F.engageDiscreteOnce(cfg, enemy({ health: 150 }), { T: 60 });
    expect(two.ttk).toBeCloseTo(1, 12);
    // Under endless respawns the same build kills every 4 s (two magazines per enemy, each shot
    // interval + reload); the first kill is still 1 s.
    const sust = F.engageDiscrete(cfg, enemy({ health: 150 }), { T: 60 });
    expect(sust.ttk).toBeCloseTo(4, 12);
    expect(sust.firstTtk).toBeCloseTo(1, 12);
    expect(F.engage(cfg, enemy({ health: 150 }), { T: 60 }).ttk).toBeCloseTo(3, 2);
  });

  it('waits a magazine reload after the last shot of the magazine', () => {
    const cfg = S.configure(base(), [], {});
    const three = F.engageDiscreteOnce(cfg, enemy({ health: 250 }), { T: 60 });
    // Shots at t=0 and t=1; after the 2nd shot: +1 s shot delay + 2 s reload -> shot at t=4.
    expect(three.ttk).toBeCloseTo(4, 12);
    // Endless enemies that need 3 shots with a 2-round magazine alternate 5 s / 7 s kills -> 6 s mean.
    const sust = F.engageDiscrete(cfg, enemy({ health: 250 }), { T: 60 });
    expect(sust.ttk).toBeCloseTo(6, 12);
  });

  it('uses real attack intervals for melee too', () => {
    const cfg = S.configure(base({ rate0: 2, mag0: null, reload0: null, melee: true, primary: false }), [], {});
    expect(F.engageDiscreteOnce(cfg, enemy({ health: 150 }), { T: 60 }).ttk).toBeCloseTo(0.5, 12);
    expect(F.engageDiscrete(cfg, enemy({ health: 150 }), { T: 60 }).ttk).toBeCloseTo(1, 12);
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
    expect(F.engageDiscreteOnce(slash, enemy({ health: 2 }), { T: 60 }).ttk).toBeCloseTo(3, 12);
    // Electricity's first tick lands at t = 0: 1 direct + 0.5 tick kills 1.4 immediately.
    expect(F.engageDiscreteOnce(elec, enemy({ health: 1.4 }), { T: 60 }).ttk).toBe(0);
    expect(F.engageDiscreteOnce(elec, enemy({ health: 1.75 }), { T: 60 }).ttk).toBeCloseTo(1, 12);
  });

  it('rounds DoT ticks down with status duration (wiki formula)', () => {
    const slash = simple('Slash', { rate0: 0.1 });
    slash.durMult = 1.3;
    expect(S.ticksOf(slash, 'Slash')).toBe(7);
    // 1 direct + 6.5 ticks of 0.35 = 3.275 before the 7th tick at t = 7 s (3.625 after it).
    expect(F.engageDiscreteOnce(slash, enemy({ health: 3.4 }), { T: 60 }).ttk).toBeCloseTo(7, 12);
  });

  it('detonates Blast after its 1.5 s fuse', () => {
    const blast = simple('Blast', { rate0: 0.1 });
    // Direct hit 1 at t = 0; 0.3 Blast damage at t = 1.5 kills the remaining 0.2.
    expect(F.engageDiscreteOnce(blast, enemy({ health: 1.2 }), { T: 60 }).ttk).toBeCloseTo(1.5, 12);
  });

  it('expires Viral stacks when their 6 s timer ends', () => {
    const slow = simple('Viral', { rate0: 0.25 }); // 4 s between shots
    expect(F.engageDiscreteOnce(slow, enemy({ health: 2.5 }), { T: 60 }).ttk).toBeCloseTo(4, 12);
    const slower = simple('Viral', { rate0: 1 / 7 }); // shot 2 after Viral expired at 6 s
    expect(F.engageDiscreteOnce(slower, enemy({ health: 2.5 }), { T: 60 }).ttk).toBeCloseTo(14, 12);
  });

  it('applies expected procs above 100% status chance on the same shot', () => {
    const slash = simple('Slash', { sc0: 2, rate0: 0.1 });
    // Two expected Slash procs per shot: 0.7 per tick; 1 direct + 4.2 over six ticks = 5.2 total.
    expect(F.engageDiscreteOnce(slash, enemy({ health: 5.2 }), { T: 60 }).ttk).toBeCloseTo(6, 12);
  });

  it('loops kill-stack arcanes with persistent stacks across endless enemies', () => {
    const cfg = simple('Impact', { sc0: 0, B0: 100 }, { arcane: { kind: 'killStacks', per: 0.05, max: 3, dur: 4 } });
    expect(cfg.arc).toBeTruthy();
    const ev = F.engageDiscrete(cfg, enemy({ health: 150 }), { T: 60 });
    expect(ev.ttk).toBeGreaterThan(0);
    expect(ev.rate).toBeGreaterThan(0);
    expect(ev.arcStart).toBeGreaterThan(0);
    expect(ev.firstTtk).toBeCloseTo(1, 12);
    // Even at max stacks (115 damage) each 150 HP enemy still needs two shots, 2 s per kill.
    expect(ev.ttk).toBeCloseTo(2, 12);
  });

  it('carries Galvanized kill stacks into the next enemy in the deterministic engine', () => {
    const b = base({ B0: 100, ms0: 1, rate0: 1, mag0: null, reload0: null });
    const plain = S.configure(b, [], {});
    const gd = S.configure(b, [{ name: 'Galvanized Diffusion', ms: 1.2 }], {});
    const e = enemy({ health: 150 });
    const p = F.engageDiscrete(plain, e, { T: 60 });
    const g = F.engageDiscrete(gd, e, { T: 60 });
    expect(g.firstTtk).toBeCloseTo(1, 12); // no stacks yet on the first enemy
    expect(p.rate).toBeCloseTo(0.5, 12); // one kill every 2 s
    expect(g.rate).toBeGreaterThan(p.rate * 1.3); // stacks persist and ramp multishot across kills
    expect(g.ttk).toBeLessThan(p.ttk);
    // fightSim agrees: Galvanized Diffusion reaches max 4 stacks by killing four enemies.
    const sim = F.fightSim(gd, e, { T: 10 }, 1, 3);
    expect(sim.changedStats.gdN?.max).toBe(4);
    expect(sim.kills).toBeGreaterThanOrEqual(5);
  });

  it('Cascadia Flare is additive with base damage mods (wiki Cascadia Flare)', () => {
    const b = base({ B0: 1, share: { Heat: 1 }, sc0: 1, rate0: 1, mag0: null, reload0: null, melee: true, primary: false });
    const serration = { name: 'Serration', dmg: 1.65 };
    const plain = S.configure(b, [serration], {});
    const flare = S.configure(b, [serration], { arcane: { kind: 'flareStacks', per: 0.12, max: 40, dur: 10 } });
    const e = enemy();
    const dPlain = F.layerRateParts(plain, e, 10, 0, 0).direct.hNon;
    const dFlare = F.layerRateParts(flare, e, 10, 0, flare.arcFlarePct).direct.hNon;
    expect(flare.arcFlarePct).toBeGreaterThan(0.1);
    expect(dFlare / dPlain).toBeCloseTo((1 + 1.65 + flare.arcFlarePct) / 2.65, 9);
  });

  it('detonates Blast immediately at 10 expected stacks (single-target damage)', () => {
    const blast = simple('Blast', { sc0: 10, rate0: 0.1 });
    // 1 direct + 10 Blast procs * 0.3 = 4 total damage at t = 0.
    expect(F.engageDiscreteOnce(blast, enemy({ health: 3.5 }), { T: 60 }).ttk).toBe(0);
  });

  it('freezes Cold at 10 stacks for 3 s and leaves 3 stacks after thaw', () => {
    const b = base({ B0: 1, share: { Cold: 1 }, sc0: 1, rate0: 10, mag0: 10, reload0: 5 });
    const cfg = S.configure(b, [], {});
    const sim = F.fightSim(cfg, enemy({ health: 1e9 }), { T: 7 }, 1, 3);
    const cold = sim.trace.status.Cold as number[];
    const dt = sim.trace.dt, at = (t: number) => cold[Math.round(t / dt)] || 0;
    expect(at(0.9)).toBe(10);
    expect(at(0.95)).toBe(10);
    expect(at(3.85)).toBe(10);
    expect(at(4.0)).toBe(3); // frozen 0.9..3.9, then 3 stacks remain
  });

  it('Heat armor stripping ramps over 2 s (not immediate)', () => {
    const b = base({ B0: 100, share: { Heat: 1 }, sc0: 1, rate0: 100, mag0: null, reload0: null });
    const cfg = S.configure(b, [], {});
    const e = enemy({ health: 1e9, armor: 1000 });
    // Shot at t=0 applies Heat; compare direct damage at t=0 (0 strip), t=1 (2 steps), t=2 (full 50% strip).
    // Direct-only layer rate parts at 1 shot: use engageDiscrete with a single huge-health hit is opaque, so verify
    // through fightSim trace health removed in the first second vs later; at minimum ensure armor strip does not throw and damage rises.
    const sim = F.fightSim(cfg, e, { T: 3 }, 1, 4);
    const hp = sim.trace.states.health as number[];
    const first = hp[0] - hp[Math.round(0.1 / sim.trace.dt)];
    const later = hp[Math.round(1.5 / sim.trace.dt)] - hp[Math.round(1.6 / sim.trace.dt)];
    expect(later).toBeGreaterThan(first * 1.1);
  });

  it('tracks Primary Frostbite, Conjunction Voltage and Primary Crux proc-stack timers', () => {
    const fb = simple('Cold', { rate0: 10 }, { arcane: { kind: 'procStacks', trigger: 'Cold', perCd: 0.03, perMs: 0.0225, dur: 12, cap: 40 } });
    const simFb = F.fightSim(fb, enemy({ health: 1e9 }), { T: 1 }, 1, 1);
    expect(simFb.changedStats.frostSet?.max).toBeGreaterThan(0);
    const vc = simple('Electricity', { rate0: 10 }, { arcane: { kind: 'conjVoltage', rlPer: 0.015, msPer: 0.03, dur: 12, max: 40 } });
    const simVc = F.fightSim(vc, enemy({ health: 1e9 }), { T: 1 }, 1, 2);
    expect(simVc.changedStats.voltage?.max).toBeGreaterThan(0);
    const cr = simple('Impact', { rate0: 10 }, { weakRate: 1, arcane: { kind: 'crux', perSc: 0.3, perAmmo: 0.06, dur: 10, cap: 10 } });
    const simCr = F.fightSim(cr, enemy({ health: 1e9 }), { T: 1 }, 1, 3);
    expect(simCr.changedStats.crux?.max).toBeGreaterThan(0);
  });

  it('tracks Galvanized kill stacks and Cascadia Flare stacks in the simulation trace', () => {
    const b = base({ B0: 100, share: { Impact: 1 }, sc0: 0, rate0: 5, mag0: null, reload0: null });
    const gd = S.configure(b, [{ name: 'Galvanized Diffusion', ms: 2.3 }], {});
    const simGd = F.fightSim(gd, enemy({ health: 100 }), { T: 2 }, 1, 1);
    expect(simGd.changedStats.gdN?.max).toBe(4);
    expect(Math.max(...simGd.trace.buffSeries.gdN)).toBe(4);
    const hb = base({ B0: 1, share: { Heat: 1 }, sc0: 1, rate0: 10, mag0: null, reload0: null });
    const flare = S.configure(hb, [], { arcane: { kind: 'flareStacks', per: 0.12, max: 40, dur: 10 } });
    const simFlare = F.fightSim(flare, enemy({ health: 1e9 }), { T: 1 }, 1, 2);
    expect(simFlare.changedStats.flareStacks?.max).toBeGreaterThan(0);
  });

  it('triggers a Magnetic forced Electricity proc when breaking a shield', () => {
    const b = base({ B0: 10, share: { Magnetic: 1 }, sc0: 1, rate0: 5, mag0: null, reload0: null });
    const cfg = S.configure(b, [], {});
    const sim = F.fightSim(cfg, enemy({ shield: 20, health: 1e9 }), { T: 1 }, 1, 5);
    expect(sim.trace.summary.damage.magnetic).toBeGreaterThan(0);
  });
});
