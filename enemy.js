/* Enemy Level Scaling (WARFRAME Wiki: Enemy_Level_Scaling).
 *
 * Current value = Base value × multiplier(level - base level)
 *   multiplier = f1(d)·(1 − S(d)) + f2(d)·S(d),  d = level − base level
 *   f1(d) = 1 + c1·d^e1   (used while d < 70)
 *   f2(d) = 1 + c2·d^e2   (used while d > 80)
 *   S(d)  = smoothstep between 70 and 80: 0 below 70, 3T² − 2T³ with T = (d − 70)/10, 1 above 80
 * Armor is capped at 2700. Enemy damage reduction is LINEAR: 90% x armor / 2700 (the armor / (armor + 300) formula is for Warframes).
 * An armored enemy never spawns below 200 armor (that floor only applies to the starting value).
 * A unit can have its own armor cap (def.armorCap, e.g. the Butcher stops at 360 whatever its level); it lowers the 2700 cap for that unit.
 * Steel Path (The Steel Path wiki page): enemy level +100, health x2.5, shield x2.5 (no armor bonus in the current wiki).
 * Eximus units get an extra base health/shield increase and Overguard (base 12). Overguard scales on level − 1 with its own curve.
 * The wiki notes these formulas were derived from in-game testing and are not confirmed by Digital Extremes.
 */
(function () {
  'use strict';
  var K = Math.sqrt(5) / 5;                       // Corpus (30√5/5) and Infested (36√5/5) coefficients; not yet compared with the wiki's decimals
  var G = 10.7332;                                // 24√5/5 as printed on the wiki (confirmed for Grineer and Scaldra health)
  var CURVES = {
    grineer:   { health: [0.015, 2.12, G, 0.72],   shield: [0.02, 1.75, 1.6, 0.75] },
    scaldra:   { health: [0.015, 2.12, G, 0.72],   shield: [0.02, 1.75, 1.6, 0.75] },
    corpus:    { health: [0.015, 2.12, 30 * K, 0.55],   shield: [0.02, 1.76, 2, 0.76] },
    infested:  { health: [0.0225, 2.12, 36 * K, 0.72],  shield: [0.02, 1.76, 2, 0.76] },
    corrupted: { health: [0.015, 2.1, G, 0.685],   shield: [0.02, 1.75, 2, 0.75] },
    murmur:    { health: [0.015, 2, G, 0.5],       shield: [0.02, 1.76, 2, 0.76] },
    techrot:   { health: [0.02, 2.12, 15.1, 0.7],       shield: [0.02, 1.76, 3.5, 0.76] }
  };
  var ARMOR = [0.005, 1.75, 0.4, 0.75];

  function smooth(d, lo, hi) {
    if (d <= lo) return 0;
    if (d >= hi) return 1;
    var t = (d - lo) / (hi - lo);
    return 3 * t * t - 2 * t * t * t;
  }
  function multiplier(c, d) {
    d = Math.max(0, d);
    var s = smooth(d, 70, 80);
    var f1 = 1 + c[0] * Math.pow(d, c[1]);
    var f2 = 1 + c[2] * Math.pow(d, c[3]);
    return f1 * (1 - s) + f2 * s;
  }
  function overguardMultiplier(level) {
    var d = Math.max(0, level - 1), s = smooth(d, 45, 50);
    return (1 + 0.0015 * Math.pow(d, 4)) * (1 - s) + (1 + 260 * Math.pow(d, 0.9)) * s;
  }
  /* Eximus base increase factor g(level) */
  function eximusFactor(x) {
    if (x <= 15) return 1;
    if (x <= 25) return 1 + 0.025 * (x - 15);
    if (x <= 35) return 1.25 + 0.125 * (x - 25);
    if (x <= 50) return 2.5 + (2 / 15) * (x - 35);
    if (x <= 100) return 4.5 + 0.03 * (x - 50);
    return 6;
  }

  /* def: { health, shield, armor, baseLevel, faction } ; faction: { scaling, mods } */
  function build(def, faction, inputLevel, eximus, steelPath) {
    var c = CURVES[faction.scaling] || CURVES.grineer;
    var level = Math.max(1, Math.round(inputLevel)) + (steelPath ? 100 : 0);   // Steel Path enemies are +100 levels
    var d = level - (def.baseLevel || 1);
    var bh = def.health || 0, bs = def.shield || 0, ba = def.armor || 0;
    if (eximus) {
      var g = eximusFactor(level), k = (bs > 0 || ba > 0) ? 0.25 : 0.375;
      bh = Math.max(bh * 1.1, k * (bh + 900) * g);
      if (bs > 0) bs = Math.max(bs * 1.1, bs * g);
    }
    var sp = steelPath ? 2.5 : 1;
    var health = bh * multiplier(c.health, d) * sp;
    var shield = bs > 0 ? bs * multiplier(c.shield, d) * sp : 0;
    var armor = 0, armorUncapped = 0, unitCap = def.armorCap > 0 ? def.armorCap : 0;
    if (ba > 0) {
      armorUncapped = Math.min(2700, Math.max(200, ba * multiplier(ARMOR, d)));
      armor = unitCap ? Math.min(armorUncapped, unitCap) : armorUncapped;      // the unit's own cap also wins over the 200 floor
    }
    var overguard = eximus ? 12 * overguardMultiplier(level) : 0;
    var mods = {};
    Object.keys(faction.mods || {}).forEach(function (t) { mods[t] = 1 + faction.mods[t]; });
    return { name: def.name || 'Custom enemy', faction: def.factionName || '', bonusGroup: faction.bonus || null, weakMult: def.weakMult || faction.weakMult || 3,
      level: level, eximus: !!eximus, health: health, shield: shield,
      armor: armor, overguard: overguard, mods: mods, dr: 0.9 * Math.min(armor, 2700) / 2700, pool: health + shield + overguard,
      steelPath: !!steelPath, inputLevel: Math.max(1, Math.round(inputLevel)), armorCap: unitCap, armorUncapped: armorUncapped, armorCapped: !!unitCap && armorUncapped > unitCap };
  }
  window.WFEnemy = { build: build, multiplier: multiplier, overguardMultiplier: overguardMultiplier, eximusFactor: eximusFactor, CURVES: CURVES };
})();
