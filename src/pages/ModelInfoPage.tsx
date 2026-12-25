import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ARCANES_DATA, ENEMIES_DATA, MODS_DATA, WIKI_DATA } from '../data';
import { all } from '../lib/catalog';
import { useTitle } from '../lib/useTitle';
import type { Mod } from '../types/warframe';

const FAMILY_ORDER = ['rifle', 'shotgun', 'pistol', 'melee'];
const FAMILY_NAMES: Record<string, string> = { rifle: 'Rifle', shotgun: 'Shotgun', pistol: 'Pistol', melee: 'Melee' };

const MOD_BY_NAME = new Map<string, Mod>();
Object.values(MODS_DATA.families).forEach((family) => {
  family.mods.forEach((m) => { if (!MOD_BY_NAME.has(m.name)) MOD_BY_NAME.set(m.name, m); });
});
const WEAPON_BY_NAME = new Map(all.map((w) => [w.name, w]));
const ARCANE_BY_NAME = new Map(ARCANES_DATA.arcanes.map((a) => [a.name, a]));

const weaponWiki = (name: string) => WEAPON_BY_NAME.get(name)?.wiki;
const modWiki = (name: string) => MOD_BY_NAME.get(name)?.wiki;
const arcaneWiki = (name: string) => ARCANE_BY_NAME.get(name)?.wiki || WIKI_DATA.missingArcanes[name];
const setWiki = (name: string) => MODS_DATA.sets[name]?.wiki;

/* All weapon arcanes from the wiki's Arcane Enhancement page are now stored in arcanes.json. */
export const MISSING_ARCANES: Array<{ group: string; names: string[] }> = [];

function WLink({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return <>{children}</>;
  return <a className="wiki-link" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function TagLink({ name, href, title, disabled }: { name: string; href?: string; title?: string; disabled?: boolean }) {
  const cls = 'info-tag' + (href ? ' info-tag-link' : '') + (disabled ? ' info-tag-disabled' : '');
  if (!href) return <span className={cls} title={title}>{name}</span>;
  return <a className={cls} href={href} target="_blank" rel="noopener noreferrer" title={title || `${name} on WARFRAME Wiki`}>{name} ↗</a>;
}

export function ModelInfoPage() {
  useTitle('Model coverage and limitations · Warframe Autobuild');
  const disabledArcanes = (ARCANES_DATA.arcanes || []).filter((a) => a.modeled === false);
  const activeArcanes = (ARCANES_DATA.arcanes || []).filter((a) => a.modeled !== false);
  const incarnonCount = all.filter((w) => w.incarnon).length;
  const missingMods = FAMILY_ORDER.map((fam) => ({
    fam,
    mods: ((MODS_DATA.families[fam]?.mods || []) as Mod[]).filter((m) => m.modeled === false),
  })).filter((g) => g.mods.length > 0);

  return (
    <div className="wrap info-page">
      <section className="page-head">
        <p className="eyebrow">Model notes</p>
        <h1>What’s modeled and what isn’t</h1>
        <p className="lede">A plain list of the parts of Warframe this calculator handles, the parts it leaves out, and the places where it makes an educated guess.</p>
      </section>

      <div className="info-grid">
        <section className="panel info-panel">
          <h3>Read this first</h3>
          <p>This is a fan-made calculator built on <WLink href={WIKI_DATA.home}>WARFRAME Wiki</WLink> data. It gets the common cases right: weapon damage per hit, criticals, status effects, most mods, set bonuses, damage-changing arcanes, and a single-target fight against a custom enemy.</p>
          <p>It is not a full copy of the game. Some effects need information the simulator does not have, like your Warframe, your Overguard, your combo count or what other enemies are standing nearby. When a build leans on one of the gaps below, treat the result as a rough guide rather than an exact prediction.</p>
        </section>

        <section className="panel info-panel">
          <h3>What is modeled</h3>
          <ul className="info-list">
            <li>Weapon attack stats, criticals, multishot, fire rate, magazine and reload for all {all.length} weapons in the catalogue.</li>
            <li>Damage types, status effects, elemental combinations, and the <WLink href={WIKI_DATA.sources['Update 45: Tau']}>Update 45</WLink> additions: <WLink href={WIKI_DATA.sources['Tau Damage']}>Tau</WLink>, <WLink href={WIKI_DATA.sources['Bind Damage']}>Bind</WLink>, <WLink href={WIKI_DATA.sources['Marrow Damage']}>Marrow</WLink>, <WLink href={WIKI_DATA.sources['Rend Damage']}>Rend</WLink>, Tau Status vulnerability, and Tau combining with modded IPS.</li>
            <li>Mods with real max-rank values, including the primary mod tree, the 27 formerly unverified pistol mods and magazine capacity mods, set bonuses (<WLink href={setWiki('Vigilante')}>Vigilante</WLink> and <WLink href={setWiki('Kinbound')}>Kinbound</WLink>), Exilus utility mods, and the custom <WLink href={WIKI_DATA.sources['Riven Mods']}>Riven</WLink> box. All pistol mods are now checked against the wiki: <WLink href={modWiki('Embedded Catalyzer')}>Embedded Catalyzer</WLink> is modeled as a conditional +90% status chance for 9 s after an ability cast; <WLink href={modWiki('Synth Charge')}>Synth Charge</WLink>, the Tome mods and Exilus utilities are verified and listed as disabled with their real effects and restrictions.</li>
            <li>
              Active weapon arcanes in the selector (46 in total, including 13 utility arcanes that do not change single-target time to kill; the 5 disabled arcanes are documented further down):{' '}
              {activeArcanes.map((a, i) => (
                <Fragment key={a.name}>
                  {i > 0 ? (i === activeArcanes.length - 1 ? ' and ' : ', ') : null}
                  <WLink href={a.wiki}>{a.name}</WLink>
                </Fragment>
              ))}.
            </li>
            <li><WLink href={weaponWiki('Vesper 77')}>Vesper 77</WLink>’s laser sight passive (+40% Critical Damage while aiming, additive with crit damage mods) and its exclusive <WLink href={modWiki('Leaded Gas')}>Leaded Gas</WLink> augment (+300% Gas damage and +300% Status Chance after a weak point hit).</li>
            <li>Incarnon evolutions for <WLink href={weaponWiki('Strun Wraith')}>Strun Wraith</WLink>, and enemy damage weaknesses, resistances, armor, shields and Overguard for a single target.</li>
          </ul>
        </section>

        <section className="panel info-panel wide" id="disabled-arcanes">
          <h3>Disabled weapon arcanes</h3>
          <p>Five weapon arcanes are stored in the app, and you will still find them in the arcane selector. The calculator does not use them. They show up in red in the dropdown, cannot be picked, and Auto arcanes skips them. None of them changes damage, critical hits or status chance.</p>
          <div className="info-disabled-grid">
            {disabledArcanes.map((a) => (
              <article key={a.name} className="info-disabled-card" title={a.note || 'Not modeled'}>
                <header className="info-disabled-head">
                  <h4><WLink href={a.wiki}>{a.name}</WLink></h4>
                  <span className="info-slot-tag">{a.slot}</span>
                </header>
                <dl className="info-disabled-facts">
                  <dt>Rank 5 effect</dt>
                  <dd>{a.effect || a.note || ''}</dd>
                  <dt>Why it is disabled</dt>
                  <dd>{a.disabledReason || 'The simulator does not track the state this arcane needs.'}</dd>
                </dl>
              </article>
            ))}
          </div>
          <p className="info-foot">Effects come from each arcane’s WARFRAME Wiki page at max rank. The full list of what the calculator does use is under <a className="wiki-link" href="#weapon-arcane-coverage">Weapon arcane coverage</a> below.</p>
        </section>

        <section className="panel info-panel wide">
          <h3>Mods left out</h3>
          <p>These mods are listed in the library with their real max-rank stats, but the autobuild skips them. Most are utility or Exilus mods, or need a game state the simulator does not track.</p>
          {missingMods.map((g) => (
            <div key={g.fam} className="info-group">
              <h4 className="info-subhead">{FAMILY_NAMES[g.fam]} <span className="muted">({g.mods.length})</span></h4>
              <div className="info-tags">
                {g.mods.map((m) => <TagLink key={m.name} name={m.name} href={m.wiki} title={`Disabled: not modeled. ${m.note || ''}`.trim()} disabled />)}
              </div>
            </div>
          ))}
          <p className="info-foot"><WLink href={modWiki('Exploitation')}>Exploitation</WLink>, <WLink href={modWiki('Death Sender')}>Death Sender</WLink>, <WLink href={modWiki('Final Mercy')}>Final Mercy</WLink> only work on enemies open to Mercy Kills. <WLink href={modWiki('Point Attraction')}>Point Attraction</WLink> applies Void Bullet Attractor, which redirects shots into a weak point. The rest are utility, Exilus, weapon-specific or ammo mods.</p>
        </section>

        <section className="panel info-panel wide" id="weapon-arcane-coverage">
          <h3>Weapon arcane coverage</h3>
          <p>Every weapon arcane on the wiki’s <WLink href={WIKI_DATA.sources['Arcane Enhancement']}>Arcane Enhancement</WLink> page is now in the app: all 51 Secondary, Primary, Longbow, Shotgun and Melee arcanes are stored in the arcane selector. The {disabledArcanes.length} arcanes that are in the app but not modeled are documented under <a className="wiki-link" href="#disabled-arcanes">Disabled weapon arcanes</a> above, with their rank 5 effect and the reason each one stays out of the math.</p>
          <p>All five weapon arcanes from Update 45 (Tau) are here: <WLink href={arcaneWiki('Shotgun Chipflip')}>Shotgun Chipflip</WLink>, <WLink href={arcaneWiki('Melee Scourge')}>Melee Scourge</WLink>, <WLink href={arcaneWiki('Secondary Dauntless')}>Secondary Dauntless</WLink> and <WLink href={arcaneWiki('Secondary Targe')}>Secondary Targe</WLink> are modeled, while <WLink href={arcaneWiki('Primary Darkshot')}>Primary Darkshot</WLink> is listed under Disabled weapon arcanes. Newly added Primary and Melee arcanes with external conditions have their own controls in the arcane slot (Warframe armor, max energy, kill within 5 m, ability casts, shields/overshields).</p>
          <p className="info-foot">That is 0 weapon arcanes not in the app yet, plus the {disabledArcanes.length} listed above that are in the app but not modeled. Source: WARFRAME Wiki, <WLink href={WIKI_DATA.sources['Arcane Enhancement']}>Arcane Enhancement</WLink>.</p>
        </section>

        <section className="panel info-panel wide">
          <h3>Weapon features not in the math</h3>
          <ul className="info-list">
            <li><strong>Unique weapon traits and passives.</strong> The simulator uses the attack stats: damage, crit, status, multishot, fire rate, magazine, reload and so on. Most special effects on a weapon are not part of the calculation, such as <WLink href={weaponWiki('Dabormu')}>Dabormu</WLink>’s slide orbs applying Tau status, <WLink href={weaponWiki('Vitrica Prime')}>Vitrica Prime</WLink>’s glassing and shattering, <WLink href={weaponWiki('Rauta Prime')}>Rauta Prime</WLink>’s combo gain, <WLink href={weaponWiki('Vondar')}>Vondar</WLink>’s charge and homing shots, <WLink href={weaponWiki('Corecracker')}>Corecracker</WLink>’s kill blasts and <WLink href={weaponWiki('Venato Prime')}>Venato Prime</WLink>’s extra Tau status. The one passive modeled today is <WLink href={weaponWiki('Vesper 77')}>Vesper 77</WLink>’s laser sight, listed above.</li>
            <li><strong>Incarnon Genesis beyond the four Strun variants.</strong> <WLink href={weaponWiki('Strun')}>Strun</WLink>, <WLink href={weaponWiki('Mk1-Strun')}>Mk1-Strun</WLink>, <WLink href={weaponWiki('Strun Wraith')}>Strun Wraith</WLink> and <WLink href={weaponWiki('Strun Prime')}>Strun Prime</WLink> have their EVO2–EVO4 choices modeled. {incarnonCount > 4 ? `The other ${incarnonCount - 4} Incarnon weapons stay` : 'Other Incarnon weapons stay'} at their normal attack stats; charge rules, transformations and the separate Incarnon magazine are not included, and the Incarnon Form AoE row does not receive EVO2 damage or multishot. See <WLink href={WIKI_DATA.sources['Incarnon Genesis']}>Incarnon Genesis</WLink> on the wiki.</li>
            <li><strong>Exalted weapons.</strong> Weapons like <WLink href={weaponWiki('Corecracker')}>Corecracker</WLink> appear with their attack stats, but ability scaling, Warframe mods and the arcane restrictions of Exalted weapons are not handled. Some arcanes cannot go on an Exalted weapon in the game.</li>
            <li><strong>Melee mod tree, combo, heavy attacks and stances.</strong> All 104 non-PvP mods from the wiki’s <WLink href={WIKI_DATA.sources['Melee Mods']}>Melee Mods</WLink> list are stored in the melee library (11 PvP/Conclave-exclusive mods are left out), plus Sensate Strike and Caustic Span from Update 45. Direct melee damage, critical, status, attack speed, elemental, physical, faction, status damage/duration, Condition Overload and the Sacrificial/Gladiator set bonuses are modeled. Conditional melee mods (Blood Rush, Weeping Wounds, Gladiator set, Berserker Fury, Galvanized Steel/Elementalist, Condition Overload, Proton Snap, Enduring Affliction, Strain Infection) are counted active or at full stacks or 12× combo while “Count conditional mods” is on. Heavy attack, slam, slide, finisher, glaive throw/bounce, combo duration, initial combo, range, blocking, Tennokai and utility mods are listed with their reason and do not change single-target time to kill. Combo count itself, heavy attack multipliers, stances and Exilus effects are not simulated. <WLink href={arcaneWiki('Melee Scourge')}>Melee Scourge</WLink> has its own “Combo below 6×” switch in the arcane slot (on by default; turn it off if your combo is 6× or higher) instead of assuming your combo is always below 6×.</li>
            <li><strong>Rivens.</strong> The <WLink href={WIKI_DATA.sources['Riven Mods']}>Riven</WLink> box is a custom mod where you type the numbers the game shows. It takes one element at most and cannot include Tau, because the game does not allow Tau on Rivens. The box does not roll or price Rivens, and IPS numbers copied from the game already include the Update 45 ×1.5 boost.</li>
            <li><strong>Everything outside weapons.</strong> Warframe mods, abilities and buffs, companions and beast claws, Archwings, Archguns, Archmelee, Operator and Warframe arcanes, and mission rewards are outside this tool.</li>
          </ul>
        </section>

        <section className="panel info-panel wide">
          <h3>Where the estimate is rough</h3>
          <ul className="info-list">
            <li><strong>Enemy faction stats and armor caps.</strong> The faction selector only lets each faction use the base stats its units can have. Grineer, Kuva Grineer, Scaldra, Infested, Infested Deimos, Fornax Drowners, The Murmur and Sump Dazannah have no shields (the shield field stays disabled at 0); Corpus, Corpus Amalgam, Orokin (Corrupted), Sentient, Techrot and Neutralyst can have shields. Armor is available where some units carry it, and the hint under the faction lists the exceptions: Corpus Bursas, Hyenas, the Jackal, dropships and Orb Vallis robots; Infested Juggernauts, Hemocytes and special units; Rogue Necramechs and Elementa for The Murmur; Techrot Scaart, Ramsled and H-09 units. A disallowed stat from a URL or faction change is clamped to 0. Enemy armor scales to the global 2700 cap (and the 200 floor); an optional <strong>Armor cap</strong> field applies a lower per-unit cap (for example the Butcher’s 360) to the scaled armor before Corrosive/Heat stripping. The cap is not a full unit database: enter it from the unit’s page or game tooltip.</li>
            <li><strong>One enemy at a time.</strong> Area damage, extra targets, enemy abilities, punch-through and ammo pickups are ignored. Enemy <strong>shield gate &amp; recharge</strong> is an optional switch, off by default: when enabled, the wiki’s 0.1 s gate applies (only 5% of direct damage reaches health, weak-point hits and Toxin bypass it, status/DoT ticks ignore it) and shields regenerate after a delay of up to 3 s (breaking shields counts as 200% damage and gives the maximum delay), at a level-scaled rate that accelerates while recharging and is paused by Magnetic. The wiki does not publish numeric constants for the minimum delay or the recharge curves, so those constants are documented approximations (see below); the 0.1 s / 5% / 3 s values are wiki-exact. <WLink href={WIKI_DATA.sources['Bind Damage']}>Bind</WLink>’s pull, <WLink href={WIKI_DATA.sources['Marrow Damage']}>Marrow</WLink>’s damage redirection and <WLink href={WIKI_DATA.sources['Rend Damage']}>Rend</WLink>’s extra orbs count as status types and show their damage, but their special effects do not change the time to kill here.</li>
            <li><strong>Magazine capacity.</strong> Magazine capacity mods add to the magazine percentage and the final size is rounded to the nearest whole round, which changes the reload cycle and sustained DPS. Bows, <WLink href={weaponWiki('Epitaph')}>Epitaph</WLink>/<WLink href={weaponWiki('Epitaph Prime')}>Epitaph Prime</WLink> and Incarnon forms ignore magazine capacity bonuses. Negative reload speed makes each reload take longer. <WLink href={modWiki('Shotgun Elementalist')}>Shotgun Elementalist</WLink> also adds +90% status damage, using the same status-damage pool as <WLink href={modWiki('Pistol Elementalist')}>Pistol Elementalist</WLink>. <WLink href={modWiki('Stockpiled Blight')}>Stockpiled Blight</WLink> adds +200% magazine capacity on Kunai and Mk1-Kunai; its Blight radial effect is not modeled. <WLink href={modWiki('Combo Fury')}>Combo Fury</WLink> stays disabled because it only buffs a secondary weapon after a melee kill, and the simulator fights with one weapon at a time.</li>
            <li><strong>Primary mod tree.</strong> All 181 non-PvP mods from the wiki’s Primary, Rifle, Shotgun, Sniper, Bow and Assault Rifle lists are stored in the primary libraries; PvP/Conclave-exclusive mods are left out. Exilus and utility mods are listed with their reason but do not change single-target time to kill. Conditional primary mods (<WLink href={modWiki('Argon Scope')}>Argon Scope</WLink>, <WLink href={modWiki('Bladed Rounds')}>Bladed Rounds</WLink>, <WLink href={modWiki('Catalyzer Link')}>Catalyzer Link</WLink>, <WLink href={modWiki('Galvanized Aptitude')}>Galvanized Aptitude</WLink>, <WLink href={modWiki('Galvanized Chamber')}>Galvanized Chamber</WLink>, <WLink href={modWiki('Galvanized Scope')}>Galvanized Scope</WLink>, <WLink href={modWiki('Laser Sight')}>Laser Sight</WLink>, <WLink href={modWiki('Motus Setup')}>Motus Setup</WLink>, <WLink href={modWiki('Nano-Applicator')}>Nano-Applicator</WLink>, <WLink href={modWiki('Proton Jet')}>Proton Jet</WLink>, <WLink href={modWiki('Repeater Clip')}>Repeater Clip</WLink>, <WLink href={modWiki('Shrapnel Shot')}>Shrapnel Shot</WLink>, <WLink href={modWiki('Spectral Serration')}>Spectral Serration</WLink>, <WLink href={modWiki('Spring-Loaded Chamber')}>Spring-Loaded Chamber</WLink>, <WLink href={modWiki('Split Flights')}>Split Flights</WLink> and <WLink href={modWiki('Aero Agility')}>Aero Agility</WLink>) are counted active or at full stacks while Count conditional mods is on. <WLink href={modWiki('Charged Chamber')}>Charged Chamber</WLink>, <WLink href={modWiki('Primed Chamber')}>Primed Chamber</WLink> and <WLink href={modWiki('Spring-Loaded Broadhead')}>Spring-Loaded Broadhead</WLink> stay disabled because they depend on the first shot or on distance. <WLink href={modWiki('Target Acquired')}>Target Acquired</WLink> and <WLink href={modWiki('Amalgam Daikyu Target Acquired')}>Amalgam Daikyu Target Acquired</WLink> are treated as additive weak point damage bonuses; weapon-specific scope bonuses and Amalgam lifesteal are not modeled.</li>
            <li><strong>Incarnon Genesis (Strun variants).</strong> EVO2 flat damage is per pellet and applies to Normal Attack and Incarnon Form, not the AoE row. Blazing Barrel adds +0.05 base multishot per stack up to 5 (+0.25 pellets) and is counted at 5 stacks; the stacks reset on reload and when entering Incarnon Form. EVO3 Rapid Reinforcement (+60% reload speed) applies additively to the Normal form. EVO4 base critical chance applies to both forms; base status chance applies to the Normal form and the listed Incarnon status chance applies to Incarnon Form (per projectile on shotguns). Galvanic Reload, Swift Deliverance and the +4 punch through on Tenno Targeting are not modeled.</li>
            <li><strong>Conditional effects.</strong> Conditional mods are counted as active at full stacks unless you turn off “Count conditional mods”. <WLink href={weaponWiki('Vesper 77')}>Vesper 77</WLink>’s aiming bonus follows the same switch. “Weak point hits” is a dropdown you set, not something the calculator predicts per shot. <WLink href={modWiki('Leaded Gas')}>Leaded Gas</WLink> is counted at full uptime whenever Weak point hits is above 0% and conditional mods are on; its 6-second refresh timer is not tracked. Every conditional or restricted mod now spells out its condition/trigger in its slot and library text (for example Galvanized Diffusion: On Kill +30% multishot for 20 s, stacks up to 4x, with +110% unconditional); hover a slot for the full note. Conditional weapon arcanes are separate controls inside the arcane slot and start on. Overshields active (Cascadia Overcharge), Roll buff active (Cascadia Accuracy), Sliding / aim gliding (Akimbo Slip Shot), Overguard available (Secondary Dauntless) and Combo below 6× (Melee Scourge) start enabled; Secondary Kinship’s Active Warframe buffs start at 3 (the wiki example), can still be changed manually up to 99, and Auto arcanes evaluates Kinship with 3 buffs.</li>
            <li><strong>No mod capacity or polarities.</strong> The tool assumes every max-rank mod fits. It ignores mod capacity, polarities, Forma and whether you own an Arcane Adapter or Exilus Adapter. The Exilus slot is informational only: the wiki lists only utility mods there, so it does not change the time to kill.</li>
            <li><strong>Tau status.</strong> The continuous search uses an expected Tau stack curve; the discrete ranking and the fight chart track the real 8-second stacks (and the resulting status chance multiplier) shot by shot. Forced procs are not multiplied by Tau’s status chance vulnerability. When Tau combines into Bind, Marrow or Rend, it stops being separate Tau damage and cannot also apply Tau status. See <WLink href={WIKI_DATA.sources['Tau Damage']}>Tau Damage</WLink> on the wiki.</li>
            <li><strong>Continuous (beam) weapons.</strong> Held + Hit-Scan attacks follow the wiki <em>Continuous Weapon</em> rules: one damage tick per 1 / modded fire rate; multishot beams hitting the same target merge into one tick (damage and status chance are summed, critical chance stays single-beam, and forced procs like Hunter Munitions happen once per tick and are not double-scaled); damaging status procs use the merged tick damage, so their output is affected twice by multishot. Damage ramps per target over 0.6 s from the weapon's wiki start percentage to 100% (Convectrix 60% primary / 80% alt, Phage 70%, Embolist 45%, Ignis/Wraith & Atomos 35%, Amprex/Nukor/Kuva Nukor/Cycron/Tenet Cycron/Quanta family/Synoid Gammacor/Glaxion Vandal 30%, Flux Rifle/Gammacor 25%, Phantasma 15%, most others 20%; Basmu ramps over 0.5 s) and decays back after 0.8 s off-target over 2 s. Ammo: 0.5 per tick (Basmu page says 1; Kuva Nukor page says 0.5 even though its data row lists 1); battery weapons use their listed recharge time. Nukor and Kuva Nukor apply the infinite Microwave status, counted as an extra unique status type for Condition Overload / Galvanized Aptitude / Shot / Savvy. Not modeled: chaining to additional enemies, Onos Incarnon charge mechanics, Gammacor beam extension visuals and other weapon-specific side effects.</li>
            <li><strong>Fastest-kill ranking (precision-first).</strong> The beam search scores builds with the fast analytic expected-value model; the best 16 candidates (24 in thorough mode) are polished with swaps and refills, then the polished builds plus 8 extra fine finalists are screened with the deterministic multi-kill engine (10 kills, 5 warm-up, all elemental orderings; target statuses and shields reset on respawn while ALL player stacks persist). The top 8 entries (12 in thorough) enter an adaptive Monte Carlo race using the real shot-by-shot `fightSim` engine, which is the final arbiter: 24 initial runs per candidate with common seeds, extra batches of 24 only for the leader and rivals within z = 2.5 combined standard errors, up to 192 runs, adaptive horizon 60–300 s targeting ~30 kills, 5 warm-up kills and per-run steady samples (no trace). This means the final build is chosen with real Enervate stacks/resets, random overkill, proc clumping and shield-gate rolls, not cycle averages. Exact ties (identical samples under the same seeds) stop early. Measured optimizer time with the race is ~1.5–6.9 s on normal scenarios and ~16.6 s on a shielded Corpus stress case where several builds stay nearly tied. The sensitivity test (`engineSensitivity.test.ts`) and `precisionRanking.test.ts` guard the deterministic screen and the race.</li>
            <li><strong>Shield gate &amp; recharge constants (optional switch).</strong> Wiki-exact: enemy shield gate lasts 0.1 s, only 5% of direct damage reaches health during it, weak-point hits completely bypass it, Toxin bypasses shields, status/DoT ticks ignore the gate, the delay rises with damage dealt to shields (a break counts as 200% and gives the maximum) and is at most 3 s, recharge rate grows with enemy level (with a jump after level 80) and accelerates while recharging, and Magnetic pauses regeneration. Documented approximations because the wiki gives no numeric curves: the minimum delay is 1 s; recharge starts at 4% + 0.05%/level up to 80 + 0.15%/level above 80 of maximum shields per second; acceleration is +25%/s of recharging, capped at 3× after 8 s; the fast continuous model averages the gate with the weak-point damage share and pauses regen by expected Magnetic uptime, while the discrete ranking and fightSim use the exact hit-by-hit gate. Regeneration constants are isolated in <code>src/engines/shield.ts</code> so they are easy to replace if exact game values appear.</li>
            <li><strong>Not modeled yet (left documented on purpose).</strong> External stack sources (Primary Blight only counts procs from this primary; Heat stacks are not inherited from other sources or squadmates), partial Plated Round reloads (full reload only), enemy abilities, area damage to extra enemies, punch-through, ammo drops/restoration, shield/armor changes from abilities, and a full per-unit enemy database are out of scope. Archguns/Archmelee, the rest of Incarnon Genesis beyond the four Strun variants, heavy melee attacks/slams and a probabilistic dynamic-programming optimizer remain roadmap work. The continuous beam search still uses stationary values for dynamic mods/arcanes, and the deterministic screen still uses fractional expectations / cycle-average Enervate (the final Monte Carlo race does not), so answer-sensitive high-variance fights can differ from the deterministic screen by ~15–35% (up to ~1.8× in the shielded stress fixture); the final pick uses fightSim itself, so it matches the simulated mean within its sampling error. The optimization is deliberately slower to prioritize precision. These are intentionally not approximated further until requested.</li>
            <li><strong><WLink href={arcaneWiki('Shotgun Chipflip')}>Shotgun Chipflip</WLink> and <WLink href={arcaneWiki('Melee Scourge')}>Melee Scourge</WLink>.</strong> Chipflip tracks its two +150% crit chance / crit damage buffs with real 5-second timers in the shot-by-shot simulation; the deterministic ranking keeps the prior-shot trigger probabilities across the 5 s window, and the continuous search uses the stationary shot uptime from pellets per shot, fire rate and Weak point hits. Heads and Tails are additive with crit mods, tracked/timed separately and can be active together; in the deterministic and shot-by-shot engines an active buff now adds its full +150% of base crit chance / crit damage (the analytic expected uptime is no longer subtracted from the static base). Scourge adds expected random status procs from its 15% chance on hit (per pellet in the simulation) while its “Combo below 6×” switch is on; combo generation itself is not simulated.</li>
            <li><strong>Simulated slot % DPS (including Your Riven).</strong> Every slot percentage shown beside a mod, the Riven, the modeled arcane or the Kuva/Coda/Tenet progenitor bonus is a paired Monte Carlo marginal with the real <code>fightSim</code> engine, not the old stock-normalized analytic estimate. For each variant the build without that element is simulated with the same common seeds, horizon (<code>horizonForRate</code>, 60–300 s for ~30 expected kills) and 5-kill warm-up as the full build; per paired run the calculator computes <code>T_without / T_with − 1</code> from steady inter-kill intervals, reports the mean ×100 as <code>(+X% DPS ±Y)</code> and its 95% CI (<code>1.96 ×</code> paired SE). It starts at 48 paired runs, adds batches of 24 up to 192 and stops early when the CI is ≤ max(0.5 percentage points, 2% of the gain). Hovering a percentage shows the definition, kill-speed ratio, runs, valid pairs, horizon and whether the CI target or run cap was reached; the note under the slots and <code>data-marginal</code> state expose the progress. This is the kill-speed gain (effective DPS vs the same enemy scales identically) versus the same build without that slot: it is not a share of final DPS, not normalized to the unmodded weapon and not additive across slots. The Riven is evaluated by removing it while keeping the other 7 chosen mods, so it now shows its own percentage like any other slot. Monte Carlo uncertainty remains: the displayed 95% CI is about ±0.5–2.8 percentage points in measured builds with the 192-run cap; the “Stock vs. built” table and the status-effect “Kill speed gained” column remain analytic estimates. <code>runFightSim</code> exposes <code>steadyPerRun</code> (index-aligned per-run steady TTK, null when a run killed nobody) for exact common-seed pairing. Tests: <code>src/engines/marginal.test.ts</code> (7) and the Lex Prime + Riven E2E test.</li>
            <li><strong>Dynamic stack report (“Stacks reached during simulation”).</strong> The panel lists <em>every</em> dynamic buff configured in the build, including ones that never triggered (shown with 0 stacks and their cap value): Galvanized Chamber/Hell/Diffusion, Crosshairs/Scope, Steel, Elementalist and the actual equipped Shot/Aptitude/Savvy; the actual kill-stack arcane (Primary/Secondary/Melee Merciless or Deadhead); Cascadia Flare; Primary Frostbite/Blight; Conjunction Voltage; Primary Crux; Primary Plated Round; Shotgun Chipflip Heads and Tails; Secondary Enervate. Each row shows the observed min–max across <em>all</em> simulated runs, the buff cap, and the exact stat range at those stacks using the same formulas as the combat engine (plus the cap value when it was not reached); hover explains trigger, timer, cap and whether only static mods plus that buff are included. Multishot ranges start from base multishot and add the buff’s stacks × its per-stack bonus (no double counting); Galvanized Shot/Aptitude/Savvy show direct damage per unique status type (+40% per stack, max +120%/+80%), not a flat damage total; Primary Crux shows both status chance and ammo efficiency; Plated Round shows its active base-damage bonus; Enervate shows uncapped flat crit chance stacks. `fightSim` exposes `buffStats` (all 14 tracked buffs, all runs) while `changedStats` remains the changed-only view; optimizer runs with `trace:false` skip this bookkeeping. Tests: `src/engines/buffStats.test.ts` (8).</li>
            <li><strong><WLink href={arcaneWiki('Secondary Enervate')}>Secondary Enervate</WLink>.</strong> Its average crit chance comes from a cycle model and is close to the wiki AFCC formula (within about 0.8 percentage points). The continuous search and deterministic ranking substitute that cycle average; the simulation tracks real stacks, groups multishot pellets from one shot/tick as one hit, shares the pre-shot stacks across those pellets and caps activations at 30/s; the exact wiki AFCC piecewise formula may differ slightly from the cycle model.</li>
            <li><strong><WLink href={arcaneWiki('Secondary Shiver')}>Secondary Shiver</WLink>.</strong> Additive with damage mods on most weapons and multiplicative on the wiki-listed exceptions (Cyanex, Catchmoon, Epitaph/Epitaph Prime, Seer/Kuva Seer, Sepulcrum, Tenet Spirex). Reduced effectiveness on Ballistica series charge attacks and Incarnon-modified secondaries is not modeled because the wiki gives no exact value; radial damage is ignored. Its Cold-stack bonus follows real active Cold stacks in the deterministic ranking and simulation.</li>
            <li><strong><WLink href={arcaneWiki('Secondary Cryogenic')}>Secondary Cryogenic</WLink>, <WLink href={arcaneWiki('Secondary Encumber')}>Secondary Encumber</WLink> and other Secondary arcanes.</strong> Cryogenic uses compound-Poisson batch arrivals (3 Cold stacks per Puncture, 10 cap, 6 s expiry) in the analytic search and applies the 3 Cold stacks directly in the deterministic ranking and simulation. Encumber uses the exact per-shot chance for floor/frac status chance and fractional multishot; forced procs count in the simulation but not in the analytic rate or deterministic per-shot formula. Secondary Dexterity, Secondary Irradiate and Secondary Targe remain utility-only and do not change single-target time to kill.</li>
            <li><strong><WLink href={setWiki('Kinbound')}>Kinbound set</WLink>.</strong> With both <WLink href={modWiki('Kinbound Hornet Strike')}>Kinbound Hornet Strike</WLink> and <WLink href={modWiki('Kinbound Gunslinger')}>Kinbound Gunslinger</WLink> equipped, each one carries a ×1.70 bonus against Sentients. The calculator adds the two faction bonuses together (×2.40). We have not confirmed whether the game adds or multiplies them.</li>
            <li><strong>New Tau enemy scaling.</strong> <WLink href={ENEMIES_DATA.factions['Fornax Drowners']?.wiki}>Fornax Drowners</WLink> and <WLink href={ENEMIES_DATA.factions['Sump Dazannah']?.wiki}>Sump Dazannah</WLink> use placeholder level-scaling curves. Their damage weaknesses and resistances are from the wiki.</li>
            <li><strong>Wiki values.</strong> Every mod, arcane, set and weapon in the local library was checked against the WARFRAME Wiki; disabled entries show their real max-rank effect and the reason they are left out. Enemy base stats come from the wiki, and the formulas are an estimate, not a frame-perfect simulation.</li>
          </ul>
        </section>
        <section className="panel info-panel wide">
          <h3>Wiki sources</h3>
          <p>Every weapon, mod, arcane and faction in the local data files stores its own WARFRAME Wiki link. Those links appear on weapon pages, in the build slots and mod library, in the arcane panel and next to the enemy faction. The shared mechanics and update pages are collected here.</p>
          <ul className="info-list">
            {Object.entries(WIKI_DATA.sources).map(([label, url]) => (
              <li key={label}><a className="wiki-link" href={url} target="_blank" rel="noopener noreferrer">{label} ↗</a></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="info-actions">
        <Link className="btn" to="/build">Open the autobuild</Link>
        <Link className="btn btn-ghost" to="/weapons">Browse weapons</Link>
      </div>
    </div>
  );
}
