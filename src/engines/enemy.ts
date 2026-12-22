/* Enemy Level Scaling (WARFRAME Wiki: Enemy_Level_Scaling).
 * Ported from vanilla enemy.js; numeric behaviour is kept identical.
 */
const K = Math.sqrt(5) / 5;
const G = 10.7332;
export const CURVES: Record<string, { health: number[]; shield: number[] }> = {
  grineer:   { health: [0.015, 2.12, G, 0.72],   shield: [0.02, 1.75, 1.6, 0.75] },
  scaldra:   { health: [0.015, 2.12, G, 0.72],   shield: [0.02, 1.75, 1.6, 0.75] },
  corpus:    { health: [0.015, 2.12, 30 * K, 0.55],   shield: [0.02, 1.76, 2, 0.76] },
  infested:  { health: [0.0225, 2.12, 36 * K, 0.72],  shield: [0.02, 1.76, 2, 0.76] },
  corrupted: { health: [0.015, 2.1, G, 0.685],   shield: [0.02, 1.75, 2, 0.75] },
  murmur:    { health: [0.015, 2, G, 0.5],       shield: [0.02, 1.76, 2, 0.76] },
  techrot:   { health: [0.02, 2.12, 15.1, 0.7],       shield: [0.02, 1.76, 3.5, 0.76] },
};
const ARMOR = [0.005, 1.75, 0.4, 0.75];

function smooth(d: number, lo: number, hi: number) {
  if (d <= lo) return 0;
  if (d >= hi) return 1;
  const t = (d - lo) / (hi - lo);
  return 3 * t * t - 2 * t * t * t;
}
export function multiplier(c: number[], d: number) {
  d = Math.max(0, d);
  const s = smooth(d, 70, 80);
  const f1 = 1 + c[0] * Math.pow(d, c[1]);
  const f2 = 1 + c[2] * Math.pow(d, c[3]);
  return f1 * (1 - s) + f2 * s;
}
export function overguardMultiplier(level: number) {
  const d = Math.max(0, level - 1), s = smooth(d, 45, 50);
  return (1 + 0.0015 * Math.pow(d, 4)) * (1 - s) + (1 + 260 * Math.pow(d, 0.9)) * s;
}
/* Eximus base increase factor g(level) */
export function eximusFactor(x: number) {
  if (x <= 15) return 1;
  if (x <= 25) return 1 + 0.025 * (x - 15);
  if (x <= 35) return 1.25 + 0.125 * (x - 25);
  if (x <= 50) return 2.5 + (2 / 15) * (x - 35);
  if (x <= 100) return 4.5 + 0.03 * (x - 50);
  return 6;
}

/* def: { health, shield, armor, baseLevel, name, factionName, armorCap, weakMult } ; faction: { scaling, mods, bonus, weakMult } */
export function build(def: any, faction: any, inputLevel: number, eximus?: boolean, steelPath?: boolean) {
  const c = CURVES[faction.scaling] || CURVES.grineer;
  const level = Math.max(1, Math.round(inputLevel)) + (steelPath ? 100 : 0);
  const d = level - (def.baseLevel || 1);
  let bh = def.health || 0, bs = def.shield || 0;
  const ba = def.armor || 0;
  if (eximus) {
    const g = eximusFactor(level), k = (bs > 0 || ba > 0) ? 0.25 : 0.375;
    bh = Math.max(bh * 1.1, k * (bh + 900) * g);
    if (bs > 0) bs = Math.max(bs * 1.1, bs * g);
  }
  const sp = steelPath ? 2.5 : 1;
  const health = bh * multiplier(c.health, d) * sp;
  const shield = bs > 0 ? bs * multiplier(c.shield, d) * sp : 0;
  let armor = 0, armorUncapped = 0;
  const unitCap = def.armorCap > 0 ? def.armorCap : 0;
  if (ba > 0) {
    armorUncapped = Math.min(2700, Math.max(200, ba * multiplier(ARMOR, d)));
    armor = unitCap ? Math.min(armorUncapped, unitCap) : armorUncapped;
  }
  const overguard = eximus ? 12 * overguardMultiplier(level) : 0;
  const mods: Record<string, number> = {};
  Object.keys(faction.mods || {}).forEach((t) => { mods[t] = 1 + faction.mods[t]; });
  return { name: def.name || 'Custom enemy', faction: def.factionName || '', bonusGroup: faction.bonus || null, weakMult: def.weakMult || faction.weakMult || 3,
    level, eximus: !!eximus, health, shield,
    armor, overguard, mods, dr: armor > 0 ? 0.9 * Math.sqrt(Math.min(armor, 2700) / 2700) : 0, pool: health + shield + overguard,
    steelPath: !!steelPath, inputLevel: Math.max(1, Math.round(inputLevel)), armorCap: unitCap, armorUncapped, armorCapped: !!unitCap && armorUncapped > unitCap };
}
export type EnemyStats = ReturnType<typeof build>;

