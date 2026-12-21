import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as EN from './enemy';
import { ENEMIES_DATA, MODS_DATA } from '../data';
import { byKey, calc } from '../lib/catalog';
import { arcaneInfo, arcaneOptions, conflicts, currentArcane } from '../lib/build/model';
import type { Mod } from '../types/warframe';

function syntheticBase(o: Record<string, unknown> = {}) {
  return Object.assign({ B0: 10, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0.2, rate0: 1, mag0: null, reload0: null, melee: false, primary: true, isBow: false }, o);
}
function allMods(): Mod[] { return Object.values(MODS_DATA.families).flatMap((f) => f.mods); }
function mod(name: string): Mod { const m = allMods().find((x) => x.name === name); if (!m) throw new Error('missing mod ' + name); return m; }
const tauMod = { name: 'Sensate Rounds', elem: 0.9, element: 'Tau', type: 'elem' };

describe('Update 45: Tau damage and combinations', () => {
  it('Haalvu deals pure Tau damage in both attacks', () => {
    const w = byKey.get('Primary|Haalvu')!;
    const normal = w.entries.find((e) => e.AttackName === 'Normal Attack')!;
    const alt = w.entries.find((e) => e.AttackName === 'Alt-Fire')!;
    const b1 = S.prepare(normal as unknown as Record<string, unknown>, calc(normal, w.slot), w.slot);
    const b2 = S.prepare(alt as unknown as Record<string, unknown>, calc(alt, w.slot), w.slot);
    expect(b1.share.Tau).toBeCloseTo(1, 12);
    expect(b2.share.Tau).toBeCloseTo(1, 12);
    const c1 = S.configure(b1, [], {}), c2 = S.configure(b2, [], {});
    expect(c1.A.Tau).toBe(33);
    expect(c1.A.Impact || 0).toBe(0);
    expect(c2.A.Tau).toBeGreaterThan(0);
    expect(c2.A.Impact || 0).toBe(0);
  });

  it('adds Tau standalone without an IPS mod, and combines with the modded base physical type', () => {
    const base = syntheticBase({ B0: 10, share: { Impact: 1 } });
    const impactMod = { name: 'Impact Mod', impact: 1 };
    expect(S.configure(base, [tauMod], {}).A.Tau).toBeCloseTo(9, 12);
    expect(S.configure(base, [tauMod], {}).A.Impact).toBeCloseTo(10, 12);
    const c = S.configure(base, [impactMod, tauMod], {});
    expect(c.A.Impact).toBe(0);
    expect(c.A.Tau).toBe(0);
    expect(c.A.Bind).toBeCloseTo(29, 12);
    expect(c.w.Bind).toBeCloseTo(1, 12);
    expect(c.elemResult.some((r: any) => r.type === 'Bind' && r.parts.join('+') === 'Impact+Tau')).toBe(true);
  });

  it('does not combine Tau with a physical type missing from the weapon base', () => {
    const base = syntheticBase({ B0: 10, share: { Slash: 1 } });
    const c = S.configure(base, [{ name: 'Impact Mod', impact: 1 }, tauMod], {});
    expect(c.A.Bind).toBe(0);
    expect(c.A.Tau).toBeCloseTo(9, 12);
    expect(c.A.Slash).toBeCloseTo(10, 12);
  });

  it('uses mod order to pick Puncture (Marrow) or Impact (Bind) when both are modded', () => {
    const base = syntheticBase({ B0: 10, share: { Impact: 0.5, Puncture: 0.5 } });
    const punct = { name: 'Puncture Mod', puncture: 1 };
    const imp = { name: 'Impact Mod', impact: 1 };
    const c1 = S.configure(base, [punct, tauMod, imp], {});
    expect(c1.A.Marrow).toBeCloseTo(19, 12);
    expect(c1.A.Impact).toBeCloseTo(10, 12);
    expect(c1.A.Bind).toBe(0);
    const c2 = S.configure(base, [imp, tauMod, punct], {});
    expect(c2.A.Bind).toBeCloseTo(19, 12);
    expect(c2.A.Puncture).toBeCloseTo(10, 12);
    const orders = S.orderings([punct, tauMod, imp], base);
    const pairs = new Set(orders.map((o) => S.pickTauPhys(o, base)));
    expect(pairs.has('Puncture')).toBe(true);
    expect(pairs.has('Impact')).toBe(true);
  });

  it('models Tau Status as Status Chance Vulnerability (+10% per stack, max 10, x2)', () => {
    const base = syntheticBase({ B0: 10, share: { Tau: 1 }, sc0: 1, rate0: 1 });
    const c = S.configure(base, [], {});
    expect(c.tauActive).toBe(true);
    expect(S.tauMultAt(c, 0)).toBe(1);
    expect(S.tauMultAt(c, 1e6)).toBeCloseTo(2, 6);
    expect(S.ratesAt(c, 1e6).Tau).toBeCloseTo(2, 6);
    expect(S.ratesAt(c, 0).Tau).toBeCloseTo(1, 6);
    const noTau = S.configure(syntheticBase({ B0: 10, share: { Impact: 1 }, sc0: 1, rate0: 1 }), [], {});
    expect(noTau.tauActive).toBe(false);
    expect(S.ratesAt(noTau, 1e6).Impact).toBeCloseTo(1, 12);
  });

  it('supports +1 max Puncture stack (Bore)', () => {
    const base = syntheticBase({ B0: 10, share: { Puncture: 1 }, cc0: 0.1, cm0: 2, sc0: 0.5 });
    const c = S.configure(base, [mod('Bore')], {});
    expect(c.pMax).toBe(6);
    expect(S.curves.punctureCC(6, c.pMax)).toBeCloseTo(0.30, 12);
    expect(S.curves.punctureCC(6, 5)).toBeCloseTo(0.25, 12);
  });
});

describe('Update 45: IPS rework and Kinbound set', () => {
  it('updates the existing IPS mods and adds all new mods', () => {
    const expected: Record<string, Partial<Mod>> = {
      Bore: { puncture: 1.8, punctureStacks: 1 },
      'Concussion Rounds': { impact: 1.5 },
      Pummel: { impact: 1.8, dmg: 0.6 },
      'Saxum Spittle': { impact: 1.2, sc: 0.6 },
      'No Return': { puncture: 1.5 },
      'Jugulus Spines': { puncture: 1.2, sc: 0.6 },
      'Carnis Stinger': { slash: 1.2, sc: 0.6 },
      Maim: { slash: 1.8, dur: 0.45 },
      'Razor Shot': { slash: 1.5 },
    };
    Object.keys(expected).forEach((n) => expect(mod(n), n).toMatchObject(expected[n]));
    const names = new Set(allMods().map((m) => m.name));
    ['Sensate Rounds', 'Sensate Shell', 'Sensate Shot', 'Sensate Strike', 'Focus Fire', 'Overkill', 'Crack Shot',
      'Exploitation', 'Death Sender', 'Final Mercy', 'Point Attraction', 'Caustic Induction', 'Caustic Ruinate',
      'Caustic Fortuity', 'Caustic Span', 'Kinbound Hornet Strike', 'Kinbound Gunslinger'].forEach((n) => expect(names.has(n), n).toBe(true));
    expect(MODS_DATA.families.rifle.mods.find((m) => m.name === 'Sensate Rounds')).toMatchObject({ elem: 0.9, element: 'Tau' });
    expect(mod('Point Attraction').modeled).toBe(false);
    expect(mod('Exploitation').modeled).toBe(false);
  });

  it('applies the Kinbound 2-piece set bonus, Sentient multiplier and incompatibilities', () => {
    const lex = byKey.get('Secondary|Lex Prime')!;
    const base = S.prepare(lex.main as unknown as Record<string, unknown>, lex.m, lex.slot);
    const hs = mod('Kinbound Hornet Strike'), gs = mod('Kinbound Gunslinger');
    const one = S.configure(base, [hs], { faction: 'Sentient' });
    expect(one.dmgB).toBeCloseTo(2.2, 12);
    expect(one.fm).toBeCloseTo(1.33, 12);
    const two = S.configure(base, [hs, gs], { faction: 'Sentient' });
    expect(two.dmgB).toBeCloseTo(2.75, 12);
    expect(two.rate).toBeCloseTo(base.rate0 * 2.65, 12);
    // Both Kinbound mods carry the enhanced x1.70 Sentient bonus; faction bonuses add up (1 + 0.70 + 0.70).
    expect(two.fm).toBeCloseTo(2.4, 12);
    expect(S.configure(base, [hs, gs], { faction: 'Grineer' }).fm).toBe(1);
    expect(conflicts(hs, [mod('Hornet Strike')])).toBe(true);
    expect(conflicts(gs, [mod('Gunslinger')])).toBe(true);
  });
});

describe('Update 45: arcanes and factions', () => {
  it('maps the new weapon arcanes and their slots', () => {
    const strun = byKey.get('Primary|Strun Wraith')!;
    const soma = byKey.get('Primary|Soma Prime')!;
    const skana = byKey.get('Melee|Skana')!;
    expect(arcaneOptions(strun).some((a) => a.name === 'Shotgun Chipflip')).toBe(true);
    expect(arcaneOptions(soma).some((a) => a.name === 'Shotgun Chipflip')).toBe(false);
    expect(arcaneOptions(soma).some((a) => a.name === 'Primary Darkshot')).toBe(true);
    expect(arcaneOptions(skana).some((a) => a.name === 'Melee Scourge')).toBe(true);
    expect(currentArcane(strun, 'Shotgun Chipflip')).toMatchObject({ kind: 'chipflip', pellets: 3, critChance: 1.5, critDamage: 1.5 });
    expect(currentArcane(soma, 'Primary Darkshot')).toMatchObject({ kind: 'unmodeled', modeled: false });
    expect(arcaneInfo(soma, 'Primary Darkshot')).toContain('Not modeled');
  });

  it('models Shotgun Chipflip average crit bonuses from pellet count and weak point rate', () => {
    const arc = { kind: 'chipflip', pellets: 3, critChance: 1.5, critDamage: 1.5, dur: 5 };
    const base = syntheticBase({ B0: 10, share: { Impact: 1 }, ms0: 10, cc0: 0.2, cm0: 2, sc0: 0.2, rate0: 1 });
    const wp = S.configure(base, [], { arcane: arc, weakRate: 1 });
    expect(wp.cc).toBeCloseTo(0.5, 8);
    expect(wp.cm).toBeCloseTo(2, 8);
    const body = S.configure(base, [], { arcane: arc, weakRate: 0 });
    expect(body.cc).toBeCloseTo(0.2, 8);
    expect(body.cm).toBeCloseTo(5, 8);
    const few = S.configure(Object.assign({}, base, { ms0: 2 }), [], { arcane: arc, weakRate: 0 });
    expect(few.cc).toBeCloseTo(0.2, 8);
    expect(few.cm).toBeCloseTo(2, 8);
  });

  it('models Melee Scourge as expected random status procs excluding Tau/Bind/Marrow/Rend', () => {
    const base = syntheticBase({ B0: 10, share: { Slash: 1 }, sc0: 0, rate0: 1, melee: true, primary: false, cc0: 0.1, cm0: 2 });
    const c = S.configure(base, [], { arcane: { kind: 'randomStatus', chance: 0.15, statuses: 7 } });
    const per = 0.15 * 7 / 13;
    expect(c.lamT.Heat).toBeCloseTo(per, 12);
    expect(c.lamT.Slash).toBeCloseTo(per, 12);
    expect(c.lamT.Tau || 0).toBe(0);
    expect(c.lamT.Bind || 0).toBe(0);
    expect(c.lam).toBeCloseTo(0.15 * 7, 12);
  });

  it('adds Fornax Drowners and Sump Dazannah factions with the right modifiers and Sentient bonus group', () => {
    const fd = ENEMIES_DATA.factions['Fornax Drowners'], sd = ENEMIES_DATA.factions['Sump Dazannah'];
    expect(fd.mods).toEqual({ Cold: 0.5, Electricity: 0.5, Toxin: -0.5 });
    expect(fd.bonus).toBe('Sentient');
    expect(ENEMIES_DATA.factions.Sentient.bonus).toBe('Sentient');
    expect(sd.mods).toEqual({ Impact: 0.5, Tau: 0.5, Radiation: -0.5 });
    const def = { health: 100, shield: 0, armor: 0, baseLevel: 1 };
    const f = EN.build(def, fd, 10, false, false), s = EN.build(def, sd, 10, false, false);
    expect(f.mods.Cold).toBe(1.5); expect(f.mods.Toxin).toBe(0.5); expect(f.bonusGroup).toBe('Sentient');
    expect(s.mods.Tau).toBe(1.5); expect(s.mods.Radiation).toBe(0.5); expect(s.bonusGroup).toBeNull();
  });
});
