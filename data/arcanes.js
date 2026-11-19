/* Weapon arcanes for the Mod Autobuild (slot: needs an Arcane Adapter on the weapon).
 *
 * Only max rank (5) is stored, since the autobuild always assumes maxed arcanes.
 *
 * kind "killStacks": each kill adds one stack of damage (up to maxStacks). When the buff times out (durationS without a kill),
 * one stack is lost and the timer restarts. The bonus is ADDITIVE with damage mods such as Hornet Strike and applies to all damage types.
 * damagePerStack is the damage bonus per stack at max rank; reloadSpeed is the passive bonus at max rank.
 *
 * kind "critStacks" (Secondary Enervate): every hit adds a stack worth +critPerHit ABSOLUTE critical chance (added after mods).
 * The stacks reset after resetBigCrits "big" critical hits (critical tier 2 or more, i.e. orange/red numbers; they only
 * appear when the weapon's critical chance is above 100%). The average critical chance over many hits is computed in sim.js.
 *
 * kind "flatOnProc" (Cascadia Empowered): deals flat damage on every status proc, matching the proc's damage type.
 * Not affected by damage mods, crit, or Galvanized Shot stacks; affected by faction mods once. Indirectly scales with proc rate.
 *
 * kind "flareStacks" (Cascadia Flare): each Heat status proc adds one stack of secondary weapon damage for 10 s, up to maxStacks.
 * ALL stacks share a single 10-second timer: every new Heat proc refreshes the timer for ALL current stacks.
 * If 10 s pass without a fresh Heat proc, ALL stacks are removed at once (not stack-by-stack like kill-stack arcanes).
 * Estimated stacks from Heat proc rate and the probability that at least one proc occurred in the last 10 s.
 * Damage per stack is additive with base damage mods.
 *
 * kind "conditionalCrit" (Cascadia Overcharge): multiplicative critical chance bonus while Overshields are active.
 * The base critical chance is multiplied by `bonus` (e.g. 3.00 = ×300%). Since Overshields depend on external conditions
 * (Warframe abilities, shield charging…), the bonus is counted as always active, like other conditional mods in this project.
 * Multiplicative with crit chance (applies after crit chance mods such as Pistol Gambit / Creeping Bullseye).
 *
 * kind "ammoEfficiency" (Akimbo Slip Shot): reduces ammo cost per shot while sliding or aim gliding with Dual Pistols.
 * Modified Ammo Cost = Base Ammo Cost × (1 - ammoEfficiency), hard capped at +75% (min cost 0.25).
 * Increases effective magazine size (more shots before reload) and effective fire rate (fewer reloads).
 * Only affects Dual Pistols; Exalted Weapons cannot equip this arcane.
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
        { "damagePerStack": 0.30, "reloadSpeed": 0.30 }
      ],
      "note": "On kill: +30% damage per stack (up to 12 stacks = +360%). +30% reload speed at max rank.",
      "verified": true
    },
    {
      "name": "Secondary Enervate",
      "slot": "Secondary",
      "kind": "critStacks",
      "critPerHit": 0.10,
      "ranks": [
        { "resetBigCrits": 6 }
      ],
      "note": "Each hit adds +10% absolute critical chance. Stacks reset after 6 big critical hits.",
      "verified": true
    },
    {
      "name": "Cascadia Empowered",
      "slot": "Secondary",
      "kind": "flatOnProc",
      "ranks": [
        { "flatDamage": 750 }
      ],
      "note": "Deals 750 flat damage on every status proc, matching the proc's damage type. Not affected by damage mods, crit, or Galvanized Shot stacks; affected by faction mods once.",
      "verified": true
    },
    {
      "name": "Cascadia Flare",
      "slot": "Secondary",
      "kind": "flareStacks",
      "durationS": 10,
      "ranks": [
        { "damagePerStack": 0.12, "maxDamage": 4.80 }
      ],
      "note": "Each Heat proc adds 1 stack of secondary damage for 10 s, up to 40 stacks (+480% base damage). ALL stacks share one 10 s timer: every Heat proc refreshes it for all stacks; if 10 s pass without a Heat proc, all stacks are lost at once. Estimated from Heat proc rate.",
      "verified": true
    },
    {
      "name": "Cascadia Overcharge",
      "slot": "Secondary",
      "kind": "conditionalCrit",
      "ranks": [
        { "bonus": 3.00 }
      ],
      "note": "+300% critical chance while Overshields are active (base crit × 3.0). Counted as always active (Overshields assumed present). Multiplicative with base crit chance.",
      "verified": true
    },
    {
      "name": "Akimbo Slip Shot",
      "slot": "Secondary",
      "kind": "ammoEfficiency",
      "ranks": [
        { "ammoEfficiency": 0.65 }
      ],
      "note": "+65% Ammo Efficiency while sliding or aim gliding with Dual Pistols (rank 5, +15% per rank). Reduces ammo cost per shot: Modified Ammo Cost = Base * (1 - 0.65) = 0.35 per shot. Ammo efficiency stacks additively, hard capped at +75%. Cannot be equipped on Exalted Weapons.",
      "verified": false,
      "modeled": true
    }
  ]
};