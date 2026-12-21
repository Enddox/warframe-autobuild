import { describe, expect, it } from 'vitest';
import * as S from './sim';
import * as F from './fight';
import { MODS_DATA } from '../data';
import { byKey } from '../lib/catalog';
import { applicable, context, exilusOptions, forcedModChoices, forcedModOptions } from '../lib/build/model';
import { parseBuildState } from '../lib/build/state';
import type { Mod } from '../types/warframe';

const allMods = Object.values(MODS_DATA.families).flatMap((f) => f.mods);
const mod = (name: string): Mod => {
  const m = allMods.find((x) => x.name === name);
  if (!m) throw new Error('missing mod ' + name);
  return m;
};
function base(o: Record<string, unknown> = {}) {
  return Object.assign({
    B0: 10, share: { Impact: 1 }, ms0: 1, cc0: 0, cm0: 1, sc0: 0.2, rate0: 1, mag0: 20, reload0: 2,
    melee: false, primary: true, isBow: false, battery: false, noMagBonus: false,
  }, o);
}
const enemy = (o: Record<string, unknown> = {}) => Object.assign({ overguard: 0, shield: 0, health: 1e6, armor: 0, mods: {} }, o);

const NEW_PRIMARY_MODS = [
  "Aero Periphery", "Combustion Beam", "Hunter Track", "Shivering Contagion", "Sinister Reach",
  "Vigilante Offense", "Vigilante Supplies", "Adhesive Blast", "Aerial Ace", "Agile Aim", "Amalgam Serration",
  "Ammo Drum", "Argon Scope", "Bane of Corpus", "Bane of Grineer", "Bane of Infested", "Bane of Orokin",
  "Bane of The Murmur", "Bladed Rounds", "Catalyzer Link", "Cautious Shot", "Continuous Misery",
  "Crash Course", "Critical Delay", "Eagle Eye", "Fanged Fusillade", "Fast Hands", "Firestorm",
  "Galvanized Aptitude", "Galvanized Chamber", "Galvanized Scope", "Hammer Shot", "Heavy Caliber",
  "High Voltage", "Hush", "Internal Bleeding", "Malignant Force", "Metal Auger", "Piercing Caliber",
  "Piercing Hit", "Primary Acuity", "Primed Bane of Corpus", "Primed Bane of Grineer",
  "Primed Bane of Infested", "Primed Bane of Orokin", "Primed Bane of The Murmur", "Primed Cryo Rounds",
  "Primed Fast Hands", "Primed Firestorm", "Primed Shred", "Primed Stabilizer", "Proton Jet",
  "Radiated Reload", "Rifle Elementalist", "Rime Rounds", "Rupture", "Sawtooth Clip", "Semi-Rifle Cannonade",
  "Shred", "Spectral Serration", "Stabilizer", "Terminal Velocity", "Thermite Rounds", "Twitch",
  "Vile Acceleration", "Vile Precision", "Accelerated Blast", "Amalgam Shotgun Barrage", "Blaze",
  "Breach Loader", "Broad Eye", "Charged Shell", "Chilling Grasp", "Chilling Reload", "Cleanse Corpus",
  "Cleanse Orokin", "Cleanse Grineer", "Cleanse Infested", "Cleanse The Murmur", "Contagious Spread",
  "Counterbalance", "Critical Deceleration", "Disruptor", "Double-Barrel Drift", "Fatal Acceleration",
  "Flechette", "Frail Momentum", "Galvanized Acceleration", "Galvanized Hell", "Galvanized Savvy",
  "Full Contact", "Incendiary Coat", "Laser Sight", "Lingering Torment", "Lock and Load", "Magnetic Strafe",
  "Magnetic Welt", "Motus Setup", "Nano-Applicator", "Narrow Barrel", "Primed Charged Shell",
  "Primed Chilling Grasp", "Primed Cleanse Corpus", "Primed Cleanse Orokin", "Primed Cleanse Grineer",
  "Primed Cleanse Infested", "Primed Cleanse The Murmur", "Primed Counterbalance", "Primed Ravage",
  "Primed Shotgun Ammo Mutation", "Primed Tactical Pump", "Repeater Clip", "Seeking Force", "Seeking Fury",
  "Semi-Shotgun Cannonade", "Shell Compression", "Shotgun Ammo Mutation", "Shrapnel Shot", "Shredder",
  "Silent Battery", "Snap Shot", "Soft Hands", "Sweeping Serration", "Tactical Pump", "Tainted Shell",
  "Vicious Spread", "Aero Agility", "Charged Chamber", "Depleted Reload", "Harkonar Scope", "Primed Chamber",
  "Primed Sniper Ammo Mutation", "Sharpshooter", "Sniper Ammo Mutation", "Target Acquired", "Guided Ordnance",
  "Gun Glide", "Overview", "Primed Rifle Ammo Mutation", "Rifle Ammo Mutation", "Spring-Loaded Chamber",
  "Tactical Reload", "Amalgam Daikyu Target Acquired", "Arrow Mutation", "Split Flights",
  "Spring-Loaded Broadhead", "Thunderbolt",
];
const PVP_ONLY = [
  "Apex Predator", "Comet Rounds", "Lucky Shot", "Ripper Rounds", "Serrated Rounds", "Vanquished Prey",
  "Bounty Hunter", "Crash Shot", "Flak Shot", "Hydraulic Chamber", "Kill Switch", "Loaded Capacity",
  "Loose Chamber", "Momentary Pause", "Prize Kill", "Shred Shot", "Emergent Aftermath", "Lie In Wait",
  "Deft Tempo", "Hydraulic Gauge", "Loose Hatch", "Maximum Capacity", "Recover", "Feathered Arrows", "Plan B", "Soaring Strike",
];

describe('primary mod tree verified against the wiki', () => {
  it('has every non-PvP primary-tree mod with verified max-rank data and a wiki link', () => {
    expect(NEW_PRIMARY_MODS).toHaveLength(147);
    for (const name of NEW_PRIMARY_MODS) {
      const m = mod(name);
      expect(m.verified, name).toBe(true);
      expect(m.wiki, name).toBe('https://wiki.warframe.com/w/' + name.replace(/ /g, '_'));
    }
    expect(MODS_DATA.families.rifle.mods).toHaveLength(109);
    expect(MODS_DATA.families.shotgun.mods).toHaveLength(91);
    for (const name of PVP_ONLY) expect(allMods.some((m) => m.name === name), name).toBe(false);
    for (const name of ['Serration', 'Split Chamber', 'Point Strike', 'Vital Sense', 'Speed Trigger', 'Cryo Rounds', 'Hellfire', 'Infected Clip', 'Stormbringer', 'Rifle Aptitude', 'Ravage', 'Blunderbuss', 'Shotgun Barrage', 'Shotgun Savvy']) {
      expect(mod(name).verified, name).toBe(true);
    }
    expect(mod('Speed Trigger').fr).toBe(0.6);
    expect(mod('Speed Trigger').frBow).toBe(1.2);
  });

  it('separates modeled mods from Exilus, utility and out-of-scope effects', () => {
    const disabled = ['Aero Periphery', 'Combustion Beam', 'Shivering Contagion', 'Vigilante Offense', 'Vigilante Supplies', 'Adhesive Blast', 'Aerial Ace', 'Agile Aim', 'Ammo Drum', 'Cautious Shot', 'Eagle Eye', 'Firestorm', 'Hush', 'Metal Auger', 'Primed Firestorm', 'Primed Stabilizer', 'Stabilizer', 'Terminal Velocity', 'Twitch', 'Broad Eye', 'Counterbalance', 'Double-Barrel Drift', 'Fatal Acceleration', 'Galvanized Acceleration', 'Lock and Load', 'Narrow Barrel', 'Primed Counterbalance', 'Primed Shotgun Ammo Mutation', 'Seeking Force', 'Shell Compression', 'Shotgun Ammo Mutation', 'Silent Battery', 'Snap Shot', 'Soft Hands', 'Charged Chamber', 'Harkonar Scope', 'Primed Chamber', 'Primed Sniper Ammo Mutation', 'Sharpshooter', 'Sniper Ammo Mutation', 'Guided Ordnance', 'Gun Glide', 'Overview', 'Primed Rifle Ammo Mutation', 'Rifle Ammo Mutation', 'Tactical Reload', 'Arrow Mutation', 'Spring-Loaded Broadhead', 'Thunderbolt'];
    for (const name of disabled) {
      const m = mod(name);
      expect(m.modeled, name).toBe(false);
      expect(String(m.note || ''), name).not.toBe('');
    }
    for (const name of ['Galvanized Chamber', 'Blaze', 'Primed Cryo Rounds', 'Internal Bleeding', 'Magnetic Welt', 'Depleted Reload', 'Split Flights', 'Amalgam Serration', 'Target Acquired']) {
      expect(mod(name).modeled, name).not.toBe(false);
    }
  });

  it('places mods in the right weapon classes and slots', () => {
    const braton = byKey.get('Primary|Braton')!;
    const paris = byKey.get('Primary|Paris Prime')!;
    const vectis = byKey.get('Primary|Vectis')!;
    const zhuge = byKey.get('Primary|Zhuge Prime')!;
    const kuvaBramma = byKey.get('Primary|Kuva Bramma')!;
    const daikyu = byKey.get('Primary|Daikyu')!;
    const latron = byKey.get('Primary|Latron')!;
    expect(applicable(mod('Tainted Mag'), paris.main)).toBe(false);
    expect(applicable(mod('Tainted Mag'), latron.main)).toBe(true);
    expect(applicable(mod('Charged Chamber'), vectis.main)).toBe(true);
    expect(applicable(mod('Charged Chamber'), braton.main)).toBe(false);
    expect(applicable(mod('Aero Agility'), vectis.main)).toBe(true);
    expect(applicable(mod('Aero Agility'), paris.main)).toBe(false);
    expect(applicable(mod('Guided Ordnance'), braton.main)).toBe(true);
    expect(applicable(mod('Guided Ordnance'), vectis.main)).toBe(false);
    expect(applicable(mod('Split Flights'), paris.main)).toBe(true);
    expect(applicable(mod('Split Flights'), zhuge.main)).toBe(false);
    expect(applicable(mod('Split Flights'), kuvaBramma.main)).toBe(false);
    expect(applicable(mod('Amalgam Daikyu Target Acquired'), daikyu.main)).toBe(true);
    expect(applicable(mod('Amalgam Daikyu Target Acquired'), paris.main)).toBe(false);
    expect(applicable(mod('Spring-Loaded Broadhead'), daikyu.main)).toBe(true);
    expect(applicable(mod('Spring-Loaded Broadhead'), paris.main)).toBe(false);
    const exB = exilusOptions(braton, braton.main).map((m) => m.name);
    expect(exB).toEqual(expect.arrayContaining(['Terminal Velocity', 'Stabilizer', 'Primed Stabilizer', 'Ammo Drum', 'Hush', 'Aero Periphery', 'Vigilante Supplies', 'Cautious Shot']));
    expect(exB).not.toContain('Arrow Mutation');
    expect(forcedModOptions(paris)).toContain('Split Flights');
    expect(forcedModOptions(paris)).not.toContain('Charged Chamber');
    expect(forcedModChoices(paris).map((x) => x.name)).toContain('Split Flights');
    expect(forcedModOptions(kuvaBramma)).not.toContain('Split Flights');
    expect(forcedModChoices(kuvaBramma).some((x) => x.name === 'Split Flights')).toBe(false);
    const brCtx = (() => { const st = parseBuildState(new URLSearchParams('weapon=Braton&slot=Primary')); return context(st.w!, st.idx, st); })();
    expect(brCtx.lib.map((m) => m.name)).toEqual(expect.arrayContaining(['Galvanized Aptitude', 'Galvanized Chamber', 'Galvanized Scope', 'Heavy Caliber', 'Primed Cryo Rounds', 'Internal Bleeding']));
    expect(brCtx.lib.map((m) => m.name)).not.toContain('Charged Chamber');
  });
});

describe('primary mod mechanics', () => {
  it('applies faction mods only against their faction, additively with other faction bonuses', () => {
    const b = base({ B0: 100, share: { Impact: 1 } });
    const bane = S.configure(b, [mod('Bane of Grineer')], { faction: 'Grineer' });
    expect(bane.fm).toBeCloseTo(1.3, 12);
    expect(S.configure(b, [mod('Bane of Grineer')], { faction: 'Corpus' }).fm).toBeCloseTo(1, 12);
    expect(S.configure(b, [mod('Primed Bane of Grineer')], { faction: 'Grineer' }).fm).toBeCloseTo(1.55, 12);
    const both = S.configure(b, [mod('Bane of Grineer'), mod('Kinbound Hornet Strike')], { faction: 'Grineer' });
    expect(both.fm).toBeCloseTo(1.3, 12);
    const murmur = S.configure(b, [mod('Bane of The Murmur')], { faction: 'Murmur' });
    expect(murmur.fm).toBeCloseTo(1.3, 12);
    const enemyCorpus = enemy({ faction: 'Corpus' });
    expect(F.evaluateBuild(base({ B0: 100, share: { Impact: 1 } }), [mod('Bane of Grineer')], enemyCorpus, { T: 60 }, 'dps', { faction: 'Grineer' }).cfg.fm).toBeCloseTo(1, 12);
  });

  it('applies Galvanized stacks, physical mods, status-damage mods and reload/crit stats', () => {
    const b = base({ B0: 100, share: { Impact: 1 }, cc0: 0.2 });
    const apt = S.configure(b, [mod('Galvanized Aptitude')], {});
    expect(apt.sc).toBeCloseTo(0.36, 12);
    expect(apt.gs).toBeCloseTo(0.8, 12);
    expect(S.configure(b, [mod('Galvanized Savvy')], {}).gs).toBeCloseTo(0.8, 12);
    expect(S.configure(b, [mod('Galvanized Chamber')], {}).P).toBeCloseTo(3.3, 12);
    expect(S.configure(b, [mod('Galvanized Hell')], {}).P).toBeCloseTo(3.3, 12);
    expect(S.configure(b, [mod('Galvanized Scope')], {}).cc).toBeCloseTo(0.2 * (1 + 3.2), 12);
    const crash = S.configure(b, [mod('Crash Course')], {});
    expect(crash.A.Impact).toBeCloseTo(100 * 3.4, 10);
    expect(crash.modBase).toBeCloseTo(160, 10);
    const blaze = S.configure(base({ B0: 100 }), [mod('Blaze')], {});
    expect(blaze.modBase).toBeCloseTo(160, 10);
    expect(blaze.A.Heat).toBeCloseTo(60, 10);
    const pcr = S.configure(base({ B0: 100 }), [mod('Primed Cryo Rounds')], {});
    expect(pcr.A.Cold).toBeCloseTo(165, 10);
    const rifleEl = S.configure(b, [mod('Rifle Elementalist')], {});
    expect(rifleEl.sdmg).toBeCloseTo(0.9, 12);
    const hunter = S.configure(b, [mod('Hunter Track'), mod('Continuous Misery')], {});
    expect(hunter.durMult).toBeCloseTo(1 + 0.9 + 1.0, 12);
    const depleted = S.configure(base({ mag0: 5, reload0: 2, rate0: 1 }), [mod('Depleted Reload')], {});
    expect(depleted.mag).toBe(2); // 5 * 0.40 = 2
    expect(depleted.reload).toBeCloseTo(2 / 1.48, 10);
    const fast = S.configure(base({ reload0: 2 }), [mod('Primed Fast Hands')], {});
    expect(fast.reload).toBeCloseTo(2 / 1.55, 10);
  });

  it('models fire-rate modifiers, including bow values and Cannonade locks', () => {
    const rifle = S.configure(base({ rate0: 2 }), [mod('Shred')], {});
    expect(rifle.rate).toBeCloseTo(2 * 1.3, 10);
    const bow = S.configure(base({ rate0: 2, isBow: true }), [mod('Shred')], {});
    expect(bow.rate).toBeCloseTo(2 * 1.6, 10);
    const delay = S.configure(base({ rate0: 2 }), [mod('Critical Delay')], {});
    expect(delay.rate).toBeCloseTo(2 * 0.8, 10);
    const delayBow = S.configure(base({ rate0: 2, isBow: true }), [mod('Critical Delay')], {});
    expect(delayBow.rate).toBeCloseTo(2 * 0.6, 10);
    const cannon = S.configure(base({ rate0: 2 }), [mod('Semi-Rifle Cannonade'), mod('Speed Trigger')], {});
    expect(cannon.rate).toBeCloseTo(2, 12);
    expect(cannon.modBase).toBeCloseTo(10 * 3.4, 10);
    const savage = S.configure(base({ rate0: 2 }), [mod('Semi-Shotgun Cannonade'), mod('Shotgun Barrage')], {});
    expect(savage.rate).toBeCloseTo(2, 12);
    expect(savage.modBase).toBeCloseTo(10 * 3.4, 10);
  });

  it('handles Primary Acuity, Target Acquired, Split Flights and impact conversions', () => {
    const b = base({ B0: 100, share: { Impact: 1 }, ms0: 2 });
    const acuity = S.configure(b, [mod('Primary Acuity'), mod('Split Chamber')], { weakMult: 3, weakRate: 1 });
    expect(acuity.P).toBe(2); // multishot locked to the weapon default
    expect(acuity.wpMult).toBeCloseTo(3 + 1.5 * 3.5, 10);
    const target = S.configure(base({ B0: 100, share: { Impact: 1 } }), [mod('Target Acquired')], { weakMult: 3, weakRate: 1 });
    expect(target.wpMult).toBeCloseTo(3 + 1.5 * 0.6, 10);
    const splits = S.configure(base({ B0: 100, share: { Impact: 1 }, ms0: 1, isBow: true }), [mod('Split Flights')], {});
    expect(splits.P).toBeCloseTo(2, 12);
    const ib = S.configure(base({ rate0: 1 }), [mod('Internal Bleeding')], {});
    expect(ib.conv).toEqual({ from: 'Impact', to: 'Slash', chance: 0.7 });
    const ibFast = S.configure(base({ rate0: 3 }), [mod('Internal Bleeding')], {});
    expect(ibFast.conv).toEqual({ from: 'Impact', to: 'Slash', chance: 0.35 });
    const welt = S.configure(base({ rate0: 1 }), [mod('Magnetic Welt')], {});
    expect(welt.conv).toEqual({ from: 'Impact', to: 'Magnetic', chance: 0.7 });
    expect(S.configure(base({ rate0: 3 }), [mod('Magnetic Welt')], {}).conv).toEqual({ from: 'Impact', to: 'Magnetic', chance: 0.35 });
  });

  it('exposes the new weapon-only mods as usable only where they fit', () => {
    const ku = byKey.get('Primary|Kuva Bramma')!;
    const paris = byKey.get('Primary|Paris Prime')!;
    const braton = byKey.get('Primary|Braton')!;
    expect(forcedModOptions(ku)).not.toContain('Split Flights');
    expect(forcedModOptions(paris)).toContain('Split Flights');
    expect(exilusOptions(braton, braton.main).map((m) => m.name)).not.toContain('Arrow Mutation');
    expect(exilusOptions(paris, paris.main).map((m) => m.name)).toContain('Arrow Mutation');
  });
});
