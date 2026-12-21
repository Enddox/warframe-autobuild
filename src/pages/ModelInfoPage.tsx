import { Link } from 'react-router-dom';
import { ARCANES_DATA, MODS_DATA, WIKI_DATA } from '../data';
import { all } from '../lib/catalog';
import { useTitle } from '../lib/useTitle';
import type { Mod } from '../types/warframe';

const FAMILY_ORDER = ['rifle', 'shotgun', 'pistol', 'melee'];
const FAMILY_NAMES: Record<string, string> = { rifle: 'Rifle', shotgun: 'Shotgun', pistol: 'Pistol', melee: 'Melee' };

/* Weapon arcanes from the wiki's Arcane Enhancement page that are not in the app yet.
 * Update 45 weapon arcanes are already in arcanes.json, so they are not repeated here. */
const MISSING_ARCANES: Array<{ group: string; names: string[] }> = [
  {
    group: 'Primary, Longbow and Shotgun',
    names: [
      'Primary Frostbite', 'Primary Plated Round', 'Primary Exhilarate', 'Primary Obstruct', 'Primary Blight',
      'Primary Crux', 'Primary Bulwark', 'Primary Debilitate', 'Primary Overcharge', 'Primary Compression',
      'Primary Deadhead', 'Primary Dexterity', 'Primary Merciless', 'Fractalized Reset', 'Longbow Sharpshot',
      'Shotgun Vendetta',
    ],
  },
  {
    group: 'Secondary',
    names: [
      'Secondary Encumber', 'Secondary Kinship', 'Secondary Shiver', 'Secondary Outburst', 'Secondary Fortifier',
      'Secondary Surge', 'Secondary Irradiate', 'Secondary Cryogenic', 'Secondary Deadhead', 'Secondary Dexterity',
      'Cascadia Accuracy', 'Conjunction Voltage',
    ],
  },
  {
    group: 'Melee',
    names: [
      'Melee Afflictions', 'Melee Doughty', 'Melee Careen', 'Melee Assimilation', 'Melee Animosity',
      'Melee Crescendo', 'Melee Duplicate', 'Melee Exposure', 'Melee Fortification', 'Melee Influence',
      'Melee Retaliation', 'Melee Vortex',
    ],
  },
];

function reasonAfter(note: string) {
  const i = note.indexOf('Not modeled:');
  return i >= 0 ? note.slice(i + 'Not modeled:'.length).trim() : note;
}

export function ModelInfoPage() {
  useTitle('Model coverage and limitations · Warframe Autobuild');
  const missingArcanes = (ARCANES_DATA.arcanes || []).filter((a) => a.modeled === false);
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
          <p>This is a fan-made calculator built on WARFRAME Wiki data. It gets the common cases right: weapon damage per hit, criticals, status effects, most mods, set bonuses, damage-changing arcanes, and a single-target fight against a custom enemy.</p>
          <p>It is not a full copy of the game. Some effects need information the simulator does not have, like your Warframe, your Overguard, your combo count or what other enemies are standing nearby. When a build leans on one of the gaps below, treat the result as a rough guide rather than an exact prediction.</p>
        </section>

        <section className="panel info-panel">
          <h3>What is modeled</h3>
          <ul className="info-list">
            <li>Weapon attack stats, criticals, multishot, fire rate, magazine and reload for all {all.length} weapons in the catalogue.</li>
            <li>Damage types, status effects, elemental combinations, and the Update 45 additions: Tau, Bind, Marrow, Rend, Tau Status vulnerability, and Tau combining with modded IPS.</li>
            <li>Mods with real max-rank values, set bonuses (Vigilante and Kinbound), Exilus utility mods, and the custom Riven box.</li>
            <li>Weapon arcanes that change damage: Secondary Merciless, Secondary Enervate, Cascadia Empowered, Cascadia Flare, Cascadia Overcharge, Akimbo Slip Shot, Shotgun Chipflip and Melee Scourge.</li>
            <li>Vesper 77’s laser sight passive (+40% Critical Damage while aiming, additive with crit damage mods) and its exclusive Leaded Gas augment (+300% Gas damage and +300% Status Chance after a weak point hit).</li>
            <li>Incarnon evolutions for Strun Wraith, and enemy damage weaknesses, resistances, armor, shields and Overguard for a single target.</li>
          </ul>
        </section>

        <section className="panel info-panel">
          <h3>Arcanes left out</h3>
          <p>These show up in the arcane selector so you know they exist, but they do not change the numbers yet.</p>
          <ul className="info-list">
            {missingArcanes.map((a) => (
              <li key={a.name}><strong>{a.name}:</strong> {reasonAfter(a.note || '')}</li>
            ))}
          </ul>
        </section>

        <section className="panel info-panel">
          <h3>Mods left out</h3>
          <p>These mods are listed in the library with their real max-rank stats, but the autobuild skips them. Most are utility or Exilus mods, or need a game state the simulator does not track.</p>
          {missingMods.map((g) => (
            <div key={g.fam} className="info-group">
              <h4 className="info-subhead">{FAMILY_NAMES[g.fam]} <span className="muted">({g.mods.length})</span></h4>
              <div className="info-tags">
                {g.mods.map((m) => <span key={m.name} className="info-tag" title={m.note || 'Not modeled'}>{m.name}</span>)}
              </div>
            </div>
          ))}
          <p className="info-foot">Exploitation, Death Sender and Final Mercy only work on enemies open to Mercy Kills. Point Attraction applies Void Bullet Attractor, which redirects shots into a weak point. The rest are utility, Exilus, weapon-specific or ammo mods.</p>
        </section>

        <section className="panel info-panel wide">
          <h3>Arcanes not in the app yet</h3>
          <p>These weapon arcanes appear on the wiki’s Arcane Enhancement page, but they have not been added to this app yet. You will not find them in the arcane selector, and the autobuild does not use them. The list below is the weapon arcane portion of the wiki page, grouped by slot.</p>
          <p>All five weapon arcanes from Update 45 (Tau) are already here: Shotgun Chipflip and Melee Scourge are modeled, while Secondary Dauntless, Primary Darkshot and Secondary Targe are in the list above as not modeled. The other Update 45 arcanes are for Warframes or Operators, which this tool does not cover.</p>
          {MISSING_ARCANES.map((g) => (
            <div key={g.group} className="info-group">
              <h4 className="info-subhead">{g.group} <span className="muted">({g.names.length})</span></h4>
              <div className="info-tags">
                {g.names.map((name) => <span key={name} className="info-tag">{name}</span>)}
              </div>
            </div>
          ))}
          <p className="info-foot">That is {MISSING_ARCANES.reduce((n, g) => n + g.names.length, 0)} weapon arcanes not in the app yet, plus the {missingArcanes.length} listed above that are in the app but not modeled. Source: WARFRAME Wiki, Arcane Enhancement.</p>
        </section>

        <section className="panel info-panel wide">
          <h3>Weapon features not in the math</h3>
          <ul className="info-list">
            <li><strong>Unique weapon traits and passives.</strong> The simulator uses the attack stats: damage, crit, status, multishot, fire rate, magazine, reload and so on. Most special effects on a weapon are not part of the calculation, such as Dabormu’s slide orbs applying Tau status, Vitrica Prime’s glassing and shattering, Rauta Prime’s combo gain, Vondar’s charge and homing shots, Corecracker’s kill blasts and Venato Prime’s extra Tau status. The one passive modeled today is Vesper 77’s laser sight, listed above.</li>
            <li><strong>Incarnon Genesis beyond Strun Wraith.</strong> Only <strong>Strun Wraith</strong> has its EVO2–EVO4 choices modeled. {incarnonCount > 1 ? `The other ${incarnonCount - 1} Incarnon weapons stay` : 'Other Incarnon weapons stay'} at their normal attack stats; Incarnon forms, charge rules, transformations and area damage are not included.</li>
            <li><strong>Exalted weapons.</strong> Weapons like Corecracker appear with their attack stats, but ability scaling, Warframe mods and the arcane restrictions of Exalted weapons are not handled. Some arcanes cannot go on an Exalted weapon in the game.</li>
            <li><strong>Melee combo, heavy attacks and stances.</strong> Damage and status per hit are modeled. Combo count, heavy attack multipliers, Tennokai and stance effects are not. Melee Scourge assumes your combo is below 6×.</li>
            <li><strong>Rivens.</strong> The Riven box is a custom mod where you type the numbers the game shows. It takes one element at most and cannot include Tau, because the game does not allow Tau on Rivens. The box does not roll or price Rivens, and IPS numbers copied from the game already include the Update 45 ×1.5 boost.</li>
            <li><strong>Everything outside weapons.</strong> Warframe mods, abilities and buffs, companions and beast claws, Archwings, Archguns, Archmelee, Operator and Warframe arcanes, and mission rewards are outside this tool.</li>
          </ul>
        </section>

        <section className="panel info-panel wide">
          <h3>Where the estimate is rough</h3>
          <ul className="info-list">
            <li><strong>One enemy at a time.</strong> Area damage, extra targets, enemy abilities, shield gate, shield regeneration, punch-through and ammo pickups are ignored. Bind’s pull, Marrow’s damage redirection and Rend’s extra orbs count as status types and show their damage, but their special effects do not change the time to kill here.</li>
            <li><strong>Conditional effects.</strong> Conditional mods are counted as active at full stacks unless you turn off “Count conditional mods”. Vesper 77’s aiming bonus follows the same switch. “Weak point hits” is a slider you set, not something the calculator predicts per shot. Leaded Gas is counted at full uptime whenever Weak point hits is above 0% and conditional mods are on; its 6-second refresh timer is not tracked.</li>
            <li><strong>No mod capacity or polarities.</strong> The tool assumes every max-rank mod fits. It ignores mod capacity, polarities, Forma and whether you own an Arcane Adapter or Exilus Adapter. The Exilus slot is informational only: the wiki lists only utility mods there, so it does not change the time to kill.</li>
            <li><strong>Tau status.</strong> The optimiser uses an expected Tau stack curve; the fight chart tracks the real 8-second stacks shot by shot. Forced procs are not multiplied by Tau’s status chance vulnerability. When Tau combines into Bind, Marrow or Rend, it stops being separate Tau damage and cannot also apply Tau status.</li>
            <li><strong>Shotgun Chipflip and Melee Scourge.</strong> Chipflip is modeled as average uptime for its +150% crit chance and +150% crit damage buffs, based on pellets per shot, fire rate and your Weak point hits setting. Scourge adds expected random status procs from its 15% chance on hit; the exact 5-second buff clock and combo count are not simulated.</li>
            <li><strong>Secondary Enervate.</strong> Its average crit chance comes from a cycle model and is close to the wiki formula, but the 30 activations per second limit and some multi-hit cases are simplified.</li>
            <li><strong>Kinbound set.</strong> With both Kinbound mods equipped, each one carries a ×1.70 bonus against Sentients. The calculator adds the two faction bonuses together (×2.40). We have not confirmed whether the game adds or multiplies them.</li>
            <li><strong>New Tau enemy scaling.</strong> Fornax Drowners and Sump Dazannah use placeholder level-scaling curves. Their damage weaknesses and resistances are from the wiki.</li>
            <li><strong>Wiki values.</strong> A mod marked “≈” in the library has not been re-checked against the wiki recently. Enemy base stats come from the wiki, and the formulas are an estimate, not a frame-perfect simulation.</li>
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
