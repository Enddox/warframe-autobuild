import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import * as F from '../../engines/fight';
import * as S from '../../engines/sim';
import { horizonForRate } from '../../engines/precision';
import { runMarginalStudy, type MarginalEstimate, type MarginalVariant } from '../../engines/marginal';
import { ARCANES_DATA, ENEMIES_DATA, MODS_DATA } from '../../data';
import { fmt, pct } from '../../lib/format';
import { arcaneInfo, arcaneOptions, applicable, context, currentArcane, disabled, exilusInfo, exilusOptions, fxText, isAdversaryWeapon, setSummary, ARC_KINSHIP_MAX_BUFFS, ARC_OVERCHARGE_ENERGY_MAX, ARC_WARFRAME_ARMOR_MAX, ARC_EXPOSURE_MAX_STACKS, ARC_RETALIATION_SHIELDS_MAX, ARC_RETALIATION_OVERSHIELDS_MAX } from '../../lib/build/model';
import type { BuildResult, BuildState, ExhaustiveInfo } from '../../lib/build/types';
import { dynamicBuffReport } from '../../lib/build/buffReport';
import type { Mod } from '../../types/warframe';
import { WeaponBadges } from '../WeaponBadges';
import { ComboSelect } from '../ComboSelect';
import { Switch } from '../Switch';
import { FightChart } from './FightChart';

export interface BuildSnapshot {
  state: BuildState;
  result: BuildResult;
  loadMs: number;
}

interface Props {
  snapshot: BuildSnapshot;
  liveState: BuildState;
  onArcChange: (value: string) => void;
  onArcStateChange: (patch: Partial<BuildState['arcState']>) => void;
  onAutoArcChange: (checked: boolean) => void;
  onElemChange: (value: string) => void;
  onAutoElemChange: (checked: boolean) => void;
  onExilusChange: (value: string) => void;
  onToggleOwned: (name: string, owned: boolean) => void;
  onEnableAll: () => void;
}

const STATUS_TEXT: Record<string, string> = {
  Slash: 'Bleed: 35% of base damage per tick × 6, true damage (ignores armor and weaknesses)',
  Heat: 'Burn: 50% per tick × 6, strips 50% armor while active',
  Toxin: 'Poison: 50% per tick × 6, skips shields',
  Electricity: 'Shock: 50% per tick × 6',
  Gas: 'Gas cloud: 50% per tick × 6, max 10 stacks',
  Blast: 'Detonates for 30% of base damage after 1.5 s',
  Viral: 'Raises health damage taken (+100%, +25% per stack, max +325%)',
  Corrosive: 'Strips armor (26%, +6% per stack, max 80%)',
  Cold: 'Raises crit multiplier taken (+0.1, +0.05 per stack, max +0.5; freeze at 10)',
  Puncture: 'Raises your crit chance (+5% per stack, max +25%)',
  Magnetic: 'Raises damage to shields and Overguard (+100%, +25% per stack, max +325%)',
  Tau: 'Status Chance Vulnerability: +10% status chance received per stack (max 10 = ×2), each stack lasts 8 s',
  Bind: 'On kill: pulls enemies within 5 m toward the body (+1 m per stack, max 10 stacks)',
  Marrow: 'Redirects 15% of damage you take to the target (+5% per stack, max 8 per enemy; 80% total)',
  Rend: 'On kill: 20% Health Orb and 5% Energy Orb chance per stack (max 10)',
};

function fmtTtk(s: number, capped?: boolean) {
  if (!isFinite(s)) return '∞';
  const v = s >= 600 ? fmt(s / 60, 0) + ' min' : s >= 100 ? fmt(s, 0) + ' s' : fmt(s, 1) + ' s';
  return (capped ? '~' : '') + v;
}

function effectNow(k: string, R: BuildResult) {
  const st = R.steady ? R.steady.state : null;
  if (!st) return STATUS_TEXT[k] || 'No solo damage effect modelled';
  if (k === 'Viral') return 'Health damage ×' + fmt(st.viralE, 2) + ' on average';
  if (k === 'Corrosive') return 'Armor −' + fmt(st.eCorr * 100, 0) + '% on average';
  if (k === 'Heat') return 'Burns 50%/tick ×6; armor −50% for ' + fmt(st.pHeat * 100, 0) + '% of the time';
  if (k === 'Cold') return 'Crit multiplier +' + fmt(st.eCold, 2) + ' on average';
  if (k === 'Puncture') return 'Crit chance +' + fmt(st.ePun * 100, 0) + '% on average';
  if (k === 'Magnetic') return 'Shield/Overguard damage ×' + fmt(S.expMin(R.built.cfg.lamT.Magnetic * 6, 10, S.curves.viralMult), 2) + ' on average';
  if (k === 'Tau') return 'Status chance ×' + fmt(st.tauMult || 1, 2) + ' on average';
  return STATUS_TEXT[k] || 'No solo damage effect modelled';
}

function CompareRow({ label, a, b, f, lower = false }: { label: string; a: number; b: number; f: (v: number) => string; lower?: boolean }) {
  let d: ReactNode = <span className="muted">—</span>;
  if (a > 0 && isFinite(a) && isFinite(b)) {
    const ch = b / a - 1;
    if (Math.abs(ch) > 0.0005) d = <span className={(lower ? ch < 0 : ch > 0) ? 'up' : 'down'}>{(ch > 0 ? '+' : '') + fmt(ch * 100, 0)}%</span>;
  }
  return <tr><td>{label}</td><td>{f(a)}</td><td>{f(b)}</td><td>{d}</td></tr>;
}

function ExhBanner({ R, exhEnabled }: { R: BuildResult; exhEnabled: boolean }) {
  const x: ExhaustiveInfo | null = R.exh;
  if (!x) return exhEnabled ? null : <p className="muted" style={{ margin: '0 0 14px', fontSize: '.9rem' }}>Quick search: tests every set of elemental mods (and all their slot orders) and fills the rest greedily. Turn on <strong>Exhaustive search</strong> to test combinations one by one.</p>;
  const t = fmt(x.seconds, 1) + ' s';
  const verdict = x.improved ? <>It found a build that kills <strong>{fmt(x.gain, 1)}%</strong> faster than the quick search.</> : <>The quick search had already found the best build.</>;
  let body: ReactNode;
  if (x.cancelled) body = <>Stopped after testing {fmt(x.tested, 0)} combinations ({t}). Showing the best build found so far. {verdict}</>;
  else if (x.complete) body = <>Tested <strong>every</strong> valid way of filling {x.r} slots from your {x.lib} available mods (incompatible mods and more than 4 elementals excluded): {fmt(x.tested, 0)} builds in {t}. {verdict}</>;
  else body = <>Tested {fmt(x.tested, 0)} combinations in {t} using the best {x.pool} of your {x.lib} available mods. A complete search would need up to {fmt(x.fullSpace, 0)} combinations; pick a larger budget to widen it. {verdict}</>;
  return <div className="notice ok"><strong>Exhaustive search.</strong> {body}</div>;
}

function EnemyPanel({ result, state }: { result: BuildResult; state: BuildState }) {
  const e = result.enemy, ev = result.built.ev, faction = ENEMIES_DATA.factions[state.custom.faction];
  const weak: string[] = [], res: string[] = [];
  const mods = faction.mods || {};
  Object.keys(mods).forEach((k) => {
    const v = mods[k as keyof typeof mods] || 0;
    (v > 0 ? weak : res).push(`${k} ${v > 0 ? '+' : '−'}${Math.abs(v * 100)}%`);
  });
  const cell = (label: string, v: ReactNode, sub?: ReactNode) => <div><span>{label}</span><strong>{v}</strong>{sub ? <small>{sub}</small> : null}</div>;
  return (
    <section className="panel" style={{ marginBottom: 20 }}>
      <h3>Target · {e.name} · level {e.steelPath ? `${e.inputLevel} + 100 Steel Path = ${e.level}` : e.level}{e.eximus ? ' · Eximus' : ''}</h3>
      <div className="simstats enemystats">
        {e.overguard > 0 ? cell('Overguard', fmt(e.overguard, 0), ev.tOverguard ? `gone in ${fmtTtk(ev.tOverguard)}` : '') : null}
        {e.shield > 0 ? cell('Shield', fmt(e.shield, 0), ev.tShield ? `gone in ${fmtTtk(ev.tShield)}` : '') : null}
        {cell('Health', fmt(e.health, 0))}
        {cell('Armor', e.armor > 0 ? fmt(e.armor, 0) : '0', e.armor > 0
          ? `${fmt(e.dr * 100, 0)}% damage reduction${e.armorCapped ? ` · capped (would be ${fmt(e.armorUncapped, 0)})` : (e.armorCap ? ` · unit cap ${fmt(e.armorCap, 0)}` : '')}`
          : 'no reduction')}
        {cell('Total to remove', fmt(e.pool, 0))}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: '.92rem' }}>
        {e.faction || faction.scaling}
        {faction.wiki ? <> · <a className="wiki-link" href={faction.wiki} target="_blank" rel="noopener noreferrer" title={`${state.custom.faction} on WARFRAME Wiki`}>Faction wiki ↗</a></> : null}
        {faction.wikiDamage ? <> · <a className="wiki-link" href={faction.wikiDamage} target="_blank" rel="noopener noreferrer" title={`${state.custom.faction} damage modifiers on WARFRAME Wiki`}>Damage table ↗</a></> : null}
        {' '}· Weak to: <strong style={{ color: 'var(--text)' }}>{weak.join(', ') || 'nothing in particular'}</strong> · Resists: <strong style={{ color: 'var(--text)' }}>{res.join(', ') || 'nothing in particular'}</strong>
      </p>
    </section>
  );
}

function ModLibrary({ list, result, cond, weak, onToggleOwned }: { list: Mod[]; result: BuildResult; cond: boolean; weak: number; onToggleOwned: (name: string, owned: boolean) => void }) {
  const melee = result.w.slot === 'Melee';
  const kinboundActive = result.chosen.filter((x) => x.set === 'Kinbound').length >= 2;
  const sacrificialActive = result.chosen.filter((x) => x.set === 'Sacrificial').length >= 2;
  return (
    <table className="lib">
      <thead><tr><th>Mod</th><th>Group</th><th>Max-rank effect</th><th>Source</th><th>Owned</th></tr></thead>
      <tbody>
        {list.map((x) => {
          const fx = fxText(x, melee, kinboundActive, sacrificialActive);
          const own = x.modeled === false ? <span className="muted">—</span>
            : !applicable(x, result.e) ? <span className="muted">Not usable on this weapon</span>
            : (!cond && x.conditional) ? <span className="muted">Conditional mods are off</span>
            : (x.requiresWeakPoint && !weak) ? <span className="muted">Needs weak point hits above 0%</span>
            : disabled.has(x.name)
              ? <button type="button" className="own-btn on" onClick={() => onToggleOwned(x.name, true)}>I have it now</button>
              : <button type="button" className="own-btn" onClick={() => onToggleOwned(x.name, false)}>I don’t have this</button>;
          return (
            <tr key={x.name} className={x.modeled === false || disabled.has(x.name) ? 'row-disabled' : undefined}
              title={x.modeled === false ? `Disabled: not modeled. ${x.note || ''}`.trim() : disabled.has(x.name) ? 'Disabled: marked as not owned. The autobuild skips it.' : undefined}>
              <td>{x.wiki ? <a className="wiki-link" href={x.wiki} target="_blank" rel="noopener noreferrer" title={`${x.name} on WARFRAME Wiki`}>{x.name} ↗</a> : x.name}</td>
              <td>{x.category || ''}</td>
              <td>{fx}{fx && x.note ? <br /> : null}{x.note ? <span className="muted">{x.note}</span> : null}</td>
              <td>{x.verified ? 'Checked' : 'Not re-checked'}</td>
              <td>{own}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function HowItWorks() {
  return (
    <details className="how">
      <summary>How the simulation works</summary>
      <ul>
        <li>The enemy is defined by you: its faction and its base stats at the base level. They scale with the wiki's Enemy Level Scaling formulas (health, shield, armor, Eximus bonus, Overguard). Factions only accept stats their units can have: Grineer, Kuva Grineer, Scaldra, Infested, Infested Deimos, Fornax Drowners, The Murmur and Sump Dazannah cannot have shields, while armor stays editable where some units carry it (the hint under the faction lists the exceptions). Weaknesses and resistances are the faction's damage type modifiers.</li>
        <li>Damage hits Overguard first, then shields, then health. Armor only reduces health damage (90% × √(armor / 2700) up to 2700 armor); Toxin skips shields; Slash status damage ignores armor and weaknesses; Magnetic boosts shield and Overguard damage; Viral boosts health damage.</li>
        <li>Every pellet rolls crit and status. The status type is chosen by each damage type’s share of the modded damage, so a mostly-Heat weapon mostly procs Heat.</li>
        <li>Heat procs merge into one combined DoT (new Heat procs add their tick damage and refresh the timer); Bleed, Poison, Shock and Gas are separate DoTs. Bleed/Burn/Poison tick after 1 s, Shock/Gas from 0 s; tick counts are floor(6 × duration). Cold stacks up to 10 and freezes for 3 s at 10 (3 stacks remain after thaw); Blast detonates after its fuse and all 10 stacks detonate at once; Corrosive strips armor; Heat strips armor over 2 s; Puncture adds crit chance; Magnetic boosts Shield/Overguard damage and discharges Electricity when they break.</li>
        <li>Continuous (beam) weapons: Held + Hit-Scan attacks tick once per 1 / modded fire rate; multishot beams on the same target merge into one damage tick (damage and status chance summed, critical chance single-beam, forced procs once per tick; damaging procs use merged tick damage, so multishot affects them twice). Damage ramps per target from the wiki start % to 100% over 0.6 s (Basmu 0.5 s; exceptions on the model notes page) and decays after 0.8 s off target over 2 s. Ammo is 0.5 per tick (Basmu 1; Kuva Nukor page override 0.5) with the listed battery recharge times. Nukor / Kuva Nukor apply the infinite Microwave status as an extra unique status for Condition Overload / Galvanized mods. Chaining and Onos Incarnon charge behavior are not modeled.</li>
        <li>Elements combine like in the game: mods are read left to right, top to bottom; only the first mod of each element sets its position; the weapon’s innate elements count as a 9th slot; the distinct elements then combine in pairs (1st + 2nd, 3rd + 4th). Direct combined mods (Corrosive, Magnetic, Radiation…) are added without pairing.</li>
        <li>Tau works alongside normal elements: Tau mods add Tau damage, and if an Impact/Puncture/Slash mod is also equipped on a weapon that has that physical type in its base damage, Tau combines with the first modded physical type (in mod order) into Bind, Marrow or Rend. Tau stacks give +10% Status Chance Vulnerability per stack (max 10 = ×2), each lasting 8 s; forced procs are not multiplied.</li>
        <li>Puncture gives +5% critical chance per stack (normally max 5); Bore adds +1 max Puncture stack. Status effects Bind, Marrow and Rend have no solo damage effect here, so they only count as active status types for mods like Galvanized Shot.</li>
        <li>The optimiser searches with a global beam over the eligible library: all single mods and compatible pairs are evaluated, the beam keeps 20 partial builds per slot, 32 finalists are re-scored with the accurate continuous model, and the top 16 (24 in thorough mode) are polished with single swaps; the best gets two-slot refills. The polished builds plus 8 extra fine finalists are screened with the deterministic multi-kill event engine (10 kills, 5 warm-up, all elemental orderings; after every kill another identical enemy appears at once and ALL player stacks persist between enemies while target statuses/shields reset). The top 8 entries (12 in thorough) then enter an adaptive Monte Carlo race using the real shot-by-shot fightSim engine, which makes the final decision: 24 initial runs per candidate with common seeds, extra batches of 24 only for the leader and rivals within z = 2.5 standard errors (up to 192 runs), adaptive 60–300 s horizon targeting ~30 kills, 5 warm-up kills and per-run steady samples. This uses real Enervate stacks/resets, random overkill, proc clumping and shield-gate rolls instead of cycle averages, so it is deliberately slower and precision comes first. The chart is the same stochastic shot-by-shot engine for the final build: the Fight view shows enemy Overguard/Shield/Health layers and effective damage per second, the Statuses and Buffs views show stack timelines, and red kill markers and gold reload bands line up with the events. Enemy armor uses the 2700 cap plus an optional per-unit Armor cap field, and an optional off-by-default switch adds the wiki shield gate (0.1 s, 5% direct leak, bypassed by weak-point hits and Toxin, ignored by DoTs) and shield regeneration (up to 3 s delay, level-scaled accelerating rate, paused by Magnetic; unpublished constants are documented approximations).</li>
        <li>Weak point hits (set with “Weak point hits”) multiply damage by the enemy’s weak point multiplier (3× unless stated) and use weak point crit chance. Pistol Acuity adds 1.5× per +100% weak point damage and locks multishot.</li>
        <li>Vesper 77’s laser sight adds +40% Critical Damage while aiming (additive with crit damage mods like Target Cracker), and its Leaded Gas augment adds +300% Gas damage and +300% Status Chance after a weak point hit. Both follow “Count conditional mods”; Leaded Gas also needs Weak point hits above 0%. Its 6 s refresh is treated as full uptime, and its Gas bonus also raises the damage of Gas status effects.</li>
        <li>Faction mods (Expel…, Bane…, Cleanse…) multiply all damage against their faction only. Status damage multiplies the damage of status procs, and faction bonuses apply twice to DoT ticks (wiki Damage/Heat, Gas, Slash, Blast). Status duration lengthens debuff stacks and adds DoT ticks (the 6-second base is multiplied and rounded down to whole ticks, including Shock; Blast’s fuse and Radiation’s duration also scale). Elemental proc bonuses follow each proc rule (Blast and Slash ignore elemental/type mod bonuses; Heat/Toxin/Electricity/Gas use their direct element bonus). Hemorrhage and Internal Bleeding turn a share of Impact procs into extra Slash procs; Magnetic Welt does the same for Magnetic procs.</li>
        <li>Magazine capacity mods increase the magazine size, rounded to the nearest whole round. That changes how often the weapon reloads and its sustained DPS, not its damage per shot. Bows, Epitaph/Epitaph Prime and Incarnon forms ignore magazine capacity bonuses. Negative reload speed makes each reload take longer. Combo Fury is listed in the melee library as disabled because it buffs a secondary weapon after a melee kill, which is outside the one-weapon math.</li>
        <li>The wiki’s Primary, Rifle, Shotgun, Sniper, Bow and Assault Rifle mod lists are in the library (PvP/Conclave-exclusive mods are left out). Conditional primary mods such as Galvanized mods, Argon Scope, Bladed Rounds, Catalyzer Link, Laser Sight, Nano-Applicator, Repeater Clip, Shrapnel Shot, Spectral Serration, Spring-Loaded Chamber, Split Flights, Proton Jet, Motus Setup and Aero Agility are counted active or at full stacks while “Count conditional mods” is on. Exilus and utility mods are listed with their reason and do not change the time to kill.</li>
        <li>The wiki’s Melee Mods list is in the melee library (the 11 PvP/Conclave-exclusive mods are left out, plus Sensate Strike and Caustic Span from Update 45). Direct melee damage, critical, status, attack speed, elemental, physical, faction, status damage/duration and Sacrificial/Gladiator set bonuses are modeled. Conditional melee mods such as Blood Rush, Weeping Wounds, the Gladiator set, Berserker Fury, Galvanized Steel/Elementalist, Condition Overload, Proton Snap, Enduring Affliction and Strain Infection are counted active or at full stacks (12× combo for combo mods) while “Count conditional mods” is on; Condition Overload follows the target’s active status types. Heavy attack, slam, slide, finisher, glaive throw, range, blocking, combo duration, Tennokai and utility mods are listed with their reason and do not change the time to kill.</li>
        <li>Weapon arcanes (Arcane Adapter slot): every Secondary arcane is listed (Akimbo Slip Shot only on Dual Pistols, Dual Shotguns and Dual Decurions), but Secondary Surge and Secondary Outburst are left out of the math and shown in red with their reason on hover. Conditional arcanes have their own controls in the arcane slot and start on by default (Overshields active, Roll buff active, Sliding / aim gliding, Overguard available and Combo below 6×); Secondary Kinship’s Active Warframe buffs start at 3 (the wiki example), can be raised or lowered manually up to 99, and Auto arcanes evaluates Kinship with 3 buffs. The controls are saved in the URL only when you change them. Secondary Shiver is additive on most weapons but multiplicative on the wiki-listed exceptions (Cyanex, Catchmoon, Epitaph/Prime, Seer/Kuva Seer, Sepulcrum, Tenet Spirex). Secondary Cryogenic applies 3 Cold stacks per Puncture; Secondary Encumber uses the exact per-shot formula with floor/frac status chance and multishot; Secondary Enervate groups pellets by shot with real stacks/reset and a 30/s cap in the simulation and uses its cycle-average crit chance in the search and discrete ranking. Shotgun Chipflip uses real 5 s buff timers in the simulation and exact prior-shot activation probabilities in the discrete ranking. Primary Frostbite/Blight, Conjunction Voltage, Primary Crux, Cascadia Flare, Primary Plated Round, Longbow Sharpshot, Melee Duplicate, kill-stack arcanes and dynamic Galvanized stacks are tracked per shot in the simulation and deterministic ranking. Secondary Dexterity, Secondary Irradiate and Secondary Targe are utility only here; Secondary Surge, Secondary Outburst and Primary Darkshot are not modelled.</li>
        <li>Weapons have 8 general slots plus one Exilus slot (it needs an Exilus Weapon Adapter). Only Exilus mods fit in the Exilus slot, and the wiki lists only utility mods there, so the slot does not change the time to kill; pick the one you prefer.</li>
        <li>Cannonade mods only fit semi-auto triggers and lock fire rate; Acuity mods lock multishot. Locked stats ignore every bonus and penalty.</li>
        <li>Armor reduces health damage by 90% × √(armor / 2700), capped at 2700 armor for 90%. Steel Path adds 100 levels and multiplies health and shields by 2.5.</li>
        <li>Incarnon Genesis: Strun, Mk1-Strun, Strun Wraith and Strun Prime have their own EVO2–EVO4 values in the evolution panel. EVO2 damage/multishot goes to Normal Attack and Incarnon Form (not the AoE row); EVO3 Rapid Reinforcement applies to the Normal form; EVO4 base critical chance applies to both forms, base status chance to Normal Attack and the listed Incarnon status chance to Incarnon Form. Blazing Barrel is counted at 5 stacks. Not modeled: weakpoint charge, transformation, the separate Incarnon magazine and EVO2 on the AoE row.</li>
        <li>Status chance above 100% is modeled like the game: floor(sc) guaranteed procs per hit plus the fraction as a chance of one extra proc (110% = 1 proc + 10% chance of 2). The analytic search uses the expected proc rate; the discrete ranking applies the same expected procs per pellet and shot with real timers; the shot-by-shot simulation rolls them exactly.</li>
        <li>Not modelled: shield gate, shield regeneration, area effects, enemy abilities, punch through and ammo pickups. Conditional mods whose condition is not a tracked combat event (Overcharge, Bulwark, Vendetta, Fractalized Reset, Exposure, Retaliation) are counted as active or at the value set in the arcane slot. Primary Blight counts only procs from this primary weapon; external sources are not included.</li>
      </ul>
    </details>
  );
}

function fmtGainValue(gain: number) {
  return Math.abs(gain) >= 1000 ? (gain / 1000).toFixed(1) + 'k' : gain.toFixed(1);
}
function fmtGainCi(ci: number | null) {
  if (ci == null || !Number.isFinite(ci)) return '';
  if (ci < 0.05) return '<0.1';
  return ci >= 1000 ? (ci / 1000).toFixed(1) + 'k' : ci.toFixed(1);
}
function MarginalPct({ est, horizon, running, noun = 'slot' }: { est?: MarginalEstimate; horizon: number; running: boolean; noun?: string }) {
  if (!est) return null;
  const ciText = fmtGainCi(est.ci);
  const ciTitle = ciText ? `±${ciText}` : 'not estimable yet';
  const title = est.gain == null
    ? `Simulated paired marginal could not be estimated: no paired run killed on both sides (${est.valid}/${est.runs} valid) at a ${horizon} s horizon with 5 warm-up kills.`
    : `Simulated paired marginal with the same shot-by-shot fightSim engine that chooses the build. This ${noun} changes kill-speed (effective DPS vs the same enemy) by ${est.gain >= 0 ? '+' : ''}${fmtGainValue(est.gain)}% relative to the same build without it (kill-speed ratio ${(1 + est.gain / 100).toFixed(2)}x). Computed run by run as T_without / T_with - 1 over ${est.runs} common-seed paired runs (${est.valid} valid; horizon ${horizon} s, 5 warm-up kills, trace off), 95% CI ${ciTitle} percentage points${est.atMax ? '; reached the 192-run cap' : est.converged ? '; confidence target reached' : ''}${running ? '; still refining' : ''}. Marginal contributions are not additive across slots and are not normalized to the unmodded weapon.`;
  const text = est.gain == null
    ? '(n/a % DPS)'
    : `(${est.gain >= 0 ? '+' : ''}${fmtGainValue(est.gain)}% DPS${ciText ? ` ±${ciText}` : ''})`;
  return <span className={`muted slot-pct${running ? ' refining' : ''}`} title={title}>{text}</span>;
}

export function BuildResultView({ snapshot, liveState, onArcChange, onArcStateChange, onAutoArcChange, onElemChange, onAutoElemChange, onExilusChange, onToggleOwned, onEnableAll }: Props) {
  const { state: snapState, result: R, loadMs } = snapshot;
  const w = R.w, cfg = R.built.cfg, ev = R.built.ev, sCfg = R.stock.cfg, sEv = R.stock.ev, e = R.enemy;
  const melee = w.slot === 'Melee';
  const kinboundActive = R.chosen.filter((x) => x.set === 'Kinbound').length >= 2;
  const sacrificialActive = R.chosen.filter((x) => x.set === 'Sacrificial').length >= 2;

  type MarginalState = { snapshot?: BuildSnapshot; running: boolean; data: Record<string, MarginalEstimate>; horizon: number };
  const [marginal, setMarginal] = useState<MarginalState>({ running: true, data: {}, horizon: 60 });
  // Ignore the previous snapshot's percentages during the render before its effect starts.
  const m: MarginalState = marginal.snapshot === snapshot ? marginal : { running: true, data: {}, horizon: marginal.horizon };
  // Every slot % DPS (including the Riven, arcane and progenitor bonus) is a paired Monte Carlo
  // marginal with the real fightSim engine, using the same seeds for the full build and each
  // variant that removes one element. Batches refine until the 95% CI meets absTol/relTol or 192 runs.
  useEffect(() => {
    let alive = true;
    const horizon = horizonForRate(R.built.ev.rate, 30, 300);
    const evalEnv = { T: horizon, shieldMech: !!snapState.shieldMech };
    const variants: MarginalVariant[] = [];
    for (let i = 0; i < 8; i++) {
      if (!R.chosen[i]) continue;
      const withoutMod = R.chosen.filter((_m, idx) => idx !== i);
      const wb = F.evaluateBuild(R.base, withoutMod, R.enemy, evalEnv, snapState.goal, R.opts);
      if (wb) variants.push({ key: `slot-${i}`, cfg: wb.cfg });
    }
    const snapArc = currentArcane(w, snapState.arc, snapState.arcState);
    if (snapArc && snapArc.modeled !== false && R.opts.arcane && R.opts.arcane.name === snapArc.name) {
      const wb = F.evaluateBuild(R.base, R.chosen, R.enemy, evalEnv, snapState.goal, Object.assign({}, R.opts, { arcane: null }));
      if (wb) variants.push({ key: 'arcane', cfg: wb.cfg });
    }
    if ((snapState.elemBonus || snapState.autoElem) && isAdversaryWeapon(w.name)) {
      const tmp: BuildState = { ...snapState, elemBonus: '', autoElem: false };
      const noEbCtx = context(w, tmp.idx, tmp);
      const wb = F.evaluateBuild(noEbCtx.base, R.chosen, R.enemy, evalEnv, snapState.goal, R.opts);
      if (wb) variants.push({ key: 'eb', cfg: wb.cfg });
    }
    setMarginal({ snapshot, running: true, data: {}, horizon });
    if (!variants.length) {
      setMarginal({ snapshot, running: false, data: {}, horizon });
      return () => { alive = false; };
    }
    runMarginalStudy({
      fullCfg: R.built.cfg, enemy: R.enemy, env: { shieldMech: !!snapState.shieldMech },
      variants, T: horizon, warmupKills: 5, initialRuns: 48, batchRuns: 24, maxRuns: 192,
      absTol: 0.5, relTol: 0.02, seed: 1,
      isCancelled: () => !alive,
      onProgress: (data) => { if (alive) setMarginal({ snapshot, running: true, data, horizon }); },
    }).then((res) => {
      if (alive && res) setMarginal({ snapshot, running: false, data: res, horizon });
    }).catch(() => {
      if (alive) setMarginal({ snapshot, running: false, data: {}, horizon });
    });
    return () => { alive = false; };
  }, [snapshot]);

  const slots: ReactNode[] = [];
  for (let i = 0; i < 8; i++) {
    const c = R.chosen[i];
    const pct = m.data[`slot-${i}`];
    const pctNode = pct ? <MarginalPct est={pct} horizon={m.horizon} running={m.running} noun={c && c.isRiven ? 'Riven' : 'mod'} /> : null;
    slots.push(
      <div key={i} className={`slot${c ? (c.isRiven ? ' riven-slot' : '') : ' empty-slot'}`}>
        <span className="n">SLOT {i + 1}{c && c.isRiven ? ' · RIVEN' : ''}</span>
        {c && c.isRiven ? (
          <>
            <span className="name">Your Riven{pctNode ? <> {pctNode}</> : null}</span>
            <span className="fx">{fxText(c, melee, kinboundActive, sacrificialActive) || 'no stats yet'}</span>
            <span className="muted" style={{ fontSize: '.78rem' }}>Locked in. Turn the Riven off above to remove it.</span>
          </>
        ) : c ? (
          <>
            <span className="name">{c.wiki ? <a className="wiki-link" href={c.wiki} target="_blank" rel="noopener noreferrer" title={`${c.name} on WARFRAME Wiki`}>{c.name}</a> : c.name}{c.verified ? '' : <span className="muted" title="Value not re-checked against the wiki"> ≈</span>}{pctNode ? <> {pctNode}</> : null}</span>
            <span className="fx" title={c.note || undefined}>{fxText(c, melee, kinboundActive, sacrificialActive)}</span>
            {disabled.has(c.name)
              ? <button type="button" className="own-btn on" onClick={() => onToggleOwned(c.name, true)}>I have it now</button>
              : <button type="button" className="own-btn" onClick={() => onToggleOwned(c.name, false)}>I don’t have this</button>}
          </>
        ) : (
          <span className="name">Free — no further gain from the mod library</span>
        )}
      </div>,
    );
  }

  const exOpts = exilusOptions(w, R.e);
  const curEx = exOpts.find((m) => m.name === liveState.exilus) || null;
  const exBlock = (
    <div className="slot exilus-slot">
      <span className="n">EXILUS SLOT</span>
      {exOpts.length ? (
        <>
          <ComboSelect
            id="exilusSel"
            label="Exilus mod"
            value={curEx ? curEx.name : ''}
            options={[
              { value: '', label: '— Empty —' },
              ...exOpts.map((m) => ({ value: m.name, label: m.name, disabled: m.modeled === false, reason: m.modeled === false ? (m.note || 'Not modeled') : undefined })),
            ]}
            itemNoun="mods"
            clearable={false}
            onChange={onExilusChange}
          />
          <span className="fx">{exilusInfo(curEx)}</span>
        </>
      ) : <span className="muted" style={{ fontSize: '.88rem' }}>No Exilus mods in the library for this weapon type yet.</span>}
      <span className="muted exilus-note">Needs an Exilus Weapon Adapter. Only Exilus mods fit here, and the wiki lists only utility mods (ammo, recoil, zoom, projectile speed…), so this slot does not change the time to kill.</span>
    </div>
  );

  const arcOpts = arcaneOptions(w);
  const arcCurrent = currentArcane(w, liveState.arc, liveState.arcState);
  const arcValue = arcCurrent ? arcCurrent.name : '';
  const arcChoices = [
    { value: '', label: '— None —' },
    ...arcOpts.map((a) => ({
      value: a.name,
      label: a.name,
      disabled: a.modeled === false || a.kind === 'unmodeled',
      reason: a.modeled === false || a.kind === 'unmodeled' ? (a.note || 'Not modeled') : undefined,
    })),
  ];
  const arcPctEst = arcCurrent && arcCurrent.modeled !== false && R.opts.arcane && R.opts.arcane.name === arcCurrent.name
    ? m.data.arcane
    : undefined;
  const arcBlock = (
    <div className="slot exilus-slot arcane-slot">
      <span className="n">ARCANE SLOT</span>
      {arcOpts.length ? (
        <ComboSelect
          id="arcSel"
          label="Arcane"
          value={arcValue}
          options={arcChoices}
          itemNoun="arcanes"
          clearable={false}
          className="arc-select"
          onChange={onArcChange}
        />
      ) : <span className="muted" style={{ fontSize: '.88rem' }}>No arcanes in the library for this weapon type yet. Add them to data/arcanes.</span>}
      {arcCurrent?.kind === 'conditionalCrit' ? (
        <div className="arc-controls">
          <Switch id="arcOverchargeChk" checked={liveState.arcState.overcharge} onChange={(v) => onArcStateChange({ overcharge: v })}>Overshields active</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'weakCrit' ? (
        <div className="arc-controls">
          <Switch id="arcAccuracyChk" checked={liveState.arcState.accuracy} onChange={(v) => onArcStateChange({ accuracy: v })}>Roll buff active (4 s)</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'ammoEfficiency' ? (
        <div className="arc-controls">
          <Switch id="arcAkimboChk" checked={liveState.arcState.akimbo} onChange={(v) => onArcStateChange({ akimbo: v })}>Sliding / aim gliding</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'baseDamage' ? (
        <div className="arc-controls">
          <Switch id="arcDauntlessChk" checked={liveState.arcState.dauntless} onChange={(v) => onArcStateChange({ dauntless: v })}>Overguard available</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'randomStatus' ? (
        <div className="arc-controls">
          <Switch id="arcScourgeChk" checked={liveState.arcState.scourge} onChange={(v) => onArcStateChange({ scourge: v })}>Combo below 6×</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'buffCrit' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcKinshipBuffs">
            <span>Active Warframe buffs</span>
            <input
              id="arcKinshipBuffs"
              className="input"
              type="number"
              min={0}
              max={ARC_KINSHIP_MAX_BUFFS}
              step={1}
              value={liveState.arcState.kinshipBuffs}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ kinshipBuffs: isFinite(v) ? Math.min(ARC_KINSHIP_MAX_BUFFS, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>Starts at 3 buffs (wiki example); Auto arcanes assumes 3 buffs.</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'warframeArmorDamage' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcBulwarkArmor">
            <span>Warframe armor</span>
            <input
              id="arcBulwarkArmor"
              className="input"
              type="number"
              min={0}
              max={ARC_WARFRAME_ARMOR_MAX}
              step={1}
              value={liveState.arcState.warframeArmor}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ warframeArmor: isFinite(v) ? Math.min(ARC_WARFRAME_ARMOR_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>0–1000 gives nothing; caps at 1500 armor (+500%).</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalMultishotEnergy' ? (
        <div className="arc-controls">
          <Switch id="arcPrimaryOverchargeChk" checked={liveState.arcState.primaryOverchargeActive} onChange={(v) => onArcStateChange({ primaryOverchargeActive: v })}>Energy above 90%</Switch>
          <label className="arc-number" htmlFor="arcPrimaryOverchargeEnergy">
            <span>Warframe max energy</span>
            <input
              id="arcPrimaryOverchargeEnergy"
              className="input"
              type="number"
              min={0}
              max={ARC_OVERCHARGE_ENERGY_MAX}
              step={1}
              value={liveState.arcState.primaryOverchargeEnergy}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ primaryOverchargeEnergy: isFinite(v) ? Math.min(ARC_OVERCHARGE_ENERGY_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>Caps at 1000 max energy (+350% multishot).</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalMultishotReload' ? (
        <div className="arc-controls">
          <Switch id="arcVendettaChk" checked={liveState.arcState.vendettaClose} onChange={(v) => onArcStateChange({ vendettaClose: v })}>Kill within 5 m (sustained)</Switch>
          <span className="muted" style={{ fontSize: '.76rem' }}>Assumes the 15 s buff is refreshed; actual distance/kills are not simulated.</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalReload' ? (
        <div className="arc-controls">
          <Switch id="arcFractalChk" checked={liveState.arcState.fractalResetActive} onChange={(v) => onArcStateChange({ fractalResetActive: v })}>Ability cast in last 5 s</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalElement' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcExposureStacks">
            <span>Ability cast stacks</span>
            <input
              id="arcExposureStacks"
              className="input"
              type="number"
              min={0}
              max={ARC_EXPOSURE_MAX_STACKS}
              step={1}
              value={liveState.arcState.meleeExposureStacks}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ meleeExposureStacks: isFinite(v) ? Math.min(ARC_EXPOSURE_MAX_STACKS, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>+60% Corrosive damage per stack (max 4 = +240%).</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'shieldDamage' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcRetaliationShields">
            <span>Current shields</span>
            <input
              id="arcRetaliationShields"
              className="input"
              type="number"
              min={0}
              max={ARC_RETALIATION_SHIELDS_MAX}
              step={200}
              value={liveState.arcState.retaliationShields}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ retaliationShields: isFinite(v) ? Math.min(ARC_RETALIATION_SHIELDS_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <label className="arc-number" htmlFor="arcRetaliationOvershields">
            <span>Current overshields</span>
            <input
              id="arcRetaliationOvershields"
              className="input"
              type="number"
              min={0}
              max={ARC_RETALIATION_OVERSHIELDS_MAX}
              step={200}
              value={liveState.arcState.retaliationOvershields}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ retaliationOvershields: isFinite(v) ? Math.min(ARC_RETALIATION_OVERSHIELDS_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>30% per 200 shields, 15% per 200 overshields; additive with Pressure Point.</span>
        </div>
      ) : null}
      <span className="fx">
        {arcaneInfo(w, arcValue, liveState.arcState)}
        {arcValue && ARCANES_DATA.arcanes.find((a) => a.name === arcValue)?.wiki ? (
          <> <a className="wiki-link" href={ARCANES_DATA.arcanes.find((a) => a.name === arcValue)!.wiki} target="_blank" rel="noopener noreferrer" title={`${arcValue} on WARFRAME Wiki`}>Wiki ↗</a></>
        ) : null}
      </span>
      <label style={{ marginLeft: 8, fontSize: '.85rem' }}>
        <input type="checkbox" checked={liveState.autoArc} onChange={(ev2) => onAutoArcChange(ev2.target.checked)} /> Auto arcanes
      </label>
      {arcPctEst ? <MarginalPct est={arcPctEst} horizon={m.horizon} running={m.running} noun="arcane" /> : null}
      <span className="muted exilus-note">Needs an Arcane Adapter.</span>
    </div>
  );

  const elOrder = R.chosen.filter((x) => x.elem);
  const elems = cfg.elemResult.map((r: any) => r.parts.length > 1 ? `${r.type} (${r.parts.join(' + ')})` : r.type);
  const natives = ['Heat', 'Cold', 'Electricity', 'Toxin'].filter((k) => R.base.share[k] > 0);
  const setLines = setSummary(R.chosen);
  const sT = fmtTtk(sEv.ttk, sEv.capped), bT = fmtTtk(ev.ttk, ev.capped);
  const lift = R.evNone.rate > 0 ? (ev.rate / R.evNone.rate - 1) * 100 : 0;

  const compareRows: ReactNode[] = [
    <tr key="ttk" className="key">
      <td>Time to kill</td><td>{sT}</td><td>{bT}</td>
      <td>{isFinite(sEv.ttk) && isFinite(ev.ttk) && sEv.ttk > ev.ttk * 1.0005 ? <span className="up">{fmt((ev.ttk / sEv.ttk - 1) * 100, 0)}%</span> : <span className="muted">—</span>}</td>
    </tr>,
    <CompareRow key="kpm" label="Kills per minute" a={60 * sEv.rate} b={60 * ev.rate} f={(v) => fmt(v, v < 10 ? 2 : 1)} />,
    <CompareRow key="dps" label="Effective DPS vs this enemy" a={e.pool * sEv.rate} b={e.pool * ev.rate} f={(v) => fmt(v, 0)} />,
    <CompareRow key="procs" label="Status procs / s" a={sCfg.lam} b={cfg.lam} f={(v) => fmt(v, 2)} />,
    <CompareRow key="crits" label="Critical hits / s" a={Math.min(1, sCfg.cc) * sCfg.rate * sCfg.P} b={Math.min(1, cfg.cc) * cfg.rate * cfg.P} f={(v) => fmt(v, 2)} />,
    <CompareRow key="cc" label="Crit chance" a={sCfg.cc} b={cfg.cc} f={(v) => pct(v, 1)} />,
    <CompareRow key="cm" label="Crit multiplier" a={sCfg.cm} b={cfg.cm} f={(v) => fmt(v, 2) + '×'} />,
    <CompareRow key="sc" label="Status chance" a={sCfg.sc} b={cfg.sc} f={(v) => pct(v, 1)} />,
  ];
  if (!melee) compareRows.push(<CompareRow key="pellets" label="Pellets per shot" a={sCfg.P} b={cfg.P} f={(v) => fmt(v, 2)} />);
  compareRows.push(<CompareRow key="rate" label={melee ? 'Attack speed' : 'Fire rate'} a={sCfg.rate} b={cfg.rate} f={(v) => fmt(v, 2)} />);
  if (cfg.mag) {
    compareRows.push(<CompareRow key="mag" label="Magazine" a={sCfg.mag} b={cfg.mag} f={(v) => fmt(v, 0)} />);
    compareRows.push(<CompareRow key="reload" label="Reload time (s)" a={sCfg.reload} b={cfg.reload} f={(v) => fmt(v, 2)} lower />);
  }

  let headline: ReactNode = (
    <>
      Status effects make this build kill <strong style={{ color: 'var(--text)' }}>{fmt(lift, 0)}%</strong> faster ({fmtTtk(R.evNone.ttk, R.evNone.capped)} → {bT}).
      {ev.capped ? ' This enemy is too tough to kill in 10 minutes with this weapon, so the time is an extrapolation.' : ''}
    </>
  );
  if (R.evNoArc) {
    const gainArc = R.evNoArc.rate > 0 ? (ev.rate / R.evNoArc.rate - 1) * 100 : 0;
    if (cfg.arcCrit) {
      headline = (
        <>
          {headline} {snapState.arc} raises this build’s average crit chance from <strong style={{ color: 'var(--text)' }}>{pct(cfg.cc, 0)}</strong> to <strong style={{ color: 'var(--text)' }}>{pct(cfg.ccAvg, 0)}</strong> and makes it kill <strong style={{ color: 'var(--text)' }}>{fmt(gainArc, 0)}%</strong> faster ({fmtTtk(R.evNoArc.ttk, R.evNoArc.capped)} → {bT}). Its gain is largest when your own crit chance is low and shrinks as it rises, so it can replace crit chance mods.
        </>
      );
    } else {
      headline = (
        <>
          {headline} {snapState.arc} makes it kill <strong style={{ color: 'var(--text)' }}>{fmt(gainArc, 0)}%</strong> faster ({fmtTtk(R.evNoArc.ttk, R.evNoArc.capped)} → {bT}); you keep about <strong style={{ color: 'var(--text)' }}>{fmt(ev.arcStart || 0, 1)}</strong> stacks when each fight starts ({fmt(ev.arcAvg || 0, 1)} on average during it).
        </>
      );
    }
  }

  const statusTypes = S.TYPES.filter((k) => cfg.lamT[k] > 1e-6).sort((a, b) => (R.contrib[b] || 0) - (R.contrib[a] || 0));
  const per = R.steady ? R.steady.perType : {};

  const off = R.modelled.filter((x) => disabled.has(x.name));
  const unused = MODS_DATA.families[R.fam].mods.filter((x) => x.modeled === false);

  return (
    <div>
      <div className="weapon-head">
        <div>
          <h2>{w.name}</h2>
          <div className="meta"><WeaponBadges weapon={w} /><span>{w.cls || ''}</span></div>
        </div>
        <Link className="btn btn-ghost" to={`/detail?weapon=${encodeURIComponent(w.name)}&slot=${w.slot}`}>View full stats</Link>
      </div>
      {loadMs ? <p className="muted" style={{ fontSize: '.85rem', marginTop: 6 }}>Calculated in {(loadMs / 1000).toFixed(1)} s</p> : null}
      <ExhBanner R={R} exhEnabled={snapState.exh} />
      <EnemyPanel result={R} state={snapState} />

      <div className="build-layout one">
        {isAdversaryWeapon(w.name) ? (
        <section className="panel">
          <h3>Progenitor Elemental Bonus (Kuva / Coda / Tenet)</h3>
          <div className="scenario">
            <div className="levelbox">
              <span>Progenitor element</span>
              <ComboSelect
                id="elemBonusSel"
                label="Progenitor elemental bonus"
                value={liveState.elemBonus}
                options={[
                  { value: '', label: '- None -' },
                  ...['Impact', 'Heat', 'Cold', 'Electricity', 'Toxin', 'Magnetic', 'Radiation'].map((el) => ({ value: el, label: el })),
                ]}
                itemNoun="elements"
                clearable={false}
                onChange={onElemChange}
              />
            </div>
            <label className="switch">
              <input type="checkbox" id="autoElemChk" checked={liveState.autoElem} onChange={(ev2) => onAutoElemChange(ev2.target.checked)} />
              <span className="track" /> Auto progenitor bonus
            </label>
            {liveState.elemBonus || liveState.autoElem ? <MarginalPct est={m.data.eb} horizon={m.horizon} running={m.running} noun="progenitor bonus" /> : null}
          </div>
          <p className="muted" style={{ margin: '8px 0 0', fontSize: '.84rem' }}>Kuva / Coda / Tenet weapons roll a 25%–60% progenitor bonus of one element based on the weapon's base damage. This calculator uses the maximum 60% as extra base damage of the selected element.</p>
        </section>
        ) : null}

        <section className="panel">
          <h3>Recommended mods · Fastest kill</h3>
          <div className="slots" data-marginal={m.running ? 'running' : 'done'}>{slots}{exBlock}{arcBlock}</div>
          <p className="muted slot-pct-note" style={{ margin: '10px 0 0', fontSize: '.82rem' }}>
            {m.running
              ? `Simulating paired % DPS per slot with fightSim (${m.horizon} s horizon, 5-kill warm-up, up to 192 runs)…`
              : `% DPS on each slot is a paired simulated marginal: kill-speed gain of this build versus the same build without that slot (effective DPS scales by the same factor; horizon ${m.horizon} s, 5-kill warm-up, 95% CI in each tooltip). It is not additive across slots.`}
          </p>
          {elOrder.length ? (
            <p className="muted" style={{ marginTop: 14, fontSize: '.9rem' }}>
              Slots are read left to right, top to bottom. {elOrder.length > 1 ? <>Place the elemental mods in this order: <strong style={{ color: 'var(--text)' }}>{elOrder.map((x) => x.name).join(' → ')}</strong>. </> : null}
              Resulting elements: <strong style={{ color: 'var(--text)' }}>{elems.join(' · ')}</strong>.
              {natives.length ? ` This weapon’s innate ${natives.join(' + ')} counts as a 9th slot and joins the combination.` : ''}
            </p>
          ) : null}
          {setLines.map((x) => (
            <p key={x.name} className="muted" style={{ marginTop: 10, fontSize: '.9rem' }}>
              <strong style={{ color: 'var(--text)' }}>{x.name} set</strong>
              {x.wiki ? <> <a className="wiki-link" href={x.wiki} target="_blank" rel="noopener noreferrer" title={`${x.name} set on WARFRAME Wiki`}>Set wiki ↗</a></> : null}
              {' '}· {x.n} of {x.of} pieces on this weapon (Warframe pieces add to the count): {x.text}. {x.affects ? 'This bonus is included in the calculation.' : `Not counted: ${x.why}`}
            </p>
          ))}
        </section>

        <section className="panel">
          <h3>Stock vs. built</h3>
          <table className="cmp">
            <thead><tr><th scope="col">Stat</th><th scope="col">Stock</th><th scope="col">Built</th><th scope="col">Change</th></tr></thead>
            <tbody>{compareRows}</tbody>
          </table>
          <p className="muted" style={{ margin: '14px 0 0', fontSize: '.92rem' }}>{headline}</p>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 20 }}>
        <h3>Status effects against this enemy</h3>
        {statusTypes.length ? (
          <>
            <div className="table-scroll" style={{ maxHeight: 'none' }}>
              <table className="lib">
                <thead><tr><th>Status</th><th>Proc share</th><th>Procs/s</th><th>Avg stacks</th><th>Effect</th><th className="num">Kill speed gained</th></tr></thead>
                <tbody>
                  {statusTypes.map((k) => {
                    const c = R.contrib[k] || 0;
                    const stacks = per[k] ? fmt(per[k].stacks, 1) : <span className="muted">—</span>;
                    return (
                      <tr key={k}>
                        <td><strong>{k}</strong></td>
                        <td>{fmt(cfg.w[k] * 100, 0)}%</td>
                        <td>{fmt(cfg.lamT[k], 2)}</td>
                        <td>{stacks}</td>
                        <td>{effectNow(k, R)}</td>
                        <td className="num">{c > 0.0005 ? '+' + fmt(c * 100, 0) + '%' : <span className="muted">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="muted" style={{ margin: '12px 0 0', fontSize: '.88rem' }}>“Proc share” is how often each damage type is picked when a status procs. “Kill speed gained” compares this build with the same build if that status never procced, so it includes buffs like Viral, Corrosive and Magnetic.</p>
          </>
        ) : <p className="muted" style={{ paddingTop: 12 }}>This build barely procs any status effects (status chance {pct(cfg.sc, 1)}).</p>}
      </section>

      <SimPanel snapshot={snapshot} />

      <section className="panel owned-panel" style={{ marginTop: 20 }}>
        <h3 tabIndex={-1}>Mods you don’t own{off.length ? ` (${off.length})` : ''}</h3>
        {off.length ? (
          <>
            <p className="muted" style={{ margin: '12px 0 0', fontSize: '.92rem' }}>The autobuild skips these. Select one when you get it to bring it back.</p>
            <div className="chips">
              {off.map((x) => <button key={x.name} type="button" className="chip chip-disabled" title="Disabled: you marked this mod as not owned. The autobuild skips it until you enable it again." onClick={() => onToggleOwned(x.name, true)}>{x.name} · I have it now</button>)}
            </div>
            <p style={{ marginTop: 14 }}><button type="button" className="btn btn-ghost btn-sm" onClick={onEnableAll}>I have all of them</button></p>
          </>
        ) : <p className="muted" style={{ margin: '12px 0 0', fontSize: '.92rem' }}>None. Use “I don’t have this” on any recommended mod and the autobuild will pick the next best one.</p>}
      </section>

      <div className="notice">
        <strong>Estimate, not a game-accurate simulator.</strong> Uses max-rank standard mods only and ignores mod capacity, polarities and enemy abilities. Enemy base stats come from the wiki; the scaling formulas were derived by the community from in-game testing. Mod values marked ≈ were not re-checked against the wiki.
      </div>
      <HowItWorks />
      <details className="how">
        <summary>Mod library · {MODS_DATA.families[R.fam].label}</summary>
        <h4 style={{ margin: '6px 0 10px' }}>Used by the autobuild ({R.modelled.length})</h4>
        <div className="table-scroll" style={{ maxHeight: 420 }}><ModLibrary list={R.modelled} result={R} cond={liveState.cond} weak={liveState.weak} onToggleOwned={onToggleOwned} /></div>
        {unused.length ? (
          <>
            <h4 style={{ margin: '18px 0 10px' }}>Listed but not used ({unused.length})</h4>
            <p className="muted" style={{ margin: '0 0 10px', fontSize: '.9rem' }}>Utility mods or mods without a verified value. They can’t be scored reliably, so the autobuild ignores them.</p>
            <div className="table-scroll" style={{ maxHeight: 420 }}><ModLibrary list={unused} result={R} cond={liveState.cond} weak={liveState.weak} onToggleOwned={onToggleOwned} /></div>
          </>
        ) : null}
      </details>
    </div>
  );
}

type SimState =
  | { status: 'loading' }
  | { status: 'ready'; sim: ReturnType<typeof F.fightSim>; runs: number; ms: number }
  | { status: 'error'; message: string };
function SimPanel({ snapshot }: { snapshot: BuildSnapshot }) {
  const { result: R, state: snapState } = snapshot;
  const [sim, setSim] = useState<SimState>({ status: 'loading' });
  const [seed, setSeed] = useState(1);
  const T = snapState.T;

  useEffect(() => {
    let alive = true;
    setSim({ status: 'loading' });
    const runs = T >= 120 ? 60 : 120;
    const t0 = performance.now();
    const timer = window.setTimeout(() => {
      if (!alive) return;
      try {
        const sim = F.fightSim(R.built.cfg, R.enemy, { T, shieldMech: !!snapState.shieldMech }, runs, seed);
        if (alive) setSim({ status: 'ready', sim, runs, ms: Math.round(performance.now() - t0) });
      } catch (err) {
        if (alive) setSim({ status: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    }, 20);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [snapshot, T, seed, R.built.cfg, R.enemy, snapState.shieldMech]);

  const bc = R.built.cfg;
  const buffRows = sim.status === 'ready' ? dynamicBuffReport(bc, sim.sim.buffStats || sim.sim.changedStats) : [];
  const rows = buffRows.map((r) => (
    <span key={r.key} className="stack" title={r.hint}>{r.name}: {r.head} = {r.detail}</span>
  ));
  const ttk = R.built.ev.ttk;
  return (
    <section className="panel" style={{ marginTop: 20 }}>
      <h3>Fight simulation · {T >= 120 ? T / 60 + ' min' : T + ' s'}</h3>
      {sim.status === 'loading' ? <p className="muted" style={{ paddingTop: 12 }}>Running simulation…</p> : null}
      {sim.status === 'error' ? <p role="alert" className="muted" style={{ paddingTop: 12 }}>Simulation failed: {sim.message}</p> : null}
      {sim.status === 'ready' ? (
        <>
          <div className="simstats">
            <div><span>Kills in {T >= 120 ? T / 60 + ' min' : T + ' s'}</span><strong>{fmt(sim.sim.kills, 1)}</strong><small>{sim.sim.killsP10}–{sim.sim.killsP90} typical</small></div>
            <div><span>Time to kill (simulated)</span><strong>{sim.sim.ttk === null ? 'no kills' : fmtTtk(sim.sim.ttk)}</strong>{sim.sim.firstTtk !== null ? <small>first kill {fmtTtk(sim.sim.firstTtk)}</small> : null}{sim.sim.killedRuns < 1 && sim.sim.ttk !== null ? <small>only in {fmt(sim.sim.killedRuns * 100, 0)}% of runs</small> : null}</div>
            <div><span>Time to kill (model)</span><strong>{fmtTtk(ttk, R.built.ev.capped)}</strong></div>
            <div><span>Kills (model)</span><strong>{fmt(T / ttk, 1)}</strong></div>
            {sim.sim.trace?.summary ? (() => {
              const sm = sim.sim.trace.summary;
              const d = sm.damage || {};
              const dealt = (d.direct || 0) + (d.dot || 0) + (d.arcane || 0) + (d.blast || 0) + (d.magnetic || 0);
              const reloads = sim.sim.trace.reloads || [];
              return (<>
                <div><span>Effective damage / s (avg)</span><strong>{fmt(dealt / T, 0)}</strong><small>run #1: {fmt((sim.sim.dmgPerSec || []).reduce((a, b) => a + b, 0) / T, 0)}/s</small></div>
                <div><span>Crit rate</span><strong>{pct(sm.critRate || 0, 1)}</strong><small>{fmt(sm.shots || 0, 0)} shots / run</small></div>
                <div><span>Reloads (run #1)</span><strong>{reloads.length}</strong><small>{fmt(sm.reloadTime || 0, 1)} s reloading / run</small></div>
              </>);
            })() : null}
          </div>
          {rows.length ? <div className="stackstats"><span style={{ fontWeight: 'bold' }}>Stacks reached during simulation (all {sim.runs} runs):</span> {rows}</div> : null}
          <FightChart sim={sim.sim} />
          {sim.sim.trace?.summary?.damage ? (() => {
            const d = sim.sim.trace.summary.damage;
            const dealt = (d.direct || 0) + (d.dot || 0) + (d.arcane || 0) + (d.blast || 0) + (d.magnetic || 0) || 1;
            const pc = (v: number) => fmt(100 * (v || 0) / dealt, 1) + '%';
            return <p className="muted" style={{ fontSize: '.84rem', margin: '6px 0 2px' }}>Damage dealt (avg run): direct hits {fmt(d.direct || 0, 0)} ({pc(d.direct)}) · DoT ticks {fmt(d.dot || 0, 0)} ({pc(d.dot)}) · Blast {fmt(d.blast || 0, 0)} ({pc(d.blast)}) · Magnetic break {fmt(d.magnetic || 0, 0)} ({pc(d.magnetic)}) · Cascadia Empowered {fmt(d.arcane || 0, 0)} ({pc(d.arcane)})</p>;
          })() : null}
          <p className="muted" style={{ fontSize: '.86rem', margin: '6px 0 12px' }}>{sim.runs} simulated fights ({sim.ms} ms). The cards and stack list summarize all runs: each stack row shows the observed min–max across every run, the buff cap, and the exact stat range at those stacks (plus the cap value when it was not reached; hover for the full rule). The chart shows representative run #1 with exact shot, reload, proc and DoT-tick event timing. Kill marks are numbered; gold bands are reloads. The enemy respawns at once after each kill with fresh target statuses while your stacks persist. Time to kill (simulated) averages the intervals between kills (first kill separately), so it is usually slightly higher than the deterministic model because random rolls lose damage to overkill and clump procs{snapState.shieldMech ? '; the enemy shield gate and recharge switch is on' : ''}.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSeed((s) => (s * 7919 + 13) % 1000003)}>Run again</button>
        </>
      ) : null}
    </section>
  );
}
