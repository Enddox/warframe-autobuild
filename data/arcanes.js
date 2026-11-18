/* Weapon arcanes for the Mod Autobuild (slot: needs an Arcane Adapter on the weapon).
 *
 * kind "killStacks": each kill adds one stack of damage (up to maxStacks). When the buff times out (durationS without a kill),
 * one stack is lost and the timer restarts (the wiki documents this for Secondary Dexterity and the Galvanized mods; assumed
 * here for Merciless too). The bonus is ADDITIVE with damage mods such as Hornet Strike and applies to all damage types.
 * ranks[i].damagePerStack is the damage bonus per stack at rank i; ranks[i].reloadSpeed is a passive bonus (max rank only).
 *
 * kind "critStacks" (Secondary Enervate): every hit adds a stack worth +critPerHit ABSOLUTE critical chance (added after mods).
 * The stacks reset after ranks[i].resetBigCrits "big" critical hits (critical tier 2 or more, i.e. orange/red numbers; they only
 * appear when the weapon's critical chance is above 100%). The average critical chance over many hits is computed in sim.js.
 *
 * kind "flatOnProc" (Cascadia Empowered): deals flat damage on every status proc, matching the proc's damage type.
 * Not affected by damage mods, crit, or Galvanized Shot stacks; affected by faction mods once. Indirectly scales with proc rate.
 *
 * kind "flareStacks" (Cascadia Flare): each Heat status proc adds one stack of secondary weapon damage for 10 s, up to maxStacks.
 * Damage per stack is additive with base damage mods. Stacks decay one by one when the timer expires.
 * Estimated stacks = Heat procs/sec × duration (capped at maxStacks).
 *
 * kind "conditionalCrit" (Cascadia Overcharge): absolute critical chance bonus while Overshields are active.
 * Since Overshields depend on external conditions (Warframe abilities, shield charging…), the bonus is counted as always active,
 * like other conditional mods in this project. Additive with crit chance mods such as Pistol Gambit / Creeping Bullseye.
 */
window.WARFRAME_ARCANES = {
  "arcanes": [
    {
      "name": "Secondary Merciless",
      "slot": "Secondary",
      "kind": "killStacks",
      "durationS": 4,
      "maxStacks": 12,
      "ranks": [
        { "damagePerStack": 0.05 },
        { "damagePerStack": 0.10 },
        { "damagePerStack": 0.15 },
        { "damagePerStack": 0.20 },
        { "damagePerStack": 0.25 },
        { "damagePerStack": 0.30, "reloadSpeed": 0.30 }
      ],
      "note": "On kill: +damage for 4 s, stacking up to 12 times (+30% per stack at max rank = +360% at 12 stacks). At max rank it also passively gives +30% reload speed.",
      "verified": true
    },
    {
      "name": "Secondary Enervate",
      "slot": "Secondary",
      "kind": "critStacks",
      "critPerHit": 0.10,
      "ranks": [
        { "resetBigCrits": 1 },
        { "resetBigCrits": 2 },
        { "resetBigCrits": 3 },
        { "resetBigCrits": 4 },
        { "resetBigCrits": 5 },
        { "resetBigCrits": 6 }
      ],
      "note": "Each hit adds +10% absolute critical chance (a Lato with 7 stacks has 10% + 70% = 80%). The stacks reset after 1 to 6 big critical hits, depending on rank.",
      "verified": true
    },
    {
      "name": "Cascadia Empowered",
      "slot": "Secondary",
      "kind": "flatOnProc",
      "ranks": [
        { "flatDamage": 250 },
        { "flatDamage": 350 },
        { "flatDamage": 450 },
        { "flatDamage": 550 },
        { "flatDamage": 650 },
        { "flatDamage": 750 }
      ],
      "note": "Deals flat damage (250-750 at ranks 0-5) on every status proc, matching the proc's damage type. Not affected by damage mods, crit, or Galvanized Shot stacks; affected by faction mods once. Indirectly scales with proc rate (fire rate × multishot × status chance).",
      "verified": true
    },
    {
      "name": "Cascadia Flare",
      "slot": "Secondary",
      "kind": "flareStacks",
      "durationS": 10,
      "ranks": [
        { "damagePerStack": 0.02, "maxDamage": 0.80 },
        { "damagePerStack": 0.04, "maxDamage": 1.60 },
        { "damagePerStack": 0.06, "maxDamage": 2.40 },
        { "damagePerStack": 0.08, "maxDamage": 3.20 },
        { "damagePerStack": 0.10, "maxDamage": 4.00 },
        { "damagePerStack": 0.12, "maxDamage": 4.80 }
      ],
      "note": "Each Heat proc adds one stack of secondary weapon damage for 10 s, up to " + (0.80/0.02).toFixed(0) + "-" + (4.80/0.12).toFixed(0) + " stacks (" + (0.80*100).toFixed(0) + "%-" + (4.80*100).toFixed(0) + "% base damage bonus). Stacks decay one by one when the 10 s timer expires.",
      "verified": true
    },
    {
      "name": "Cascadia Overcharge",
      "slot": "Secondary",
      "kind": "conditionalCrit",
      "ranks": [
        { "bonus": 0.50 },
        { "bonus": 1.00 },
        { "bonus": 1.50 },
        { "bonus": 2.00 },
        { "bonus": 2.50 },
        { "bonus": 3.00 }
      ],
      "note": "+50% to +300% critical chance while Overshields are active. Counted as always active (Overshields assumed present). Stacks additively with crit chance mods such as Pistol Gambit and Creeping Bullseye.",
      "verified": true
    }
  ]
};