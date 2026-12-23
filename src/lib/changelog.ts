export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  summary: string;
  changes: string[];
}

/* Version codes are local date + 24-hour time: DDMMYYHHmm. */
export const APP_VERSION = '2212262046';

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2212262046',
    date: '22 Dec 2026 · 20:46',
    title: 'Endless enemies with persistent stacks, 12 finalists, optional enemy shield gate/recharge, sensitivity guard',
    summary: 'The deterministic ranking now fights endless respawning enemies and keeps every player stack between kills like the game does; more finalists reach it, an optional switch adds the wiki shield gate and recharge, and a sensitivity test guards the ranking against drifting from fightSim.',
    changes: [
      'Persistent stacks across enemies: engageDiscrete() now runs a sustained multi-kill sequence (up to 40 kills or 600 s), resets target statuses/shields/health on respawn, keeps ALL player stacks between kills (Galvanized mods, kill-stack arcanes, Cascadia Flare, Frostbite/Blight, Voltage, Crux, Chipflip, Sharpshot, Duplicate, Plated Round), discards the first 5 kills as ramp-up and scores by mean time between kills. engageDiscreteOnce() remains for single-target diagnostics and exact timing tests.',
      'More finalists through the accurate ranking: raised from 4 to 12 candidates (16 in thorough mode). Benchmarked on five real builds: total optimizer time 13.08 s → 13.22 s and a changed winner for Strun Wraith vs level-60 Corpus with shields (Primed Chilling Grasp + Primed Tactical Pump: 157.7 simulated kills in 60 s vs 128.8 for the old 4-finalist pick).',
      'Sensitivity test: src/engines/engineSensitivity.test.ts compares the deterministic ranking rate with the mean inter-kill rate of fightSim on Strun Wraith, Lex Prime + Secondary Enervate, Soma Prime, Skana and a shielded Corpus stress case. Measured ratios are ~1.14–1.36× (random overkill/proc clumping makes fightSim slightly slower) and ~1.76× in the shielded stress case; the guard also checks both engines rank two Soma Prime variants the same way and both slow down when the shield switch is on.',
      'Optional enemy shield gate & recharge (off by default, URL sg=1): wiki Shield#Shield Gating (0.1 s gate, only 5% of direct damage leaks to health, weak-point hits and Toxin bypass it, DoTs ignore it) and enemy shield regeneration (delay up to 3 s, breaking counts as 200% damage, level-scaled accelerating rate with a jump after level 80, blocked by Magnetic). Unpublished numeric constants (1 s minimum delay, base rate 4% + 0.05%/level up to 80 + 0.15%/level above, +25%/s acceleration capped at 3×) are explicit approximations isolated in src/engines/shield.ts. Implemented in the analytic model, deterministic ranking and fightSim, with a new Toggle in the Enemy section and trace support.',
      'Armor caps verified in all engines: global 2700 cap and optional per-unit Armor cap field (URL cc, e.g. Butcher 360) applied before Corrosive/Heat stripping; added tests. Docs (/info, README, docs/model.md, AGENTS.md, todo.md) now list what is intentionally not touched yet: external stacks/Heat inheritance, partial Plated Round reloads, external conditional arcanes, stationary continuous search values, fractional expected procs/Enervate cycle average, enemy abilities/area/punch-through/ammo, Archguns, remaining Incarnon and heavy melee.',
      'Tests: 144 Vitest (added 12: engineSensitivity 7, shieldMechanics 4, discrete persistent-stack coverage) and 80 E2E. Version 2212262046. Backup before this round: branch backup/pre-consistency-2212262031 and tag backup-2212262031 (ZIP warframe-autobuild-backup-2212262031.zip).',
    ],
  },
  {
    version: '2212262014',
    date: '22 Dec 2026 · 20:14',
    title: 'Unified event engine, dynamic arcane and status timers, detailed fight timeline',
    summary: 'The ranking and fight simulation now share one event engine with real stack timers, wiki status rules, corrected proc damage, a detailed Fight/Statuses/Buffs timeline chart, and all 27 remaining pistol mods verified.',
    changes: [
      'Shared engine: added src/engines/combat.ts for both the deterministic discrete ranking (engageDiscrete) and the stochastic shot-by-shot simulation (fightSim). It shares shot/reload timing, per-pellet procs, status stacks, damage packets, Overguard/Shield/Health transitions and dynamic buffs. Fixed double multipliers in the old simulation and changed it to track exact damage dealt to each layer.',
      'Dynamic mods and arcanes: real per-shot stacks/timers for Galvanized Shot/Aptitude/Savvy, Chamber/Hell/Diffusion, Crosshairs/Scope, Steel and Elementalist; Cascadia Flare (additive with base damage mods, one stack per shot, 10 s shared timer); Primary Frostbite/Blight (12 s, 40 stacks, crit damage + multishot); Conjunction Voltage (12 s, 40 stacks, reload + multishot); Primary Crux (weak-point hits, 10 s, status chance + ammo efficiency); Shotgun Chipflip; Longbow Sharpshot; Melee Duplicate; Primary Plated Round; and real Enervate stacks/reset in the simulation.',
      'Status and damage rules checked on the wiki: Heat procs merge into one refreshable combined DoT with a 2 s armor-strip ramp; Cold freezes 3 s at 10 stacks and leaves 3 stacks; Blast detonates after its fuse and all 10 stacks at once; Magnetic boosts Shield/Overguard and triggers its 3%-per-stack Electricity discharge on break; DoT tick counts use floor(6 × status duration); faction bonuses double-dip DoTs; Slash/Blast ignore elemental/type proc bonuses; Flare and Plated Round apply as additive base damage.',
      'Fight chart and panel: representative run #1 now has Fight (enemy layers + effective damage/s), Statuses and Buffs views with kill markers and reload bands, plus cards for effective DPS, crit rate, reloads and first-kill TTK; stacks reached during simulation show all tracked dynamic buffs.',
      'Pistol data: all 27 formerly unverified pistol mods checked against the wiki and marked verified (0 unverified mods remain). Embedded Catalyzer is now modeled as a conditional +90% status chance for 9 s after ability cast; Tome mods, thrown restrictions, Exilus effects, Synth Charge, Fulmination and ammo mutations are documented with their real max-rank values and disabled reasons. Parity fixture regenerated for the corrected formulas; tests now include 132 Vitest tests and 78 E2E.',
      'Version 2212262014. Backup of the previous version: branch backup/pre-discrete-audit-2212261944 and tag backup-2212261944 (ZIP warframe-autobuild-backup-2212261944.zip).',
    ],
  },
  {
    version: '2212260920',
    date: '22 Dec 2026 · 09:20',
    title: 'Fastest kill ranks with a discrete-event fight model; Crit and Status goals removed',
    summary: 'The top candidates are re-ranked on a deterministic shot-by-shot event clock covering statuses, DoTs, ticks, exact death and kill-stack cycles, and the Build page keeps only the Fastest kill goal.',
    changes: [
      'Discrete model: engageDiscrete() now runs a deterministic event simulation with real shot intervals (first shot at t = 0, next every 1/rate, reload after the rounded magazine), fractional multishot per pellet, expected procs per shot with status >100%, forced/conversion/Encumber/Cryogenic/Scourge, individual status stack caps and timers (Viral, Corrosive, Cold, Puncture, Magnetic, Tau, Gas, Blast, etc.), DoT ticks at the wiki times (Slash/Heat/Toxin at +1..+N s, Electricity/Gas at 0..+N-1 s), Blast after its fuse and death at the exact shot or tick. Kill-stack arcanes loop discrete fights (Secondary Deadhead keeps its Weak Point Markov cycle) instead of falling back to the continuous model.',
      'Wiki corrections: DoT tick count is floor(6 × Status Duration) and Status Duration now also lengthens Electricity, Radiation and Blast fuse; Blast detonation follows its fuse. New tests cover tick timing, tick rounding, Blast fuse, Viral expiry, >100% expected procs and the discrete kill-stack loop.',
      'Goals: Crit focus and Status focus were removed; only Fastest kill remains. Old URLs with goal=crit or goal=status fall back to dps. The goal selector was removed from the Build page and scoreOf() always scores kill rate/DPS.',
      'UI and docs: /info and How the simulation works describe the discrete-event ranking and its limits (fractional expected procs, Heat stacks not refreshing each other, the Cold full-freeze approximation, immediate Heat armor strip, and expected/static values for Flare, Frostbite/Blight, Voltage, Crux, Chipflip, Enervate, Plated Round, Overcharge, Bulwark, Vendetta, Fractalized Reset, Exposure, Retaliation, Longbow Sharpshot and Secondary Duplicate).',
      'Tests: Vitest now 123 tests in 12 files; E2E 78 (Playwright chromium + mobile). Version 2212260920.',
    ],
  },
  {
    version: '2212260851',
    date: '22 Dec 2026 · 08:51',
    title: 'Faster-kill search upgraded: beam search, pair moves, cache and discrete shots',
    summary: 'The build optimiser now explores all single mods and compatible pairs before keeping a beam per slot, polishes with two-slot moves, memoises scores, ranks finalists with real shot timings, and uses the wiki square-root enemy armor formula.',
    changes: [
      'Search: replaced the greedy elemental prefilter with a global beam over the whole eligible library. All single mods and all compatible pairs are evaluated first, the beam keeps 20 partial builds per slot (48 in thorough mode), 32 finalists (80 thorough) are re-scored with the accurate continuous model, and every slot is filled even if one mod alone does not improve the score.',
      'Polish: the top 10 finalists get up to 4 rounds of single-mod swaps; the best one then tries two-slot refills with a width-2 beam (up to 2 rounds) followed by another single-swap pass. Evaluations are memoised per mod set for coarse, fine and discrete scoring. Forced/Riven conflicts are excluded before the search.',
      'Discrete shot ranking: the 4 best continuous candidates are ranked with engageDiscrete(): first shot at t = 0, real 1/rate interval, reload gap after the rounded magazine and direct damage only on shot times; statuses/DoTs remain the expected analytic model. The chart still uses the stochastic fightSim.',
      'Wiki correction: enemy damage reduction is 90% × √(armor / 2700) up to 2700 armor (Armor page), not the previous linear approximation. Updated sim.ts/enemy.ts, model notes, parity fixture and sample values. E2E examples are now Strun Wraith 79,005 effective DPS (432% Incarnon status) and Lex Prime with Secondary Enervate 21,023.',
      'Tests: added discrete TTK and optimizer tests (116 Vitest, 78 E2E). Verified with npm run verify and deployed live. Backup branch backup/pre-optimizer-2112261610 and tag backup-2112261610 keep the previous version.',
    ],
  },
  {
    version: '2112261610',
    date: '21 Dec 2026 · 16:10',
    title: 'Enemy faction stats restricted to each faction',
    summary: 'Every faction now only allows the base stats its units can have, checked against the wiki enemy database, and the build page disables impossible fields.',
    changes: [
      'Grineer, Kuva Grineer, Scaldra, Infested, Infested Deimos, Fornax Drowners, The Murmur and Sump Dazannah can no longer have shields. The shield field is disabled at 0 and URL/state values are clamped automatically.',
      'Corpus, Corpus Amalgam, Orokin (Corrupted), Sentient, Techrot and Neutralyst keep shields. Armor stays available where some units carry it, with the exceptions listed in each faction hint (Corpus Bursas/Hyenas/Jackal/dropships/Orb Vallis robots, Infested Juggernauts/Hemocytes, Rogue Necramechs/Elementa, Techrot Scaart/Ramsled/H-09, etc.).',
      'Added shield, armor and statNote fields to every faction in enemies.json, faction normalization when reading URLs, changing faction or evaluating the enemy, disabled input styling, and updated model notes. Added 4 unit tests and an E2E check for faction field restrictions.',
    ],
  },
  {
    version: '2112261519',
    date: '21 Dec 2026 · 15:19',
    title: 'Melee mod tree added and verified against the wiki',
    summary: 'Every non-PvP mod from the Melee Mods list is now in the melee library with its max-rank values checked against the wiki, plus the Sacrificial and Gladiator set bonuses and Condition Overload.',
    changes: [
      'Checked the Melee Mods list: 115 unique mods, 11 PvP/Conclave-exclusive mods left out, and 104 non-PvP mods stored in the melee library (10 already there and checked again, 94 new), alongside Sensate Strike and Caustic Span from Update 45. The melee library holds 106 mods: 64 modeled and 42 disabled with their reason.',
      'Stored the current wiki values, including the Update 45 physical changes (Auger Strike, Buzz Kill, Collision Force, Heavy Trauma/Primed, Jagged Edge, Rending Strike, Sundering Strike and Amar’s Contempt). Added direct damage, critical, status, attack speed, elemental, physical, faction (Smite/Primed Smite), status damage/duration and Condition Overload fields, plus class restrictions, Exilus choices and normal/Primed/Sacrificial/Galvanized exclusions.',
      'Added melee sets Amar, Boreal, Nira, Gladiator, Sacrificial, Motus, Proton, Strain and Tek. Sacrificial Pressure and Steel gain 25% and +41.3% Sentient damage each when both are equipped; the Gladiator set grants +110% critical chance per piece at 12x combo while conditional mods are on.',
      'Conditional melee mods (Berserker Fury, Blood Rush, Weeping Wounds, Gladiator set, Galvanized Steel/Elementalist, Condition Overload, Enduring Affliction, Proton Snap, Strain Infection) are counted active or at full stacks/12x combo with Count conditional mods. Heavy attack, slam, slide, finisher, glaive throw/bounce, range, blocking, combo duration, Tennokai and utility mods stay disabled with notes.',
      'Added 9 unit tests for the melee library, restrictions and mechanics, and an E2E check for the library, Exilus choices, disabled mods and the Sacrificial set. Updated /info, model notes, README, AGENTS, todo and docs/melee-mods.md.',
    ],
  },
  {
    version: '2112260916',
    date: '21 Dec 2026 · 09:16',
    title: 'Incarnon Genesis fixed for crit and added for all four Strun variants',
    summary: 'Strun, Mk1-Strun, Strun Wraith and Strun Prime now use their own verified Strun Incarnon Genesis values, and EVO4 base critical chance applies to both the Normal and Incarnon forms.',
    changes: [
      'Compared the Strun Incarnon Genesis table one column at a time against the wiki for Strun, Mk1-Strun, Strun Wraith and Strun Prime. Each variant now stores its own EVO2 flat damage per pellet, Blazing Barrel multishot, Rapid Reinforcement reload, Elemental Balance status, Commodore’s Fortune crit and Brutal Edge values.',
      'Fixed EVO4 modeling: Commodore’s Fortune and Brutal Edge base critical chance now apply to the Normal form and the Incarnon form (including the AoE row), instead of only to the Normal Attack. Base status chance still applies to the Normal form and the Incarnon status chance to Incarnon Form.',
      'EVO2 flat damage is per pellet and raises the base damage before mods; Blazing Barrel is counted at 5 stacks (+0.25 pellets), EVO3 Rapid Reinforcement adds +60% reload speed additively to Normal-form reload mods, and EVO2 is not applied to the Incarnon Form AoE row (still documented as not modeled).',
      'Added unit tests for all four variants and the corrected Incarnon crit behavior, plus an E2E check for the Strun and Strun Prime evolution panels. Updated the model notes, README, AGENTS and todo.',
    ],
  },
  {
    version: '2112260753',
    date: '21 Dec 2026 · 07:53',
    title: 'Primary mod tree added and verified against the wiki',
    summary: 'Every non-PvP mod from the Primary, Rifle, Shotgun, Sniper, Bow and Assault Rifle lists is now in the library, with values checked one page at a time.',
    changes: [
      'Checked the six wiki lists: 207 unique mods, 26 PvP/Conclave-exclusive mods left out, and 181 non-PvP mods stored in the primary libraries (34 already there and checked again, 147 new). The library now holds 109 rifle mods and 91 shotgun mods.',
      'Modeled the damage, faction, elemental, physical, critical, status, multishot, fire rate, reload and magazine effects, including Bane/Cleanse faction mods, Galvanized stacks, bow fire-rate values on Speed Trigger/Shred/Primed Shred/Vile Acceleration/Critical Delay, Cannonade fire-rate locks, Primary Acuity multishot lock, Internal Bleeding and Magnetic Welt procs, and the Exilus slot choices.',
      'Conditional primary mods are counted active or at full stacks while Count conditional mods is on, the same rule the calculator already uses for other conditional mods. The notes explain the assumption on each card.',
      'Utility and Exilus mods are listed with their reason and do not change single-target time to kill. Charged Chamber, Primed Chamber and Spring-Loaded Broadhead stay disabled because they depend on shot position or distance; Target Acquired and Amalgam Daikyu Target Acquired are treated as weak point damage bonuses. PvP-only mods are not in the library.',
      'The Strun Wraith sample build now picks the new shotgun mods and shows 94,449 effective DPS, and its Incarnon form shows 576% status chance. The loading message also stays visible for 350 ms after slow calculations so Simular remains readable.',
      'Model notes, the new docs/primary-mods.md page and the tests cover the full list, restrictions, Exilus options and the new sample values.',
    ],
  },
  {
    version: '2112260722',
    date: '21 Dec 2026 · 07:22',
    title: 'Magazine capacity mods added from the wiki',
    summary: 'Fifteen magazine capacity mods are now verified and active, the magazine rounding is shared by both engines, and Combo Fury is listed as disabled with its reason.',
    changes: [
      'Added the rifle mods Magazine Warp, Primed Magazine Warp, Wildfire, Tainted Mag and Magnetic Capacity, plus the shotgun mods Ammo Stock, Primed Ammo Stock, Atomic Fallout, Shotgun Elementalist and Burdened Magazine. Slip Magazine and Primed Slip Magazine are no longer disabled; Ice Storm and Tainted Clip were already there and are checked again, and Stockpiled Blight covers Kunai and Mk1-Kunai.',
      'Magazine size now rounds to the nearest whole round and the same rounded size drives the sustained DPS and the shot-by-shot simulation. Bows, Epitaph/Epitaph Prime and Incarnon forms ignore magazine capacity bonuses, and negative reload speed makes reloads take longer.',
      'Normal and Primed pairs cannot be equipped together. Tainted Mag only appears where the wiki allows it: rifles, launchers and semi-auto rifles, but not Bows, Crossbows or Sniper Rifles.',
      'Combo Fury is listed under Melee as disabled because it only buffs a secondary weapon for 12 s after a melee kill. Stockpiled Blight models its +200% magazine capacity on Kunai and Mk1-Kunai; its Blight radial effect is not modeled.',
      'The Strun Wraith sample build now picks Primed Ammo Stock and shows 46,895 effective DPS (up from 36,562), while the Lex Prime sample with Secondary Enervate shows 28,107 after the new mod choices. Model notes and the docs page explain the magazine rules.',
    ],
  },
  {
    version: '2112260650',
    date: '21 Dec 2026 · 06:50',
    title: 'Disabled arcanes documented on Model notes',
    summary: 'Model notes now gives each of the five disabled weapon arcanes its own card with the rank 5 wiki effect, the slot and the reason it stays out of the calculation.',
    changes: [
      'The Model notes page has a new Disabled weapon arcanes section. Each card shows the arcane’s slot, its rank 5 effect from the WARFRAME Wiki, a link to its wiki page and why the calculator does not model it.',
      'The five cards cover Primary Darkshot, Primary Debilitate, Primary Compression, Secondary Surge and Secondary Outburst. The page still explains that they appear in red in the arcane selector, cannot be picked and are skipped by Auto arcanes.',
      'Each disabled arcane now stores its rank 5 effect and a short disabled reason in arcanes.json, so the notes page and the selector tooltip come from the same data.',
    ],
  },
  {
    version: '2112260638',
    date: '21 Dec 2026 · 06:38',
    title: 'All weapon arcanes added and verified against the wiki',
    summary: 'The 28 remaining Primary, Longbow, Shotgun and Melee arcanes are now in the arcane selector with their wiki values, notes and controls.',
    changes: [
      'Added the 16 Primary/Longbow/Shotgun arcanes that were missing: Primary Frostbite, Primary Blight, Primary Plated Round, Primary Exhilarate, Primary Obstruct, Primary Crux, Primary Bulwark, Primary Debilitate, Primary Overcharge, Primary Compression, Primary Deadhead, Primary Dexterity, Primary Merciless, Fractalized Reset, Longbow Sharpshot and Shotgun Vendetta; all values were checked against their WARFRAME Wiki pages.',
      'Added the 12 missing Melee arcanes: Melee Afflictions, Melee Doughty, Melee Careen, Melee Assimilation, Melee Animosity, Melee Crescendo, Melee Duplicate, Melee Exposure, Melee Fortification, Melee Influence, Melee Retaliation and Melee Vortex, also verified against the wiki.',
      'Modeled the damage-changing effects: Frostbite and Blight proc stacks with their multishot feedback, Plated Round reload damage, Crux weak-point status/ammo-efficiency stacks, Bulwark armor damage, Overcharge multishot, Deadhead/Merciless kill stacks, Fractalized Reset reload speed, Longbow Sharpshot next-shot damage, Shotgun Vendetta multishot/reload, Doughty crit multiplier, Careen frozen-enemy multiplier, Duplicate tier-1 crit strikes, Exposure Corrosive damage and Retaliation shield/overshield damage.',
      'New arcane slot controls start on and at maximum: Warframe max energy (Primary Overcharge, also Energy above 90%), Warframe armor (Primary Bulwark), Ability cast in last 5 s (Fractalized Reset), Kill within 5 m (Shotgun Vendetta), Ability cast stacks 0–4 (Melee Exposure) and Current shields / overshields (Melee Retaliation). The URL stores only deviations such as wfarmor=1200 or exposure=2.',
      'Primary Debilitate and Primary Compression stay in the selector in red as not modeled, with the reason on hover; the other external-state arcanes (Exhilarate, Obstruct, Dexterity, Afflictions, Assimilation, Animosity, Crescendo, Fortification, Influence, Vortex) are listed as utility and do not change single-target time to kill.',
      'Longbow Sharpshot is restricted to Bows (not crossbows) and Shotgun Vendetta to Shotguns. Model notes now lists every weapon arcane as present, with 0 missing from the app and 5 in the app but not modeled (Primary Darkshot, Primary Debilitate, Primary Compression, Secondary Surge and Secondary Outburst).',
    ],
  },
  {
    version: '2112260600',
    date: '21 Dec 2026 · 06:00',
    title: 'Secondary Kinship starts at 3 buffs for everyone',
    summary: 'Changed course: Secondary Kinship now starts with the wiki example of 3 Active Warframe buffs, and Auto arcanes evaluates it with 3 buffs too.',
    changes: [
      'Secondary Kinship’s Active Warframe buffs field now starts at 3, the example shown on the wiki (+60.12% critical chance). You can still raise or lower it manually between 0 and 99.',
      'Auto arcanes evaluates Secondary Kinship with 3 buffs, matching the default; the other conditional arcane switches still start enabled.',
      'The URL stores only deviations from the defaults: buffs=N when different from 3, and overcharge=0 / accuracy=0 / akimbo=0 / dauntless=0 / scourge=0 when switched off.',
    ],
  },
  {
    version: '2112260545',
    date: '21 Dec 2026 · 05:45',
    title: 'Secondary Kinship buffs off for Auto arcanes',
    summary: 'Active Warframe buffs now start at 0 and Auto arcanes evaluates Secondary Kinship with 0 buffs, while manual use still lets you set the count.',
    changes: [
      'Secondary Kinship’s Active Warframe buffs field now starts at 0 because Warframe buffs are very conditional. You can still select Kinship manually and raise the count up to 99.',
      'Auto arcanes evaluates Secondary Kinship with 0 buffs so it does not assume Warframe buffs when searching for the best arcane; the other conditional arcane switches still start enabled.',
      'The URL stores only deviations from the defaults: buffs=N when above 0, and overcharge=0 / accuracy=0 / akimbo=0 / dauntless=0 / scourge=0 when switched off.',
    ],
  },
  {
    version: '2112260524',
    date: '21 Dec 2026 · 05:24',
    title: 'Arcane conditions start on and at max',
    summary: 'Every conditional arcane now starts enabled and numeric conditions start at their maximum, so Auto arcanes searches them too.',
    changes: [
      'All conditional arcane switches start on: Overshields active (Cascadia Overcharge), Roll buff active (Cascadia Accuracy), Sliding / aim gliding (Akimbo Slip Shot), Overguard available (Secondary Dauntless) and Combo below 6× (Melee Scourge).',
      'Secondary Kinship starts with Active Warframe buffs at the field maximum (99), so Auto arcanes evaluates every conditional arcane at its best case instead of with its condition turned off.',
      'The URL only stores deviations from the new defaults (for example overcharge=0 or buffs=5); old URLs with explicit =1 still work and missing settings now mean on/max.',
    ],
  },
  {
    version: '2112260503',
    date: '21 Dec 2026 · 05:03',
    title: 'More accurate Secondary arcanes and searchable dropdowns',
    summary: 'Conditional arcanes now have switches in the arcane slot, several Secondary mechanics were tightened, and every dropdown is a searchable combobox with red disabled entries.',
    changes: [
      'Conditional weapon arcanes have controls inside the arcane slot and start off/0: Overshields active (Cascadia Overcharge), Roll buff active (Cascadia Accuracy), Sliding / aim gliding (Akimbo Slip Shot), Active Warframe buffs (Secondary Kinship), Overguard available (Secondary Dauntless) and Combo below 6× (Melee Scourge). Each setting is saved in the URL.',
      'Secondary Encumber now uses the exact per-shot chance for status chance above 100% (floor guaranteed procs plus the fractional proc per pellet) and fractional multishot; the simulation rolls from the status procs actually applied, including forced procs.',
      'Secondary Cryogenic uses a compound-Poisson batch arrival of 3 Cold stacks (10-stack cap and 6 s expiry) in the analytic engine; Secondary Shiver now applies the wiki-listed multiplicative exceptions (Cyanex, Catchmoon, Epitaph/Prime, Seer/Kuva Seer, Sepulcrum, Tenet Spirex).',
      'Shotgun Chipflip tracks both 5 s buffs with real timers in the shot-by-shot simulation and uses the exact stationary shot uptime analytically. Secondary Enervate groups multishot pellets from one shot as one hit, shares pre-shot stacks across them and caps activations at 30/s in simulation.',
      'Every dropdown in the app now uses the searchable combobox style of the forced-mod pickers. Disabled arcanes and mods stay visible in red in dropdowns and lists, with the reason shown on hover, and cannot be selected.',
    ],
  },
  {
    version: '2112260431',
    date: '21 Dec 2026 · 04:31',
    title: 'Secondary Outburst disabled',
    summary: 'Secondary Outburst no longer changes the numbers: assuming a 12x combo on every swap was unrealistic.',
    changes: [
      'Secondary Outburst stays in the arcane selector and in the wiki data, but it is left out of the calculation with a clear not-modeled note. The simulator cannot know melee combo or swap timing, so assuming 12x combo on every swap was unrealistic.',
      'Auto arcanes never picks an unmodeled arcane. Model notes now lists Secondary Outburst under Arcanes left out alongside Secondary Surge and Primary Darkshot.',
    ],
  },
  {
    version: '2112260414',
    date: '21 Dec 2026 · 04:14',
    title: 'Secondary Surge disabled',
    summary: 'Secondary Surge no longer changes the numbers: assuming max x8 on every shot was unrealistic.',
    changes: [
      'Secondary Surge stays in the arcane selector and in the wiki data, but it is left out of the calculation with a clear not-modeled note. The simulator cannot know ability cast frequency or current Energy, so assuming the x8 multiplier on every shot was unrealistic.',
      'Auto arcanes never picks an unmodeled arcane. Model notes now lists Secondary Surge under Arcanes left out alongside Primary Darkshot.',
    ],
  },
  {
    version: '2112260353',
    date: '21 Dec 2026 · 03:53',
    title: 'All secondary arcanes added and verified',
    summary: 'Every Secondary weapon arcane is now in the app, with its wiki values checked and its effect modelled.',
    changes: [
      'Added the 12 missing Secondary arcanes: Secondary Encumber, Conjunction Voltage, Secondary Shiver, Secondary Deadhead, Secondary Dexterity, Secondary Outburst, Secondary Kinship, Secondary Surge, Secondary Fortifier, Secondary Irradiate, Secondary Cryogenic and Cascadia Accuracy.',
      'Checked the existing ones against the wiki. Cascadia Overcharge is now additive with critical chance mods, Cascadia Flare uses a shared-timer formula capped at 40 stacks with one stack per shot, Cascadia Empowered applies its flat damage in the shot-by-shot simulation too, and Akimbo Slip Shot is limited to dual-wielded secondaries.',
      'Secondary Dauntless and Secondary Targe are now described and modelled too. Conditional assumptions are shown under each arcane: 3 Warframe buffs for Kinship, 12x combo for Outburst, max x8 on every shot for Surge, and enough Overguard for Dauntless. Dexterity, Irradiate and Targe do not change single-target kill time and say so.',
      'Model notes now lists all Secondary arcanes as present; 28 weapon arcanes (Primary and Melee) are still left to add.',
    ],
  },
  {
    version: '2112260328',
    date: '21 Dec 2026 · 03:28',
    title: 'Clickable wiki links on Model notes',
    summary: 'Every item mentioned on Model notes now links to its WARFRAME Wiki page.',
    changes: [
      'Mods and arcanes that are left out now link to their wiki pages, as do the 40 weapon arcanes not in the app yet.',
      'Weapons, modeled arcanes, sets and factions named in the notes now link to their pages too.',
      'Added stored wiki URLs for the 40 missing weapon arcanes in src/data/wiki.json; the tags show an arrow so they look clickable.',
    ],
  },
  {
    version: '2112260318',
    date: '21 Dec 2026 · 03:18',
    title: 'Wiki links stored for every item',
    summary: 'Every weapon, mod, arcane and faction now keeps its WARFRAME Wiki link, and the app shows those links.',
    changes: [
      'Added a stored wiki URL to all 623 weapons, every mod and set, all weapon arcanes and all enemy factions. The script scripts/add-wiki-links.mjs can fill them again after a data refresh.',
      'Weapon pages now have a Wiki button and row. Build slots, the mod library, arcanes, mod sets and the enemy faction also link to their wiki pages.',
      'Shared pages used by the calculator (Damage, Status Effect, Factions, Enemy Level Scaling, Steel Path, Eximus, Arcanes, Augments, Incarnon Genesis, Rivens, Kinbound Set and Update 45) are stored in src/data/wiki.json and listed on Model notes.',
    ],
  },
  {
    version: '2112260259',
    date: '21 Dec 2026 · 02:59',
    title: 'Kinbound set stats shown correctly',
    summary: 'The two Kinbound mods now show the values the set bonus actually gives them.',
    changes: [
      'When both Kinbound Hornet Strike and Kinbound Gunslinger are in the build, they now read +275% damage and +165% fire rate, with ×1.70 damage to Sentients on each.',
      'With only one of them equipped they still show their base +220% damage or +132% fire rate and ×1.33 to Sentients.',
      'The calculation was already using the 2-piece bonus. Only the effect text under each mod was showing the base values; the mod library now uses the same display.',
    ],
  },
  {
    version: '2112260250',
    date: '21 Dec 2026 · 02:50',
    title: 'Forced mods fixed and easier to search',
    summary: 'Forced mods no longer vanish or duplicate, and each slot now has a search box.',
    changes: [
      'Turning Force mods off and pressing Simular no longer turns it back on, and changing your setup no longer brings back an old forced-mod list.',
      'All 8 forced mods stay in the build. With a Riven active, 7 forced mods fit because the Riven takes one of the 8 slots. The autobuild no longer adds extra mods or hides slots when every slot is forced.',
      'The autobuild can no longer pick a forced mod a second time, and the same mod cannot be chosen in two forced slots.',
      'Each forced-mod slot is now a search box. Type part of a name like Primed or Acuity to filter the list; click an option or use the arrow keys and Enter. The clear button empties the slot.',
    ],
  },
  {
    version: '2112260214',
    date: '21 Dec 2026 · 02:14',
    title: 'Simular button loading feedback',
    summary: 'The Simular button now shows when it is working instead of just turning grey.',
    changes: [
      'Pressing Simular now changes the button label to Cargando... and disables it while the build is being calculated.',
      'The loading message stays visible for a moment even when the calculation is instant, so it does not just flash.',
      'When the result is ready, the button returns to its normal colour and says Simular again.',
    ],
  },
  {
    version: '2112260159',
    date: '21 Dec 2026 · 01:59',
    title: 'Vesper 77 laser sight and Leaded Gas',
    summary: 'Vesper 77 now gets its aiming crit bonus, and its exclusive Leaded Gas augment works in the autobuild.',
    changes: [
      'Vesper 77 now gets +40% Critical Damage while aiming. It adds to crit damage mods like Target Cracker instead of multiplying them, and follows the Count conditional mods switch.',
      'Added Leaded Gas to the Vesper 77 mod list. On a weak point hit it gives +300% Gas damage and +300% Status Chance for 6 seconds. The calculator counts it as active whenever Weak point hits is above 0% and conditional mods are on, and its Gas bonus also raises Gas status damage.',
      'The 6-second refresh timer is treated as full uptime. Other weapon passives still are not modeled.',
    ],
  },
  {
    version: '2112260129',
    date: '21 Dec 2026 · 01:29',
    title: 'Missing arcanes list on Model notes',
    summary: 'Model notes now shows which weapon arcanes are still missing from the app.',
    changes: [
      'Checked the wiki’s full Arcane Enhancement page. The Model notes page now lists the 40 weapon arcanes that are not in the app yet, grouped by slot.',
      'All five weapon arcanes from Update 45 are already in the app. Shotgun Chipflip and Melee Scourge are modeled; Secondary Dauntless, Primary Darkshot and Secondary Targe are listed as not modeled.',
    ],
  },
  {
    version: '2112260105',
    date: '21 Dec 2026 · 01:05',
    title: 'Attack mode waits for Simular, plus a changelog',
    summary: 'A small fix and a new page. Switching attack modes no longer starts a calculation on its own.',
    changes: [
      'Changing the attack mode now clears the old result and waits for you to press Simular, just like every other control.',
      'Added this Changelog page. Open it from the history icon next to the info icon in the header, or from the footer link.',
      'The current version now shows in the footer. Codes use local date and 24-hour time (DDMMYYHHmm): 2112261259 means 21 December 2026 at 12:59.',
    ],
  },
  {
    version: '2112260044',
    date: '21 Dec 2026 · 00:44',
    title: 'Model notes page',
    summary: 'A new page explains what the calculator covers and where it makes a guess.',
    changes: [
      'The info icon in the header opens Model notes. It lists the arcanes and mods the autobuild skips, the weapon effects that are not in the math, and the places where results are approximate.',
      'The lists of missing mods and arcanes are built from the same data the autobuild uses, so they stay in step when the library changes.',
      'Added a Model notes link in the footer as well.',
    ],
  },
  {
    version: '2112260024',
    date: '21 Dec 2026 · 00:24',
    title: 'Site published on GitHub Pages',
    summary: 'The calculator now has a public home at enddox.github.io.',
    changes: [
      'Published the production build to GitHub Pages with a 404 fallback, so deep links and page refreshes work.',
      'Old .html links redirect inside the app and keep their query string. This also stops /weapons from colliding with weapons.html on GitHub Pages.',
      'The build now writes 404.html and .nojekyll for Pages.',
    ],
  },
  {
    version: '2112260014',
    date: '21 Dec 2026 · 00:14',
    title: 'Update 45: Tau',
    summary: 'Tau arrives in the arsenal, along with the mods, arcanes and enemies that came with it.',
    changes: [
      'Added Tau, Bind, Marrow and Rend damage. Tau status gives +10% status chance vulnerability per stack, up to 10 stacks, with each stack lasting 8 seconds.',
      'Tau mods can combine with a modded physical type the weapon already has. Impact makes Bind, Puncture makes Marrow and Slash makes Rend.',
      'Added the Update 45 mods, including Sensate, Caustic, Kinbound, Focus Fire, Overkill and Crack Shot, plus the IPS mod rework and the Kinbound set.',
      'Shotgun Chipflip and Melee Scourge work as arcanes. Secondary Dauntless, Primary Darkshot and Secondary Targe are listed but not modeled yet, along with Exploitation, Death Sender, Final Mercy and Point Attraction.',
      'Added Fornax Drowners and Sump Dazannah as enemy factions. Haalvu now uses its real pure-Tau damage instead of falling back to Impact.',
    ],
  },
  {
    version: '2012261811',
    date: '20 Dec 2026 · 18:11',
    title: 'Home page cleanup',
    summary: 'Removed a block that did not belong on a weapon tool.',
    changes: [
      'Took out the “Designed with the Laws of UX” section and its footer link.',
      'The tools section is now called Arsenal tools.',
    ],
  },
  {
    version: '2012261755',
    date: '20 Dec 2026 · 17:55',
    title: 'New Warframe look',
    summary: 'The whole app now follows the official warframe.com style, with one dark theme.',
    changes: [
      'Rebuilt the header, hero, cards, panels, tables and footer around the Warframe palette: near-black backgrounds, red accents, Prime gold and cyan.',
      'Added Roboto and Imbue, local textures and logo files, and a matching favicon.',
      'Removed the light/dark toggle and the old theme code. The site stays dark only.',
    ],
  },
  {
    version: '2012261734',
    date: '20 Dec 2026 · 17:34',
    title: 'Fresh weapon data',
    summary: 'Weapons were re-exported from the WARFRAME Wiki.',
    changes: [
      'Updated the catalogue with the latest primaries, secondaries and melee weapons, including Rauta Prime, Vondar, Corecracker, Dabormu, Rain & Shine and Vitrica Prime.',
      'Added new attack rows and fixed changed stats for Artemis Bow, Lanka, Opticor and others. Counts are now 202 primaries, 157 secondaries and 264 melee weapons.',
    ],
  },
  {
    version: '2012261714',
    date: '20 Dec 2026 · 17:14',
    title: 'React rewrite',
    summary: 'The old vanilla app became a React app with the same calculators.',
    changes: [
      'Moved the four pages to React 19, TypeScript, Vite, Tailwind and React Router. The routes are /, /weapons, /detail and /build.',
      'Kept the engine rules and added Vitest parity tests plus Playwright and axe checks.',
      'Old links with query strings keep working.',
    ],
  },
];
