/* Max-rank standard mod values used by the Mod Autobuild page.
   Values are fractions: 1.65 = +165%.
   verified: true  -> checked against wiki.warframe.com when this file was written.
   verified: false -> not re-checked; may be outdated after game updates.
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
          "type": "elem"
        },
        {
          "name": "Cryo Rounds",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Infected Clip",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Stormbringer",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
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
          "type": "elem"
        },
        {
          "name": "Scattering Inferno",
          "elem": 0.6,
          "sc": 0.6,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Frigid Blast",
          "elem": 0.6,
          "sc": 0.6,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Shell Shock",
          "elem": 0.6,
          "sc": 0.6,
          "verified": false,
          "type": "elem"
        }
      ]
    },
    "pistol": {
      "label": "Pistol mods (secondary)",
      "mods": [
        {
          "name": "Hornet Strike",
          "dmg": 2.2,
          "verified": true
        },
        {
          "name": "Barrel Diffusion",
          "ms": 1.2,
          "verified": false
        },
        {
          "name": "Pistol Gambit",
          "cc": 1.2,
          "verified": true
        },
        {
          "name": "Creeping Bullseye",
          "cc": 2,
          "fr": -0.2,
          "excludes": ["Pistol Gambit"],
          "verified": true
        },
        {
          "name": "Target Cracker",
          "cd": 0.6,
          "verified": true
        },
        {
          "name": "Gunslinger",
          "fr": 0.72,
          "verified": true
        },
        {
          "name": "Pistol Pestilence",
          "sc": 0.9,
          "verified": false
        },
        {
          "name": "Heated Charge",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Deep Freeze",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Convulsion",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Pathogen Rounds",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Accelerated Isotope",
          "elem": 0.6,
          "fr": 0.4,
          "verified": false,
          "type": "elem"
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
          "type": "elem"
        },
        {
          "name": "Molten Impact",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "North Wind",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Shocking Touch",
          "elem": 0.9,
          "verified": false,
          "type": "elem"
        },
        {
          "name": "Virulent Scourge",
          "elem": 0.6,
          "sc": 0.6,
          "verified": true,
          "type": "elem"
        }
      ]
    }
  }
};
