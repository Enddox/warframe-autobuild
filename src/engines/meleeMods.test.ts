import { describe, expect, it } from 'vitest';
import * as S from './sim';
import { MODS_DATA } from '../data';
import { byKey } from '../lib/catalog';
import { applicable, conflicts, context, exilusOptions, forcedModChoices, forcedModOptions, fxText } from '../lib/build/model';
import { parseBuildState } from '../lib/build/state';
import type { Mod } from '../types/warframe';

const allMods = Object.values(MODS_DATA.families).flatMap((f) => f.mods);
const meleeMods = MODS_DATA.families.melee.mods;
const mod = (name: string): Mod => {
  const m = allMods.find((x) => x.name === name);
  if (!m) throw new Error('missing mod ' + name);
  return m;
};
function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 100, share: { Slash: 1 }, ms0: 1, cc0: 0.2, cm0: 2, sc0: 0.2, rate0: 1, mag0: null, reload0: null,
    melee: true, primary: false, isBow: false, battery: false, noMagBonus: false,
  }, o);
}

const DISABLED_MELEE = [
  'Combo Fury', 'Body Count', 'Combo Killer', "Condition's Perfection", 'Corrupt Charge', 'Covert Lethality',
  "Discipline's Merit", 'Dispatch Overdrive', "Dreamer's Wrath", 'Enduring Strike', 'Energy Channel', 'Finishing Touch',
  'Focused Defense', 'Galvanized Reflex', 'Gladiator Rush', 'Guardian Derision', 'Healing Return', 'Killing Blow',
  'Life Strike', 'Maiming Strike', 'Mark of the Beast', "Master's Edge", "Mentor's Legacy", 'Motus Impact',
  "Opportunity's Reach", 'Parry', 'Power Throw', 'Primed Reach', 'Quick Return', 'Reach', 'Rebound', 'Reflex Coil',
  'Relentless Combination', 'Seismic Wave', 'Shattering Impact', 'Spring-Loaded Blade', 'Tek Gravity',
  'True Punishment', "Truth's Flame", 'Volatile Quick Return', 'Volatile Rebound', 'Whirlwind',
];
const CONDITIONAL_MELEE = [
  'Berserker Fury', 'Blood Rush', 'Condition Overload', 'Enduring Affliction', 'Galvanized Elementalist',
  'Galvanized Steel', 'Proton Snap', 'Strain Infection', 'Weeping Wounds',
];

describe('melee mod library verified against the wiki', () => {
  it('stores all non-PvP melee mods with max-rank data and a wiki link', () => {
    expect(meleeMods).toHaveLength(106);
    expect(meleeMods.filter((m) => m.modeled !== false)).toHaveLength(64);
    expect(meleeMods.filter((m) => m.modeled === false).map((m) => m.name).sort()).toEqual([...DISABLED_MELEE].sort());
    expect(meleeMods.filter((m) => m.conditional).map((m) => m.name).sort()).toEqual([...CONDITIONAL_MELEE].sort());
    for (const m of meleeMods) {
      expect(m.verified, m.name).toBe(true);
      expect(m.wiki, m.name).toBe('https://wiki.warframe.com/w/' + m.name.replace(/ /g, '_'));
    }
    const pvp = ['Counterweight', 'Explosive Demise', 'Heartseeker', 'Impenetrable Offense', 'Martial Fury', 'Mortal Conduct', 'Relentless Assault', 'Serrated Edges', 'Sharpened Blade', 'Stand Ground', 'Sword Alone'];
    for (const name of pvp) expect(allMods.some((m) => m.name === name), name).toBe(false);
    expect(mod('Sensate Strike').verified).toBe(true);
    expect(mod('Caustic Span').verified).toBe(true);
  });

  it('has the current Update 45 physical values and the main melee stat rolls', () => {
    expect(mod('Auger Strike')).toMatchObject({ puncture: 1.8, punctureStacks: 1 });
    expect(mod('Buzz Kill')).toMatchObject({ slash: 1.8, dur: 0.45 });
    expect(mod('Collision Force')).toMatchObject({ impact: 1.8, dmg: 0.6 });
    expect(mod('Heavy Trauma')).toMatchObject({ impact: 1.5 });
    expect(mod('Primed Heavy Trauma')).toMatchObject({ impact: 2.75 });
    expect(mod('Jagged Edge')).toMatchObject({ slash: 1.5 });
    expect(mod('Sundering Strike')).toMatchObject({ puncture: 1.5 });
    expect(mod('Rending Strike')).toMatchObject({ slash: 0.9, puncture: 1.1 });
    expect(mod('Carnis Mandible')).toMatchObject({ slash: 1.2, sc: 0.6, set: 'Carnis' });
    expect(mod('Jugulus Barbs')).toMatchObject({ puncture: 1.2, sc: 0.6, set: 'Jugulus' });
    expect(mod('Saxum Thorax')).toMatchObject({ impact: 1.2, sc: 0.6, set: 'Saxum' });
    expect(mod("Amar's Contempt")).toMatchObject({ dmg: 0.9, slash: 0.6, onlyClasses: ['Dual Daggers'], set: 'Amar' });
    expect(mod("Boreal's Contempt")).toMatchObject({ dmg: 0.9, sdmg: 0.6, onlyClasses: ['Polearm'], set: 'Boreal' });
    expect(mod("Nira's Contempt")).toMatchObject({ dmg: 0.9, sc: 0.6, onlyClasses: ['Whip'], set: 'Nira' });
    expect(mod('Pressure Point')).toMatchObject({ dmg: 1.2, verified: true });
    expect(mod('Primed Pressure Point')).toMatchObject({ dmg: 1.65 });
    expect(mod('True Steel')).toMatchObject({ cc: 1.2, verified: true });
    expect(mod('Organ Shatter')).toMatchObject({ cd: 0.9, verified: true });
    expect(mod('Fury')).toMatchObject({ fr: 0.3, verified: true });
    expect(mod('Primed Fury')).toMatchObject({ fr: 0.55 });
    expect(mod('Quickening')).toMatchObject({ fr: 0.4 });
    expect(mod('Gladiator Vice')).toMatchObject({ fr: 0.3, set: 'Gladiator' });
    expect(mod('Gladiator Might')).toMatchObject({ cd: 0.6, set: 'Gladiator' });
    expect(mod('Spoiled Strike')).toMatchObject({ dmg: 1.0, fr: -0.2 });
    expect(mod('Amalgam Organ Shatter')).toMatchObject({ cd: 0.85 });
    expect(mod('Melee Prowess')).toMatchObject({ sc: 0.9 });
    expect(mod('Drifting Contact')).toMatchObject({ sc: 0.4 });
    expect(mod('Lasting Sting')).toMatchObject({ dur: 1.1 });
    expect(mod('Melee Elementalist')).toMatchObject({ sdmg: 0.9 });
    expect(mod('Magnetic Rush')).toMatchObject({ elem: 0.6, element: 'Magnetic', fr: 0.2 });
    expect(mod('Focus Radon')).toMatchObject({ elem: 0.6, element: 'Radiation' });
    expect(mod('Focus Energy')).toMatchObject({ elem: 0.6, element: 'Electricity' });
    expect(mod('Vicious Frost')).toMatchObject({ elem: 0.6, element: 'Cold', sc: 0.6 });
    expect(mod('Volcanic Edge')).toMatchObject({ elem: 0.6, element: 'Heat', sc: 0.6 });
    expect(mod('Voltaic Strike')).toMatchObject({ elem: 0.6, element: 'Electricity', sc: 0.6 });
    expect(mod('Primed Fever Strike')).toMatchObject({ elem: 1.65, element: 'Toxin' });
    for (const [suffix, faction] of [['Corpus', 'Corpus'], ['Grineer', 'Grineer'], ['Infested', 'Infested'], ['Orokin', 'Orokin'], ['The Murmur', 'Murmur']]) {
      expect(mod('Smite ' + suffix)).toMatchObject({ faction, fdmg: 0.3 });
      expect(mod('Primed Smite ' + suffix)).toMatchObject({ faction, fdmg: 0.55 });
    }
    expect(mod('Sacrificial Pressure')).toMatchObject({ dmg: 1.1, faction: 'Sentient', fdmg: 0.33, set: 'Sacrificial' });
    expect(mod('Sacrificial Steel')).toMatchObject({ cc: 2.2, faction: 'Sentient', fdmg: 0.33, set: 'Sacrificial' });
    expect(mod('Blood Rush')).toMatchObject({ cc: 4.4, conditional: true });
    expect(mod('Weeping Wounds')).toMatchObject({ sc: 4.4, conditional: true });
    expect(mod('Condition Overload')).toMatchObject({ dmgPerStatus: 0.8, conditional: true });
    expect(mod('Galvanized Steel')).toMatchObject({ cc: 1.1, cd: 1.2, conditional: true });
    expect(mod('Galvanized Elementalist')).toMatchObject({ sdmg: 0.8, sc: 1.2, conditional: true });
    expect(mod('Berserker Fury')).toMatchObject({ fr: 0.7, conditional: true });
    expect(mod('Proton Snap')).toMatchObject({ elem: 1, element: 'Toxin', sc: 0.5, conditional: true, set: 'Proton' });
    expect(mod('Strain Infection')).toMatchObject({ cd: 1.6, conditional: true, set: 'Strain' });
  });

  it('keeps melee restrictions, Exilus choices and mod conflicts', () => {
    const skana = byKey.get('Melee|Skana')!, okina = byKey.get('Melee|Okina')!, orthos = byKey.get('Melee|Orthos')!;
    const atterax = byKey.get('Melee|Atterax')!, dagger = byKey.get('Melee|Ceramic Dagger')!, glaive = byKey.get('Melee|Glaive')!;
    expect(applicable(mod("Amar's Contempt"), okina.main)).toBe(true);
    expect(applicable(mod("Amar's Contempt"), skana.main)).toBe(false);
    expect(applicable(mod("Boreal's Contempt"), orthos.main)).toBe(true);
    expect(applicable(mod("Boreal's Contempt"), skana.main)).toBe(false);
    expect(applicable(mod("Nira's Contempt"), atterax.main)).toBe(true);
    expect(applicable(mod("Nira's Contempt"), skana.main)).toBe(false);
    expect(applicable(mod('Covert Lethality'), dagger.main)).toBe(true);
    expect(applicable(mod('Covert Lethality'), skana.main)).toBe(false);
    expect(applicable(mod('Power Throw'), glaive.main)).toBe(true);
    expect(applicable(mod('Power Throw'), skana.main)).toBe(false);
    expect(forcedModOptions(glaive)).not.toContain('Volatile Quick Return');
    expect(forcedModOptions(glaive)).not.toContain('Whirlwind');
    expect(forcedModChoices(glaive).find((x) => x.name === 'Volatile Quick Return')).toMatchObject({ disabled: true });
    expect(forcedModChoices(glaive).find((x) => x.name === 'Volatile Quick Return')!.reason).toMatch(/Not modeled/);
    expect(forcedModChoices(skana).some((x) => x.name === 'Reach')).toBe(true);
    expect(forcedModOptions(skana)).not.toContain('Reach');
    const skanaEx = exilusOptions(skana, skana.main).map((m) => m.name);
    expect(skanaEx).toEqual(expect.arrayContaining(["Condition's Perfection", "Discipline's Merit", 'Dispatch Overdrive', "Dreamer's Wrath", 'Focused Defense', 'Guardian Derision', "Master's Edge", "Mentor's Legacy", "Opportunity's Reach", 'Parry', "Truth's Flame"]));
    expect(skanaEx).not.toContain('Whirlwind');
    expect(exilusOptions(glaive, glaive.main).map((m) => m.name)).toContain('Whirlwind');
    for (const [a, b] of [
      ['Pressure Point', 'Primed Pressure Point'], ['Pressure Point', 'Sacrificial Pressure'], ['Primed Pressure Point', 'Sacrificial Pressure'],
      ['True Steel', 'Sacrificial Steel'], ['True Steel', 'Galvanized Steel'], ['Sacrificial Steel', 'Galvanized Steel'],
      ['Organ Shatter', 'Amalgam Organ Shatter'], ['Fury', 'Primed Fury'], ['Fury', 'Berserker Fury'], ['Primed Fury', 'Berserker Fury'],
      ['Fever Strike', 'Primed Fever Strike'], ['Heavy Trauma', 'Primed Heavy Trauma'], ['Reach', 'Primed Reach'],
      ['Melee Elementalist', 'Galvanized Elementalist'], ['Reflex Coil', 'Galvanized Reflex'],
      ['Quick Return', 'Rebound'], ['Quick Return', 'Volatile Quick Return'], ['Rebound', 'Volatile Rebound'],
      ['Volatile Quick Return', 'Volatile Rebound'], ['Smite Grineer', 'Primed Smite Grineer'],
    ] as const) {
      expect(conflicts(mod(a), [mod(b)]), a + ' vs ' + b).toBe(true);
      expect(conflicts(mod(b), [mod(a)]), b + ' vs ' + a).toBe(true);
    }
  });

  it('offers the new melee mods to the optimiser, respecting conditional and disabled mods', () => {
    const state = parseBuildState(new URLSearchParams('weapon=Skana&slot=Melee'));
    const ctx = context(state.w!, state.idx, state);
    expect(ctx.lib.map((m) => m.name)).toEqual(expect.arrayContaining(['Condition Overload', 'Blood Rush', 'Weeping Wounds', 'Galvanized Steel', 'Sacrificial Pressure', 'Sacrificial Steel', 'Pressure Point', 'Primed Pressure Point', 'Melee Prowess', 'Organ Shatter', 'True Steel']));
    expect(ctx.lib.some((m) => m.name === 'Body Count' || m.name === 'Reach' || m.name === 'Combo Fury')).toBe(false);
    const off = parseBuildState(new URLSearchParams('weapon=Skana&slot=Melee&cond=0'));
    const ctxOff = context(off.w!, off.idx, off);
    expect(ctxOff.lib.map((m) => m.name)).not.toContain('Condition Overload');
    expect(ctxOff.lib.map((m) => m.name)).not.toContain('Galvanized Steel');
    expect(ctxOff.lib.map((m) => m.name)).toContain('Sacrificial Steel');
  });
});

describe('melee mod mechanics', () => {
  it('applies base, physical, elemental, status and critical stats', () => {
    const b = base();
    const dmg = S.configure(b, [mod('Pressure Point')], {});
    expect(dmg.modBase).toBeCloseTo(100 * 2.2, 10);
    const auger = S.configure(base({ share: { Puncture: 1 } }), [mod('Auger Strike')], {});
    expect(auger.A.Puncture).toBeCloseTo(100 * 2.8, 10);
    expect(auger.pMax).toBe(6);
    const buzz = S.configure(base({ share: { Slash: 1 } }), [mod('Buzz Kill')], {});
    expect(buzz.A.Slash).toBeCloseTo(100 * 2.8, 10);
    expect(buzz.durMult).toBeCloseTo(1.45, 10);
    const collision = S.configure(base({ share: { Impact: 1 } }), [mod('Collision Force')], {});
    expect(collision.modBase).toBeCloseTo(160, 10);
    expect(collision.A.Impact).toBeCloseTo(100 * (1 + 0.6 + 1.8), 10);
    const rending = S.configure(base({ share: { Slash: 0.5, Puncture: 0.5 } }), [mod('Rending Strike')], {});
    expect(rending.bonus.Slash).toBeCloseTo(0.9, 12);
    expect(rending.bonus.Puncture).toBeCloseTo(1.1, 12);
    const stats = S.configure(b, [mod('True Steel'), mod('Organ Shatter'), mod('Melee Prowess'), mod('Fury')], {});
    expect(stats.cc).toBeCloseTo(0.2 * (1 + 1.2), 10);
    expect(stats.cm).toBeCloseTo(2 * (1 + 0.9), 10);
    expect(stats.sc).toBeCloseTo(0.2 * (1 + 0.9), 10);
    expect(stats.rate).toBeCloseTo(1.3, 10);
    const galvSteel = S.configure(b, [mod('Galvanized Steel')], {});
    expect(galvSteel.cc).toBeCloseTo(0.2 * (1 + 1.1), 10);
    expect(galvSteel.cm).toBeCloseTo(2 * (1 + 1.2), 10);
    const spoiled = S.configure(b, [mod('Spoiled Strike')], {});
    expect(spoiled.modBase).toBeCloseTo(200, 10);
    expect(spoiled.rate).toBeCloseTo(0.8, 10);
    const bers = S.configure(b, [mod('Berserker Fury')], {});
    expect(bers.rate).toBeCloseTo(1.7, 10);
    const amalgam = S.configure(b, [mod('Amalgam Organ Shatter')], {});
    expect(amalgam.cm).toBeCloseTo(2 * 1.85, 10);
    const element = S.configure(b, [mod('Primed Fever Strike'), mod('Focus Radon')], {});
    expect(element.A.Toxin).toBeCloseTo(165, 10);
    expect(element.A.Radiation).toBeCloseTo(60, 10);
    const me = S.configure(b, [mod('Melee Elementalist')], {});
    expect(me.sdmg).toBeCloseTo(0.9, 12);
    const galv = S.configure(b, [mod('Galvanized Elementalist')], {});
    expect(galv.sdmg).toBeCloseTo(0.8, 12);
    expect(galv.sc).toBeCloseTo(0.2 * (1 + 1.2), 10);
    const burs = S.configure(b, [mod("Boreal's Contempt")], {});
    expect(burs.dmgB).toBeCloseTo(0.9, 12);
    expect(burs.sdmg).toBeCloseTo(0.6, 12);
  });

  it('applies faction mods only against their faction', () => {
    const b = base();
    expect(S.configure(b, [mod('Smite Grineer')], { faction: 'Grineer' }).fm).toBeCloseTo(1.3, 12);
    expect(S.configure(b, [mod('Smite Grineer')], { faction: 'Corpus' }).fm).toBeCloseTo(1, 12);
    expect(S.configure(b, [mod('Primed Smite The Murmur')], { faction: 'Murmur' }).fm).toBeCloseTo(1.55, 12);
  });

  it('applies the Sacrificial two-piece set bonus to both mods', () => {
    const b = base();
    const one = S.configure(b, [mod('Sacrificial Pressure')], { faction: 'Sentient' });
    expect(one.modBase).toBeCloseTo(100 * 2.1, 10);
    expect(one.fm).toBeCloseTo(1.33, 12);
    const both = S.configure(b, [mod('Sacrificial Pressure'), mod('Sacrificial Steel')], { faction: 'Sentient' });
    expect(both.modBase).toBeCloseTo(100 * 2.375, 10);
    expect(both.cc).toBeCloseTo(0.2 * (1 + 2.75), 10);
    expect(both.fm).toBeCloseTo(1 + 0.4125 * 2, 10);
    const prefix = fxText(mod('Sacrificial Steel'));
    expect(prefix).toContain('+220% critical chance');
    expect(prefix).toContain('×1.33 damage to Sentient');
    const full = fxText(mod('Sacrificial Steel'), true, false, true);
    expect(full).toContain('+275% critical chance');
    expect(full).toContain('×1.41 damage to Sentient');
  });

  it('applies the Gladiator set bonus at 12x combo only while conditional mods are on', () => {
    const b = base();
    const two = S.configure(b, [mod('Gladiator Might'), mod('Gladiator Vice')], {});
    expect(two.cc).toBeCloseTo(0.2 * (1 + 1.1 * 2), 10);
    expect(two.cm).toBeCloseTo(2 * (1 + 0.6), 10);
    expect(two.rate).toBeCloseTo(1.3, 10);
    const off = S.configure(b, [mod('Gladiator Might'), mod('Gladiator Vice')], { cond: false });
    expect(off.cc).toBeCloseTo(0.2, 10);
    expect(off.cm).toBeCloseTo(2 * (1 + 0.6), 10);
    expect(off.rate).toBeCloseTo(1.3, 10);
  });

  it('models Condition Overload through the per-status damage bonus', () => {
    const b = base({ B0: 100, share: { Slash: 1 }, sc0: 0.5 });
    const co = S.configure(b, [mod('Condition Overload')], {});
    expect(co.gs).toBeCloseTo(0.8, 12);
    const plain = S.configure(b, [], {});
    expect(S.evaluate(co, { armor: 0, T: 10 }).dps).toBeGreaterThan(S.evaluate(plain, { armor: 0, T: 10 }).dps);
  });
});
