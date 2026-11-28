/* Incarnon Genesis evolutions.
   Only the weapons listed here are modeled. Values checked against the WARFRAME Wiki
   (Strun Incarnon Genesis, 2026-11-27). Fractions: 0.10 = +10%.
   The build page applies base-form bonuses to the Normal Attack and Incarnon-form
   bonuses to the Incarnon Form attacks. Utility perks stay listed but are not scored. */
window.WARFRAME_INCARNON = {
  "source": "https://wiki.warframe.com/w/Strun_Incarnon_Genesis",
  "updated": "2026-11-27",
  "weapons": {
    "Strun Wraith": {
      "genesis": "Strun Incarnon Genesis",
      "evo1": {
        "name": "Incarnon Form",
        "note": "Unlocked when the Genesis is installed. Weakpoint hits charge the gauge; Alt Fire transforms."
      },
      "evo2": [
        {
          "name": "Tenno Targeting",
          "dmgPerPellet": 24,
          "note": "+24 base damage per pellet. With a channeled ability active: +4 punch through (not modeled)."
        },
        {
          "name": "Blazing Barrel",
          "dmgPerPellet": 24,
          "msPerStack": 0.05,
          "maxStacks": 5,
          "note": "+24 base damage per pellet. On firing: +0.05 base multishot, up to 5 stacks, lost on reload. Modeled at 5 stacks (+0.25 multishot)."
        }
      ],
      "evo3": [
        {
          "name": "Rapid Reinforcement",
          "reloadSpeed": 0.6,
          "note": "+60% reload speed; stacks additively with reload mods."
        },
        {
          "name": "Galvanic Reload",
          "note": "Utility: 40% chance to restore a round when hitting a target affected by Electricity (not modeled)."
        },
        {
          "name": "Swift Deliverance",
          "note": "Utility: +30% projectile speed (not modeled)."
        }
      ],
      "evo4": [
        {
          "name": "Elemental Balance",
          "baseStatus": 0.10,
          "incarnonStatus": 1.00,
          "note": "+10% base status chance; +100% status chance for Incarnon Form."
        },
        {
          "name": "Commodore's Fortune",
          "baseCrit": 0.12,
          "note": "+12% base critical chance."
        },
        {
          "name": "Brutal Edge",
          "baseCrit": 0.04,
          "baseStatus": 0.048,
          "incarnonStatus": 0.48,
          "note": "+4% base critical chance and +4.8% base status chance; +48% status chance for Incarnon Form."
        }
      ]
    }
  }
};
