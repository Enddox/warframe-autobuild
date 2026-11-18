/* Enemy data for the Mod Autobuild target selector.
 *
 * Sources: WARFRAME Wiki, Module:Enemies/data/* (base stats), Enemy Level Scaling (formulas, see enemy.js)
 * and Damage/<faction> pages (damage type modifiers, Update 36+).
 *
 * factions: scaling   = which Enemy Level Scaling curve the faction uses (see enemy.js).
 *           mods      = damage type modifiers as fractions (0.5 = +50%, -0.5 = -50%).
 *           bonus     = faction group that Expel / Primed Expel mods target (Grineer, Corpus, Infested, Orokin, Murmur); omit when unknown.
 *           weakMult  = optional weak point (headshot) damage multiplier; the autobuild assumes 3x when missing (wiki example: Butcher).
 * enemies:  health, shield, armor = base values at baseLevel (armor 0 = unarmored).
 *           armorCap  = optional per-unit armor cap (lower than the global 2700); 0 or missing = no unit cap.
 *           verified  = false when a value was not re-checked on the wiki.
 * To add an enemy, copy one entry and change its numbers. "Custom enemy" in the page lets you try any stats without editing this file.
 */
window.WARFRAME_ENEMIES = {
  "factions": {
    "Grineer": { "bonus": "Grineer", "scaling": "grineer", "mods": { "Impact": 0.5, "Corrosive": 0.5 } },
    "Kuva Grineer": { "bonus": "Grineer", "scaling": "grineer", "mods": { "Impact": 0.5, "Corrosive": 0.5, "Heat": -0.5 } },
    "Scaldra": { "scaling": "scaldra", "mods": { "Impact": 0.5, "Corrosive": 0.5 } },
    "Corpus": { "bonus": "Corpus", "scaling": "corpus", "mods": { "Puncture": 0.5, "Magnetic": 0.5 } },
    "Corpus Amalgam": { "bonus": "Corpus", "scaling": "corpus", "mods": { "Electricity": 0.5, "Magnetic": 0.5, "Blast": -0.5 } },
    "Infested": { "bonus": "Infested", "scaling": "infested", "mods": { "Slash": 0.5, "Heat": 0.5 } },
    "Infested Deimos": { "bonus": "Infested", "scaling": "infested", "mods": { "Blast": 0.5, "Gas": 0.5, "Viral": -0.5 } },
    "Orokin (Corrupted)": { "bonus": "Orokin", "scaling": "corrupted", "mods": { "Puncture": 0.5, "Viral": 0.5, "Radiation": -0.5 } },
    "Sentient": { "scaling": "murmur", "mods": { "Cold": 0.5, "Radiation": 0.5, "Corrosive": -0.5 } },
    "The Murmur": { "bonus": "Murmur", "scaling": "murmur", "mods": { "Electricity": 0.5, "Radiation": 0.5, "Viral": -0.5 } },
    "Techrot": { "scaling": "techrot", "mods": { "Magnetic": 0.5, "Cold": -0.5 } },
    "Neutralyst": { "scaling": "corpus", "mods": {} }
  },
  "enemies": [
    { "name": "Lancer", "faction": "Grineer", "health": 100, "shield": 0, "armor": 100, "baseLevel": 1, "verified": false },
    { "name": "Butcher", "faction": "Grineer", "health": 50, "shield": 0, "armor": 5, "armorCap": 360, "baseLevel": 1, "verified": false, "note": "Base stats from the wiki infobox; the 360 armor cap is the value the project owner reports for the game (not confirmed on the wiki text)." },
    { "name": "Heavy Gunner", "faction": "Grineer", "health": 300, "shield": 0, "armor": 500, "baseLevel": 8, "verified": true },

    { "name": "Scaldra Flayer", "faction": "Scaldra", "health": 50, "shield": 0, "armor": 10, "baseLevel": 1, "verified": true },
    { "name": "Scaldra Jaeger", "faction": "Scaldra", "health": 125, "shield": 0, "armor": 100, "baseLevel": 1, "verified": true },
    { "name": "Scaldra Dedicant", "faction": "Scaldra", "health": 325, "shield": 0, "armor": 500, "baseLevel": 1, "verified": true },

    { "name": "Crewman", "faction": "Corpus", "health": 90, "shield": 120, "armor": 0, "baseLevel": 1, "verified": true },
    { "name": "Detron Crewman", "faction": "Corpus", "health": 90, "shield": 120, "armor": 0, "baseLevel": 1, "verified": true },
    { "name": "Elite Crewman", "faction": "Corpus", "health": 110, "shield": 150, "armor": 0, "baseLevel": 1, "verified": true },
    { "name": "Nullifier Crewman", "faction": "Corpus", "health": 90, "shield": 40, "armor": 0, "baseLevel": 1, "verified": true },
    { "name": "MOA", "faction": "Corpus", "health": 90, "shield": 120, "armor": 0, "baseLevel": 1, "verified": true },
    { "name": "Fusion MOA", "faction": "Corpus", "health": 150, "shield": 150, "armor": 0, "baseLevel": 1, "verified": true },
    { "name": "Corpus Tech", "faction": "Corpus", "health": 700, "shield": 250, "armor": 0, "baseLevel": 15, "verified": true },
    { "name": "Denial Bursa", "faction": "Corpus", "health": 1200, "shield": 700, "armor": 200, "baseLevel": 1, "verified": true },

    { "name": "Amalgam Machinist", "faction": "Corpus Amalgam", "health": 600, "shield": 300, "armor": 0, "baseLevel": 1, "verified": true },
    { "name": "Amalgam Heqet", "faction": "Corpus Amalgam", "health": 500, "shield": 400, "armor": 0, "baseLevel": 1, "verified": true },

    { "name": "Ancient Healer", "faction": "Infested", "health": 400, "shield": 0, "armor": 0, "baseLevel": 1, "verified": true }
  ]
};
