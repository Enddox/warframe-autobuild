/* Max-rank standard mod values used by the Mod Autobuild page.
   Values are fractions: 1.65 = +165%.
   verified: true  -> checked against wiki.warframe.com when this file was written.
   verified: false -> not re-checked; may be outdated after game updates.
   Conditional mods (on headshot, on kill, while aiming...) are counted as if their condition were always true,
   but only their headline value; stacking on-kill bonuses are not added.
   category: free text shown in the mod library table.
   Conditional mods are modelled as if their condition is always true, at full stacks.
   dmgPerStatus: damage bonus per status type affecting the target (already multiplied by stacks).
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
        }
      ]
    },
    "shotgun": {
      "label": "Shotgun mods (primary)",
      "mods": [
        {
          "name": "Point Blank",
          "dmg": 0.9,
          "verified": false
        },
        {
          "name": "Hell’s Chamber",
          "ms": 0.9,
          "verified": false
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
          "verified": false,
          "type": "elem",
          "element": "Heat"
        },
        {
          "name": "Frigid Blast",
          "elem": 0.6,
          "sc": 0.6,
          "verified": false,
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
          "note": "Set mod; set bonus not modelled.",
          "verified": true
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
          "note": "Semi-auto only; fire rate cannot be modified (lock not enforced by autobuild). +1.5 punch through not modelled.",
          "verified": true
        },
        {
          "name": "Bore",
          "category": "Damage · Physical",
          "puncture": 1.2,
          "verified": false
        },
        {
          "name": "Carnis Stinger",
          "category": "Damage · Physical",
          "slash": 0.9,
          "sc": 0.6,
          "note": "Set mod; set bonus not modelled.",
          "verified": true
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
          "note": "Set mod; set bonus not modelled.",
          "verified": true
        },
        {
          "name": "Maim",
          "category": "Damage · Physical",
          "slash": 1.2,
          "verified": false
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
          "verified": false
        },
        {
          "name": "Saxum Spittle",
          "category": "Damage · Physical",
          "impact": 0.9,
          "sc": 0.6,
          "note": "Set mod; set bonus not modelled.",
          "verified": true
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
          "note": "+60% Magnetic damage, +40% critical damage (rank 3 máx.). Daño crítico y bonificación elemental modelados; la interacción de un elemento combinado directo depende de las reglas de combinación del motor.",
          "verified": true
        },
        {
          "name": "Accelerated Isotope",
          "category": "Damage · Elemental",
          "elem": 0.6,
          "element": "Radiation",
          "fr": 0.4,
          "type": "elem",
          "note": "+60% Radiation damage, +40% fire rate (rank 3 máx.). Daño elemental y cadencia modelados; interacción de elemento combinado directo depende de las reglas de combinación del motor.",
          "verified": true
        },
        {
          "name": "Expel Corpus",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Primed Expel Corpus",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Expel Orokin",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Primed Expel Orokin",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Expel Grineer",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Primed Expel Grineer",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Expel Infested",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Primed Expel Infested",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
        },
        {
          "name": "Expel The Murmur",
          "category": "Damage · Faction",
          "modeled": false,
          "note": "Conditional: bonus damage against one faction. Value not verified.",
          "verified": false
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
          ]
        },
        {
          "name": "Galvanized Crosshairs",
          "category": "Critical · Chance",
          "cc": 3.2,
          "excludes": [
            "Hydraulic Crosshairs"
          ],
          "note": "Condition counted as always active at full stacks: +120% crit chance (headshot, aiming) plus 5 headshot-kill stacks of +40% (+320% total).",
          "verified": true
        },
        {
          "name": "Pistol Acuity",
          "category": "Critical · Weak Point",
          "modeled": false,
          "note": "+350% weak point damage, +350% weak point critical chance (rank 10). Multishot cannot be modified (constraint not enforced by autobuild). Weak point effects not modelled.",
          "verified": true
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
          "note": "+45% critical damage (rank 5, modelado). +1.2 perforación no modelada.",
          "verified": true
        },
        {
          "name": "Sharpened Bullets",
          "category": "Critical · Multiplier",
          "cd": 0.75,
          "note": "Condition counted as always active: +75% crit damage after a kill while aiming.",
          "verified": true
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
          "modeled": false,
          "note": "Adds status chance and reload speed. Value not verified.",
          "verified": false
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
          "note": "+80% status chance. Kills grant up to 3 stacks (14 s) of +40% direct hit damage per unique status type affecting the target, max +120% per unique status type. Status types estimated from weapon damage types + elemental mods; counted as always active at full stacks.",
          "verified": true
        },
        {
          "name": "Augur Seeker",
          "category": "Status · Duration",
          "modeled": false,
          "note": "Increases status duration. Value not verified.",
          "verified": false
        },
        {
          "name": "Perpetual Agony",
          "category": "Status · Duration",
          "modeled": false,
          "note": "+30% status duration. Duration is not modelled.",
          "verified": true
        },
        {
          "name": "Pistol Elementalist",
          "category": "Status · Damage",
          "sdmg": 0.9,
          "rl": 0.6,
          "note": "+90% status damage, +60% reload speed (rank 5, modelado).",
          "verified": true
        },
        {
          "name": "Hemorrhage",
          "category": "Status · Proc",
          "modeled": false,
          "note": "+35% prob. (rank 5 máx.) de que cada efecto de estado de Impacto genere un proc de Cortante (se duplica si la cadencia de fuego < 2.5). Mecánica condicional/de conversión de procs no modelada por el autobuild.",
          "verified": true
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
          "verified": true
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
          "verified": true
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
          "note": "Reload / utility mod. Value not verified.",
          "verified": false
        },
        {
          "name": "Quickdraw",
          "category": "Reload",
          "rl": 0.48,
          "excludes": [
            "Primed Quickdraw"
          ],
          "note": "+48% reload speed (rank 5 máx., modelado).",
          "verified": true
        },
        {
          "name": "Primed Quickdraw",
          "category": "Reload",
          "rl": 0.88,
          "excludes": [
            "Quickdraw"
          ],
          "note": "+88% reload speed (rank 10 máx., modelado).",
          "verified": true
        },
        {
          "name": "Air Recon",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Energizing Shot",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Hawk Eye",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Reflex Draw",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Spry Sights",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Strafing Slide",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Suppress",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Targeting Subsystem",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Trick Mag",
          "category": "Exilus",
          "modeled": false,
          "note": "Utility (Exilus). No effect on damage. Value not verified.",
          "verified": false
        },
        {
          "name": "Lethal Momentum",
          "category": "Exilus",
          "modeled": false,
          "note": "+40% projectile speed. Utility (Exilus). No effect on damage.",
          "verified": true
        },
        {
          "name": "Pistol Ammo Mutation",
          "category": "Exilus",
          "modeled": false,
          "note": "Converts unused ammo into pistol ammo. No effect on damage.",
          "verified": false
        },
        {
          "name": "Primed Pistol Ammo Mutation",
          "category": "Exilus",
          "modeled": false,
          "note": "Converts unused ammo into pistol ammo. No effect on damage.",
          "verified": false
        },
        {
          "name": "Steady Hands",
          "category": "Exilus",
          "modeled": false,
          "excludes": [
            "Primed Steady Hands"
          ],
          "note": "−60% recoil. Utility (Exilus). No effect on damage.",
          "verified": true
        },
        {
          "name": "Primed Steady Hands",
          "category": "Exilus",
          "modeled": false,
          "excludes": [
            "Steady Hands"
          ],
          "note": "−85% recoil (rank 10). Utility (Exilus). No effect on damage.",
          "verified": true
        },
        {
          "name": "Ruinous Extension",
          "category": "Beam-only",
          "modeled": false,
          "note": "Increases beam range. No effect on damage.",
          "verified": false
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
  }
};
