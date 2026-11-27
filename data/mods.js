/* Max-rank standard mod values used by the Mod Autobuild page.
   Values are fractions: 1.65 = +165%.
   verified: true  -> checked against wiki.warframe.com when this file was written.
   verified: false -> not re-checked; may be outdated after game updates.
   Conditional mods (on headshot, on kill, while aiming...) are counted as if their condition were always true,
   but only their headline value; stacking on-kill bonuses are not added.
   category: free text shown in the mod library table.
   Conditional mods are modelled as if their condition is always true, at full stacks.
   dmgPerStatus: damage bonus per status type affecting the target (already multiplied by stacks).
   exilus: true = the mod can go in the Exilus slot (every weapon has 8 general slots plus 1 Exilus slot; only Exilus mods fit in it, and the wiki lists only utility mods there).
   set: name of the mod set (see the top-level "sets" table: bonus text per number of pieces and whether it affects weapon damage).
   forceProc: { type, chance, on: "crit" } forces a status of that type on every critical hit (Hunter Munitions), independent of status chance.
   dmgPerStatus / sdmg / dur / wpd / wpcc / fdmg+faction / locks / procConvert / requiresTrigger / conditional: see README.
   element: Heat | Cold | Electricity | Toxin for elemental mods (elements combine in pairs, in order).
   mag / rl: magazine size bonus / reload speed bonus (negative = slower).
   modeled: false -> listed but ignored by the autobuild (utility or unknown value).
   note: free text shown next to the mod.
   impact / puncture / slash: bonus to that physical type only (scaled by its share of the weapon's base damage).
   excludes: names of mods that cannot be equipped together with this one.
   type: "elem" marks elemental mods (the autobuild uses at most two).
   Fields: dmg (damage), elem (elemental damage), cc (crit chance), cd (crit damage),
           sc (status chance), ms (multishot), fr (fire rate / attack speed). */
window.WARFRAME_MODS = {
  "families": {
    "rifle": {
      "label": "Rifle-type mods (primary, non-shotgun)",
      "mods": [
        {
          "name": "Serration",
          "dmg": 1.65,
          "verified": false
        },
        {
          "name": "Split Chamber",
          "ms": 0.9,
          "verified": false
        },
        {
          "name": "Point Strike",
          "cc": 1.5,
          "verified": true
        },
        {
          "name": "Vital Sense",
          "cd": 1.2,
          "verified": false
        },
        {
          "name": "Speed Trigger",
          "fr": 0.6,
          "verified": false
        },
        {
          "name": "Rifle Aptitude",
          "sc": 0.9,
          "verified": false
        },
        {
          "name": "Hellfire",
          "elem": 0.9,
          "verified": false,
          "type": "elem",
          "element": "Heat"
        },
        {
          "name": "Cryo Rounds",
          "elem": 0.9,
          "verified": false,
          "type": "elem",
          "element": "Cold"
        },
        {
          "name": "Infected Clip",
          "elem": 0.9,
          "verified": false,
          "type": "elem",
          "element": "Toxin"
        },
        {
          "name": "Stormbringer",
          "elem": 0.9,
          "verified": false,
          "type": "elem",
          "element": "Electricity"
        },
        {
          "name": "Vigilante Armaments",
          "ms": 0.6,
          "set": "Vigilante",
          "verified": true,
          "note": "Set mod (Vigilante). +60% multishot at rank 5. Works on any primary weapon. The set bonus (chance to enhance critical hits) is applied by the damage model."
        },
        {
          "name": "Vigilante Fervor",
          "fr": 0.45,
          "frBow": 0.9,
          "set": "Vigilante",
          "verified": true,
          "note": "Set mod (Vigilante). +45% fire rate at rank 5, doubled to +90% on bows. Works on any primary weapon. The set bonus (chance to enhance critical hits) is applied by the damage model."
        },
        {
          "name": "Hunter Munitions",
          "category": "Status · Forced procs",
          "forceProc": {
            "type": "Slash",
            "chance": 0.3,
            "on": "crit"
          },
          "set": "Hunter",
          "verified": true,
          "note": "Set mod (Hunter). 30% chance (rank 5) to force a Slash status on every critical hit, in addition to any status from status chance. The chance is independent of status chance and of the damage type distribution; it only depends on how often you crit. At most one forced Slash per hit, but it stacks with Slash from the weapon's own status chance. Works on rifles, shotguns, bows and launchers. The set bonus (companion damage vs Slashed targets) does not change weapon damage."
        }
      ]
    },
    "shotgun": {
      "label": "Shotgun mods (primary)",
      "mods": [
        {
          "name": "Point Blank",
          "dmg": 0.9,
          "verified": true,
          "excludes": [
            "Primed Point Blank"
          ]
        },
        {
          "name": "Primed Point Blank",
          "dmg": 1.65,
          "verified": true,
          "excludes": [
            "Point Blank"
          ],
          "note": "+165% damage at rank 10. Cannot be equipped together with Point Blank."
        },
        {
          "name": "Hell’s Chamber",
          "ms": 1.2,
          "verified": true
        },
        {
          "name": "Blunderbuss",
          "cc": 0.9,
          "verified": true
        },
        {
          "name": "Ravage",
          "cd": 0.6,
          "verified": true
        },
        {
          "name": "Shotgun Barrage",
          "fr": 0.9,
          "verified": true
        },
        {
          "name": "Shotgun Savvy",
          "sc": 0.9,
          "verified": true
        },
        {
          "name": "Toxic Barrage",
          "elem": 0.6,
          "sc": 0.6,
          "verified": true,
          "type": "elem",
          "element": "Toxin"
        },
        {
          "name": "Scattering Inferno",
          "elem": 0.6,
          "sc": 0.6,
          "verified": true,
          "type": "elem",
          "element": "Heat"
        },
        {
          "name": "Frigid Blast",
          "elem": 0.6,
          "sc": 0.6,
          "verified": true,
          "type": "elem",
          "element": "Cold"
        },
        {
          "name": "Shell Shock",
          "elem": 0.6,
          "sc": 0.6,
          "verified": false,
          "type": "elem",
          "element": "Electricity"
        },
        {
          "name": "Vigilante Armaments",
          "ms": 0.6,
          "set": "Vigilante",
          "verified": true,
          "note": "Set mod (Vigilante). +60% multishot at rank 5. Works on any primary weapon. The set bonus (chance to enhance critical hits) is applied by the damage model."
        },
        {
          "name": "Vigilante Fervor",
          "fr": 0.45,
          "frBow": 0.9,
          "set": "Vigilante",
          "verified": true,
          "note": "Set mod (Vigilante). +45% fire rate at rank 5, doubled to +90% on bows. Works on any primary weapon. The set bonus (chance to enhance critical hits) is applied by the damage model."
        },
        {
          "name": "Hunter Munitions",
          "category": "Status · Forced procs",
          "forceProc": {
            "type": "Slash",
            "chance": 0.3,
            "on": "crit"
          },
          "set": "Hunter",
          "verified": true,
          "note": "Set mod (Hunter). 30% chance (rank 5) to force a Slash status on every critical hit, in addition to any status from status chance. The chance is independent of status chance and of the damage type distribution; it only depends on how often you crit. At most one forced Slash per hit, but it stacks with Slash from the weapon's own status chance. Works on rifles, shotguns, bows and launchers. The set bonus (companion damage vs Slashed targets) does not change weapon damage."
        }
      ]
    },
    "pistol": {
      "label": "Pistol mods (secondary)",
      "mods": [
        {
          "name": "Augur Pact",
          "category": "Damage · Base",
          "dmg": 0.9,
          "note": "Set mod (Augur). +90% damage (rank 5), stacks with Hornet Strike and Magnum Force. The set bonus converts spent energy into shields, so it does not change weapon damage.",
          "verified": true,
          "set": "Augur"
        },
        {
          "name": "Hornet Strike",
          "category": "Damage · Base",
          "dmg": 2.2,
          "verified": true
        },
        {
          "name": "Magnum Force",
          "category": "Damage · Base",
          "dmg": 1.65,
          "note": "−55% accuracy not modelled.",
          "verified": true
        },
        {
          "name": "Semi-Pistol Cannonade",
          "category": "Damage · Base",
          "dmg": 3.0,
          "requiresTrigger": "Semi-Auto",
          "note": "+300% damage at rank 5. Semi-auto triggers only (weapons with a charge or burst mode cannot equip it). Fire rate cannot be modified: every fire rate bonus and penalty is ignored while it is equipped. +1.5 punch through not modelled.",
          "verified": true,
          "locks": [
            "fr"
          ]
        },
        {
          "name": "Bore",
          "category": "Damage · Physical",
          "puncture": 1.2,
          "note": "+120% Puncture damage at rank 5 (+20% per rank). Bonus to Puncture physical type only, scaled by its share of the weapon's base damage. Stacks with No Return and Jugulus Spines.",
          "verified": true
        },
        {
          "name": "Carnis Stinger",
          "category": "Damage · Physical",
          "slash": 0.9,
          "sc": 0.6,
          "note": "Set mod (Carnis). The set bonus (evasion after heavy attack kills) does not change weapon damage.",
          "verified": true,
          "set": "Carnis"
        },
        {
          "name": "Concussion Rounds",
          "category": "Damage · Physical",
          "impact": 0.9,
          "verified": false
        },
        {
          "name": "Jugulus Spines",
          "category": "Damage · Physical",
          "puncture": 0.9,
          "sc": 0.6,
          "note": "Set mod (Jugulus). The set bonus (tendrils on slam attacks) is not triggered by firing the weapon.",
          "verified": true,
          "set": "Jugulus"
        },
        {
          "name": "Maim",
          "category": "Damage · Physical",
          "slash": 1.2,
          "note": "+120% Slash damage at rank 5 (+20% per rank). Bonus to Slash physical type only, scaled by its share of the weapon's base damage.",
          "verified": true
        },
        {
          "name": "No Return",
          "category": "Damage · Physical",
          "puncture": 0.9,
          "verified": true
        },
        {
          "name": "Pummel",
          "category": "Damage · Physical",
          "impact": 1.2,
          "verified": true
        },
        {
          "name": "Razor Shot",
          "category": "Damage · Physical",
          "slash": 0.9,
          "note": "+90% Slash damage at rank 5 (+15% per rank). Bonus to Slash physical type only, scaled by its share of the weapon's base damage. Stacks with Maim and Carnis Stinger.",
          "verified": true
        },
        {
          "name": "Saxum Spittle",
          "category": "Damage · Physical",
          "impact": 0.9,
          "sc": 0.6,
          "note": "Set mod (Saxum). The set bonus (explosions of lifted enemies) does not change the weapon's single-target damage.",
          "verified": true,
          "set": "Saxum"
        },
        {
          "name": "Convulsion",
          "category": "Damage · Elemental",
          "elem": 0.9,
          "type": "elem",
          "excludes": [
            "Primed Convulsion"
          ],
          "verified": false,
          "element": "Electricity"
        },
        {
          "name": "Primed Convulsion",
          "category": "Damage · Elemental",
          "elem": 1.65,
          "type": "elem",
          "excludes": [
            "Convulsion"
          ],
          "verified": true,
          "element": "Electricity"
        },
        {
          "name": "Deep Freeze",
          "category": "Damage · Elemental",
          "elem": 0.9,
          "type": "elem",
          "verified": false,
          "element": "Cold"
        },
        {
          "name": "Frostbite",
          "category": "Damage · Elemental",
          "elem": 0.6,
          "sc": 0.6,
          "type": "elem",
          "verified": true,
          "element": "Cold"
        },
        {
          "name": "Heated Charge",
          "category": "Damage · Elemental",
          "elem": 0.9,
          "type": "elem",
          "excludes": [
            "Primed Heated Charge"
          ],
          "verified": false,
          "element": "Heat"
        },
        {
          "name": "Primed Heated Charge",
          "category": "Damage · Elemental",
          "elem": 1.65,
          "type": "elem",
          "excludes": [
            "Heated Charge"
          ],
          "verified": false,
          "element": "Heat"
        },
        {
          "name": "Jolt",
          "category": "Damage · Elemental",
          "elem": 0.6,
          "sc": 0.6,
          "type": "elem",
          "verified": true,
          "element": "Electricity"
        },
        {
          "name": "Pathogen Rounds",
          "category": "Damage · Elemental",
          "elem": 0.9,
          "type": "elem",
          "verified": false,
          "element": "Toxin"
        },
        {
          "name": "Pistol Pestilence",
          "category": "Damage · Elemental",
          "elem": 0.6,
          "sc": 0.6,
          "type": "elem",
          "verified": true,
          "element": "Toxin"
        },
        {
          "name": "Scorch",
          "category": "Damage · Elemental",
          "elem": 0.6,
          "sc": 0.6,
          "type": "elem",
          "verified": true,
          "element": "Heat"
        },
        {
          "name": "Magnetic Might",
          "category": "Damage · Elemental",
          "elem": 0.6,
          "element": "Magnetic",
          "cd": 0.4,
          "type": "elem",
          "note": "+60% Magnetic damage and +40% critical damage (rank 3). Magnetic is already a combined element, so this mod adds its damage directly and does not take part in the pairing of Heat/Cold/Electricity/Toxin mods.",
          "verified": true
        },
        {
          "name": "Accelerated Isotope",
          "category": "Damage · Elemental",
          "elem": 0.6,
          "element": "Radiation",
          "fr": 0.4,
          "type": "elem",
          "note": "+60% Radiation damage and +40% fire rate (rank 3). Radiation is already a combined element, so this mod adds its damage directly and does not take part in the pairing of Heat/Cold/Electricity/Toxin mods.",
          "verified": true
        },
        {
          "name": "Expel Corpus",
          "category": "Damage · Faction",
          "note": "x1.30 damage to Corpus enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Corpus",
          "fdmg": 0.3,
          "excludes": [
            "Primed Expel Corpus"
          ]
        },
        {
          "name": "Primed Expel Corpus",
          "category": "Damage · Faction",
          "note": "x1.55 damage to Corpus enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Corpus",
          "fdmg": 0.55,
          "excludes": [
            "Expel Corpus"
          ]
        },
        {
          "name": "Expel Orokin",
          "category": "Damage · Faction",
          "note": "x1.30 damage to Orokin enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Orokin",
          "fdmg": 0.3,
          "excludes": [
            "Primed Expel Orokin"
          ]
        },
        {
          "name": "Primed Expel Orokin",
          "category": "Damage · Faction",
          "note": "x1.55 damage to Orokin enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Orokin",
          "fdmg": 0.55,
          "excludes": [
            "Expel Orokin"
          ]
        },
        {
          "name": "Expel Grineer",
          "category": "Damage · Faction",
          "note": "x1.30 damage to Grineer enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Grineer",
          "fdmg": 0.3,
          "excludes": [
            "Primed Expel Grineer"
          ]
        },
        {
          "name": "Primed Expel Grineer",
          "category": "Damage · Faction",
          "note": "x1.55 damage to Grineer enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Grineer",
          "fdmg": 0.55,
          "excludes": [
            "Expel Grineer"
          ]
        },
        {
          "name": "Expel Infested",
          "category": "Damage · Faction",
          "note": "x1.30 damage to Infested enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Infested",
          "fdmg": 0.3,
          "excludes": [
            "Primed Expel Infested"
          ]
        },
        {
          "name": "Primed Expel Infested",
          "category": "Damage · Faction",
          "note": "x1.55 damage to Infested enemies (multiplies final damage). Does nothing against other factions.",
          "verified": true,
          "faction": "Infested",
          "fdmg": 0.55,
          "excludes": [
            "Expel Infested"
          ]
        },
        {
          "name": "Expel The Murmur",
          "category": "Damage · Faction",
          "note": "x1.30 damage to Murmur enemies (multiplies final damage). Does nothing against other factions.",
          "verified": false,
          "faction": "Murmur",
          "fdmg": 0.3
        },
        {
          "name": "Creeping Bullseye",
          "category": "Critical · Chance",
          "cc": 2,
          "fr": -0.2,
          "excludes": [
            "Pistol Gambit",
            "Primed Pistol Gambit"
          ],
          "verified": true
        },
        {
          "name": "Hydraulic Crosshairs",
          "category": "Critical · Chance",
          "cc": 1.35,
          "note": "Condition counted as always active: +135% crit chance after a headshot while aiming.",
          "verified": true,
          "excludes": [
            "Galvanized Crosshairs"
          ],
          "conditional": true
        },
        {
          "name": "Galvanized Crosshairs",
          "category": "Critical · Chance",
          "cc": 3.2,
          "excludes": [
            "Hydraulic Crosshairs"
          ],
          "note": "Condition counted as always active at full stacks: +120% crit chance (headshot, aiming) plus 5 headshot-kill stacks of +40% (+320% total).",
          "verified": true,
          "conditional": true
        },
        {
          "name": "Pistol Acuity",
          "category": "Critical · Weak Point",
          "note": "+350% weak point damage and +350% weak point critical chance (rank 10). Multishot cannot be modified: it is set to the weapon's default and every multishot bonus or penalty is ignored. Only matters when the 'Weak point hits' setting is above 0%.",
          "verified": true,
          "wpd": 3.5,
          "wpcc": 3.5,
          "locks": [
            "ms"
          ]
        },
        {
          "name": "Pistol Gambit",
          "category": "Critical · Chance",
          "cc": 1.2,
          "excludes": [
            "Primed Pistol Gambit",
            "Creeping Bullseye"
          ],
          "verified": true
        },
        {
          "name": "Primed Pistol Gambit",
          "category": "Critical · Chance",
          "cc": 1.87,
          "excludes": [
            "Pistol Gambit",
            "Creeping Bullseye"
          ],
          "verified": true
        },
        {
          "name": "Hollow Point",
          "category": "Critical · Multiplier",
          "cd": 0.6,
          "dmg": -0.15,
          "verified": true
        },
        {
          "name": "Merciless Gunfight",
          "category": "Critical · Multiplier",
          "cd": 0.45,
          "note": "+45% critical damage (rank 5). +1.2 punch through not modelled.",
          "verified": true
        },
        {
          "name": "Sharpened Bullets",
          "category": "Critical · Multiplier",
          "cd": 0.75,
          "note": "Condition counted as always active: +75% crit damage after a kill while aiming.",
          "verified": true,
          "conditional": true
        },
        {
          "name": "Target Cracker",
          "category": "Critical · Multiplier",
          "cd": 0.6,
          "excludes": [
            "Primed Target Cracker"
          ],
          "verified": true
        },
        {
          "name": "Primed Target Cracker",
          "category": "Critical · Multiplier",
          "cd": 1.1,
          "excludes": [
            "Target Cracker"
          ],
          "verified": true
        },
        {
          "name": "Embedded Catalyzer",
          "category": "Status · Chance",
          "modeled": false,
          "note": "Adds status chance. Value not verified.",
          "verified": false
        },
        {
          "name": "Stunning Speed",
          "category": "Status · Chance",
          "note": "+30% status chance and +40% reload speed (rank 3).",
          "verified": true,
          "sc": 0.3,
          "rl": 0.4
        },
        {
          "name": "Sure Shot",
          "category": "Status · Chance",
          "sc": 0.9,
          "verified": true,
          "excludes": [
            "Galvanized Shot"
          ]
        },
        {
          "name": "Galvanized Shot",
          "category": "Status · Chance",
          "sc": 0.8,
          "dmgPerStatus": 1.2,
          "excludes": [
            "Sure Shot"
          ],
          "note": "Counted as always active at full stacks: +80% status chance, plus +40% direct damage per unique status type per stack × 3 stacks = +120% per unique status type. The 3 is the number of on-kill stacks, not a cap on status types (the wiki table goes up to 16). The bonus applies to the hits after a status is applied.",
          "verified": true,
          "conditional": true
        },
        {
          "name": "Augur Seeker",
          "category": "Status · Duration",
          "note": "Set mod (Augur). +90% status duration (rank 5; the wiki says it stacks with Perpetual Agony for +180%). The set bonus converts spent energy into shields, so it does not change weapon damage.",
          "verified": true,
          "dur": 0.9,
          "set": "Augur"
        },
        {
          "name": "Perpetual Agony",
          "category": "Status · Duration",
          "note": "+90% status duration (rank 5). Lengthens Puncture, Cold, Magnetic, Corrosive and Viral stacks and adds ticks to Slash, Heat, Toxin and Gas.",
          "verified": true,
          "dur": 0.9
        },
        {
          "name": "Pistol Elementalist",
          "category": "Status · Damage",
          "sdmg": 0.9,
          "rl": 0.6,
          "note": "+90% status damage (multiplies the damage of status procs) and +60% reload speed (rank 5).",
          "verified": true
        },
        {
          "name": "Hemorrhage",
          "category": "Status · Proc",
          "note": "Each Impact status has a 35% chance to also apply a Slash status (rank 5). The chance doubles to 70% when the weapon's modified fire rate is below 2.5. Needs Impact in the weapon's damage to matter.",
          "verified": true,
          "procConvert": {
            "from": "Impact",
            "to": "Slash",
            "chance": 0.35,
            "slowChance": 0.7,
            "slowBelow": 2.5
          }
        },
        {
          "name": "Barrel Diffusion",
          "category": "Multishot",
          "ms": 1.2,
          "excludes": [
            "Galvanized Diffusion",
            "Amalgam Barrel Diffusion"
          ],
          "verified": true
        },
        {
          "name": "Amalgam Barrel Diffusion",
          "category": "Multishot",
          "ms": 1.1,
          "excludes": [
            "Barrel Diffusion",
            "Galvanized Diffusion"
          ],
          "note": "Also +60% dodge speed (not modelled).",
          "verified": true
        },
        {
          "name": "Galvanized Diffusion",
          "category": "Multishot",
          "ms": 2.3,
          "excludes": [
            "Barrel Diffusion",
            "Amalgam Barrel Diffusion"
          ],
          "note": "Condition counted as always active at full stacks: +110% multishot, plus 4 kill stacks of +30% (+230% total).",
          "verified": true,
          "conditional": true
        },
        {
          "name": "Lethal Torrent",
          "category": "Multishot",
          "ms": 0.6,
          "fr": 0.6,
          "verified": true
        },
        {
          "name": "Anemic Agility",
          "category": "Fire rate",
          "fr": 0.9,
          "dmg": -0.15,
          "verified": true
        },
        {
          "name": "Gunslinger",
          "category": "Fire rate",
          "fr": 0.72,
          "verified": true
        },
        {
          "name": "Pressurized Magazine",
          "category": "Fire rate",
          "fr": 0.9,
          "note": "Condition counted as always active: +90% fire rate after reloading while aiming.",
          "verified": true,
          "conditional": true
        },
        {
          "name": "Ice Storm",
          "category": "Magazine · Elemental",
          "elem": 0.4,
          "element": "Cold",
          "mag": 0.4,
          "type": "elem",
          "note": "+40% magazine capacity, +40% Cold damage.",
          "verified": true
        },
        {
          "name": "Slip Magazine",
          "category": "Magazine",
          "modeled": false,
          "note": "Increases magazine capacity. Value not verified.",
          "verified": false
        },
        {
          "name": "Primed Slip Magazine",
          "category": "Magazine",
          "modeled": false,
          "note": "Increases magazine capacity. Value not verified.",
          "verified": false
        },
        {
          "name": "Tainted Clip",
          "category": "Magazine",
          "note": "+60% magazine capacity, −30% reload speed (reload takes longer).",
          "verified": true,
          "mag": 0.6,
          "rl": -0.3
        },
        {
          "name": "Eject Magazine",
          "category": "Reload",
          "modeled": false,
          "note": "Exilus. Reloads +20% of the magazine per second while the weapon is holstered (rank 3). Does not change damage or kill speed.",
          "verified": true,
          "exilus": true
        },
        {
          "name": "Quickdraw",
          "category": "Reload",
          "rl": 0.48,
          "excludes": [
            "Primed Quickdraw"
          ],
          "note": "+48% reload speed (rank 5).",
          "verified": true
        },
        {
          "name": "Primed Quickdraw",
          "category": "Reload",
          "rl": 0.88,
          "excludes": [
            "Quickdraw"
          ],
          "note": "+88% reload speed (rank 10).",
          "verified": true
        },
        {
          "name": "Air Recon",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Energizing Shot",
          "category": "Exilus",
          "modeled": false,
          "note": "Exilus, non-area-of-effect secondaries. Lets you pick up Energy Orbs by shooting them and increases the energy gained. Does not change damage.",
          "verified": true,
          "exilus": true
        },
        {
          "name": "Hawk Eye",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Reflex Draw",
          "category": "Exilus",
          "modeled": false,
          "note": "Exilus. For 8 s after equipping: −40% recoil and +40% accuracy (rank 3). Does not change damage or kill speed.",
          "verified": true,
          "exilus": true
        },
        {
          "name": "Spry Sights",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Strafing Slide",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Suppress",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Targeting Subsystem",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Trick Mag",
          "category": "Exilus",
          "modeled": false,
          "note": "Exilus. +90% maximum ammo (rank 5). Does not change damage or kill speed (the simulation does not model ammo).",
          "verified": true,
          "exilus": true
        },
        {
          "name": "Lethal Momentum",
          "category": "Exilus",
          "modeled": false,
          "note": "Exilus. +40% projectile speed. Does not change damage or kill speed (the simulation has no travel time).",
          "verified": true,
          "exilus": true
        },
        {
          "name": "Pistol Ammo Mutation",
          "category": "Exilus",
          "modeled": false,
          "note": "Converts unused ammo into pistol ammo. No effect on damage.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Primed Pistol Ammo Mutation",
          "category": "Exilus",
          "modeled": false,
          "note": "Converts unused ammo into pistol ammo. No effect on damage.",
          "verified": false,
          "exilus": true
        },
        {
          "name": "Steady Hands",
          "category": "Exilus",
          "modeled": false,
          "excludes": [
            "Primed Steady Hands"
          ],
          "note": "−60% recoil. Utility (Exilus). No effect on damage.",
          "verified": true,
          "exilus": true
        },
        {
          "name": "Primed Steady Hands",
          "category": "Exilus",
          "modeled": false,
          "excludes": [
            "Steady Hands"
          ],
          "note": "−85% recoil (rank 10). Utility (Exilus). No effect on damage.",
          "verified": true,
          "exilus": true
        },
        {
          "name": "Ruinous Extension",
          "category": "Beam-only",
          "modeled": false,
          "note": "Exilus, beam weapons only (Held trigger). +8 m beam length at rank 3. Does not change damage or kill speed.",
          "verified": true,
          "exilus": true,
          "requiresTrigger": "Held"
        },
        {
          "name": "Concealed Explosives",
          "category": "Thrown-only",
          "modeled": false,
          "note": "Applies to thrown weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Fass Canticle",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Jahu Canticle",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Khra Canticle",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Lohk Canticle",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Netra Invocation",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Ris Invocation",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Vome Invocation",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Xata Invocation",
          "category": "Tome-only",
          "modeled": false,
          "note": "Tome weapons only. Value not verified.",
          "verified": false
        },
        {
          "name": "Fulmination",
          "category": "Misc",
          "modeled": false,
          "note": "Increases explosion radius. No effect on base damage.",
          "verified": false
        },
        {
          "name": "Primed Fulmination",
          "category": "Misc",
          "modeled": false,
          "note": "Increases explosion radius. No effect on base damage.",
          "verified": false
        },
        {
          "name": "Seeker",
          "category": "Misc",
          "modeled": false,
          "note": "+2.1 punch through. No effect on damage.",
          "verified": true
        },
        {
          "name": "Synth Charge",
          "category": "Misc",
          "modeled": false,
          "note": "Value not verified.",
          "verified": false
        }
      ]
    },
    "melee": {
      "label": "Melee mods",
      "mods": [
        {
          "name": "Pressure Point",
          "dmg": 1.2,
          "verified": false
        },
        {
          "name": "True Steel",
          "cc": 1.2,
          "verified": true
        },
        {
          "name": "Organ Shatter",
          "cd": 0.9,
          "verified": false
        },
        {
          "name": "Fury",
          "fr": 0.3,
          "verified": false
        },
        {
          "name": "Fever Strike",
          "elem": 0.9,
          "verified": true,
          "type": "elem",
          "element": "Toxin"
        },
        {
          "name": "Molten Impact",
          "elem": 0.9,
          "verified": false,
          "type": "elem",
          "element": "Heat"
        },
        {
          "name": "North Wind",
          "elem": 0.9,
          "verified": false,
          "type": "elem",
          "element": "Cold"
        },
        {
          "name": "Shocking Touch",
          "elem": 0.9,
          "verified": false,
          "type": "elem",
          "element": "Electricity"
        },
        {
          "name": "Virulent Scourge",
          "elem": 0.6,
          "sc": 0.6,
          "verified": true,
          "type": "elem",
          "element": "Toxin"
        }
      ]
    }
  },
  "sets": {
    "Augur": {
      "pieces": 6,
      "affectsWeaponDamage": false,
      "bonus": "Energy spent on abilities is converted to shields: 40% / 80% / 120% / 160% / 200% / 240% with 1 to 6 pieces equipped.",
      "tiers": [
        "40%",
        "80%",
        "120%",
        "160%",
        "200%",
        "240%"
      ],
      "tierText": "{t} of energy spent becomes shields",
      "why": "Defensive effect of the Warframe's abilities; it does not change weapon damage."
    },
    "Carnis": {
      "pieces": 3,
      "affectsWeaponDamage": false,
      "bonus": "Killing an enemy with a Heavy Attack grants evasion and status immunity: 10% for 2 s / 20% for 4 s / 30% for 6 s with 1 to 3 pieces.",
      "tiers": [
        "10% evasion for 2 s",
        "20% evasion for 4 s",
        "30% evasion for 6 s"
      ],
      "tierText": "heavy attack kills grant {t} and status immunity",
      "why": "Defensive and triggered by melee heavy attacks; it does not change weapon damage."
    },
    "Jugulus": {
      "pieces": 3,
      "affectsWeaponDamage": false,
      "bonus": "Slam attacks lash nearby enemies with tendrils: 25 / 50 / 75 Puncture damage within 3 / 6 / 10 m, cooldown 12 / 9 / 6 s.",
      "tiers": [
        "25 damage in 3 m (12 s cooldown)",
        "50 damage in 6 m (9 s cooldown)",
        "75 damage in 10 m (6 s cooldown)"
      ],
      "tierText": "slam attacks lash enemies for {t}",
      "why": "Triggered by slam attacks, not by firing the weapon, and the damage is a small fixed amount."
    },
    "Saxum": {
      "pieces": 3,
      "affectsWeaponDamage": false,
      "bonus": "Lifted enemies explode on death for up to 10% / 20% / 30% of their max health as Impact damage (4 / 8 / 12 m).",
      "tiers": [
        "10% of max health in 4 m",
        "20% of max health in 8 m",
        "30% of max health in 12 m"
      ],
      "tierText": "lifted enemies explode on death for up to {t}",
      "why": "Needs lifted enemies (a Warframe ability) and hits the enemies around the one that died; it does not change the weapon's single-target damage."
    },
    "Hunter": {
      "pieces": 6,
      "affectsWeaponDamage": false,
      "bonus": "Companions gain additional damage to targets affected by a Slash status: 25% / 50% / 75% / 100% / 125% / 150% with 1 to 6 pieces equipped.",
      "tiers": [
        "25%",
        "50%",
        "75%",
        "100%",
        "125%",
        "150%"
      ],
      "tierText": "companions deal {t} additional damage to Slashed targets",
      "why": "It only boosts your companion's damage, not the weapon's."
    },
    "Vigilante": {
      "pieces": 6,
      "affectsWeaponDamage": true,
      "bonus": "Primary weapons gain a chance to enhance critical hits: 5% / 10% / 15% / 20% / 25% / 30% with 1 to 6 pieces equipped.",
      "tiers": [
        "5% chance",
        "10% chance",
        "15% chance",
        "20% chance",
        "25% chance",
        "30% chance"
      ],
      "tierText": "{t} to enhance critical hits with primary weapons",
      "why": "The chance to upgrade a critical hit to the next tier is applied to the damage model (weapon pieces only)."
    }
  }
};
