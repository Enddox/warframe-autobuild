/* Continuous (beam) weapons: shared wiki-verified profile table.
 *
 * WARFRAME Wiki sources checked (Dec 2026):
 *  - Continuous Weapon: Held trigger, hitscan, one damage tick every 1/modded fire rate,
 *    multishot beams hitting the same target merge into one damage tick (damage and status
 *    chance summed, critical chance stays single-beam), and damage ramps up from a lower
 *    percentage to 100% over 0.6 s (after 0.8 s off-target it decays back over 2 s).
 *  - Weapon pages override the ramp start / ammo cost / unique status where they differ:
 *    Ignis & Ignis Wraith 35%; Amprex 30%; Phantasma/Prime 15%; Flux Rifle 25%; Basmu 20% over
 *    0.5 s and 1 ammo/tick; Quanta family 30%; Phage 70%; Convectrix 60% primary / 80% alt;
 *    Atomos 35%; Catabolyst/Coda 20%; Ocucor 20%; Nukor/Kuva Nukor 30% + 0.5 ammo/tick +
 *    Microwave; Cycron/Tenet Cycron 30%; Gammacor 25%; Synoid Gammacor 30%; Embolist 45%;
 *    Spectra/Vandal 25%; Glaxion Vandal 30%; Synapse/Coda Synapse/Tenet Glaxion 20%.
 *  - Weapons with no ramp/ammo line on their page (Incarnon beam forms, Enkaus, Lizzie,
 *    Panthera alt-fire) use the general 20% / 0.6 s rule and the weapon's listed ammo cost.
 *  - Kuva Nukor page explicitly overrides its data-table ammo cost with 0.5 per tick.
 */
export interface BeamProfile {
  rampStart: number;
  rampTime: number;
  decayDelay: number;
  decayTime: number;
  ammoPerTick: number;
  microwave: boolean;
}

const RAMP_START: Record<string, number> = {
  'Ignis': 0.35, 'Ignis Wraith': 0.35, 'Amprex': 0.30,
  'Phantasma': 0.15, 'Phantasma Prime': 0.15,
  'Flux Rifle': 0.25,
  'Quanta': 0.30, 'Quanta Vandal': 0.30, 'Tenet Quanta': 0.30,
  'Phage': 0.70,
  'Coda Synapse': 0.20, 'Synapse': 0.20,
  'Tenet Glaxion': 0.20, 'Glaxion': 0.20, 'Glaxion Vandal': 0.30,
  'Atomos': 0.35,
  'Catabolyst': 0.20, 'Coda Catabolyst': 0.20,
  'Ocucor': 0.20,
  'Nukor': 0.30, 'Kuva Nukor': 0.30,
  'Cycron': 0.30, 'Tenet Cycron': 0.30,
  'Gammacor': 0.25, 'Synoid Gammacor': 0.30,
  'Embolist': 0.45,
  'Spectra': 0.25, 'Spectra Vandal': 0.25,
  'Basmu': 0.20,
};
const RAMP_OVERRIDE: Record<string, number> = {
  'Convectrix|Normal Attack': 0.60,
  'Convectrix|Alt-Fire': 0.80,
};
const AMMO_OVERRIDE: Record<string, number> = {
  'Kuva Nukor': 0.5, // page says 0.5 ammo per tick although the data table lists 1
  'Basmu': 1,        // page says 1 ammo per damage tick instead of 0.5
};
const MICROWAVE = new Set(['Nukor', 'Kuva Nukor']);

export function beamProfile(entry: any): BeamProfile | null {
  if (!entry || entry.Trigger !== 'Held' || entry.ShotType !== 'Hit-Scan') return null;
  const name = String(entry.Name || ''), atk = String(entry.AttackName || '');
  const tableCost = parseFloat(String(entry.AmmoCost ?? ''));
  const ammoPerTick = AMMO_OVERRIDE[name] ?? (isFinite(tableCost) && tableCost > 0 ? tableCost : 0.5);
  return {
    rampStart: RAMP_OVERRIDE[name + '|' + atk] ?? RAMP_START[name] ?? 0.20,
    rampTime: name === 'Basmu' ? 0.5 : 0.6,
    decayDelay: 0.8,
    decayTime: 2,
    ammoPerTick,
    microwave: MICROWAVE.has(name),
  };
}

export function beamRampAt(beam: BeamProfile, elapsed: number) {
  return Math.min(1, beam.rampStart + (1 - beam.rampStart) * Math.max(0, elapsed) / beam.rampTime);
}
