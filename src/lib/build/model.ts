/* Build optimizer and configuration logic, ported from vanilla build.js.
 * State is passed in explicitly; UI concerns live in React components. */
import { ARCANES_DATA, ENEMIES_DATA, INCARNON_DATA, MODS_DATA } from '../../data';
import type { EvolutionPerk, IncarnonWeapon, Mod, ModSet, WeaponEntry } from '../../types/warframe';
import type { ArcaneState } from './types';
import * as S from '../../engines/sim';
import * as F from '../../engines/fight';
import * as EN from '../../engines/enemy';
import { horizonForRate, raceMonteCarlo } from '../../engines/precision';
import { calc, type Weapon } from '../catalog';
import type { BudgetKey, BuildContext, BuildOpts, BuildResult, BuildState, EnemyConfig, ExhaustiveHandle, ExhaustiveInfo, ExhaustiveUi, Goal, RivenState } from './types';

export const SLOT_COUNT = 8;
export const MAX_ELEMENTS = 4;

export const GOALS: Record<Goal, { label: string; hint: string }> = {
  dps: { label: 'Fastest kill', hint: 'Shortest time to kill the chosen enemy, counting every status effect.' },
};
export const TIMES = [30, 60, 120, 300];
export const BUDGETS: Record<BudgetKey, { label: string; combos: number }> = {
  fast: { label: 'Fast', combos: 3e5 },
  deep: { label: 'Deep', combos: 3e6 },
  max: { label: 'Maximum', combos: 3e7 },
  all: { label: 'Complete', combos: Infinity },
};

const ARC = ARCANES_DATA.arcanes || [];
const LIB = MODS_DATA.families;
const INC = INCARNON_DATA.weapons || {};
const ED = ENEMIES_DATA;

/* Akimbo Slip Shot is restricted to Dual Pistols, Dual Shotguns and (Prisma) Dual Decurions (not Exalted weapons). */
const DUAL_SECONDARY = new Set([
  'Afuris', 'Afuris Prime', 'Akarius', 'Akarius Prime', 'Akbolto', 'Akbolto Prime', 'Akjagara', 'Akjagara Prime',
  'Aklato', 'Aklex', 'Aklex Prime', 'Akmagnus', 'Akmagnus Prime', 'Aksomati', 'Aksomati Prime', 'Aksondol',
  'Akstiletto', 'Akstiletto Prime', 'Akvasto', 'Akvasto Prime', 'Akzani', 'Dex Furis', 'Dual Cestra',
  'Dual Coda Torxica', 'Dual Toxocyst', 'Kuva Twin Stubbas', 'Prisma Twin Gremlins', 'Secura Dual Cestra',
  'Telos Akbolto', 'Tenet Diplos', 'Twin Grakatas', 'Twin Gremlins', 'Twin Vipers', 'Twin Vipers Wraith',
  'Akbronco', 'Akbronco Prime', 'Twin Kohmak', 'Twin Rogga',
]);

export const ARC_KINSHIP_MAX_BUFFS = 99;
export const ARC_KINSHIP_DEFAULT_BUFFS = 3;
export const ARC_WARFRAME_ARMOR_MAX = 1500;
export const ARC_OVERCHARGE_ENERGY_MAX = 1000;
export const ARC_EXPOSURE_MAX_STACKS = 4;
export const ARC_RETALIATION_SHIELDS_MAX = 2800;
export const ARC_RETALIATION_OVERSHIELDS_MAX = 1600;

export const DEFAULT_ARC_STATE: ArcaneState = {
  overcharge: true, accuracy: true, akimbo: true, dauntless: true, scourge: true, kinshipBuffs: ARC_KINSHIP_DEFAULT_BUFFS,
  primaryOverchargeActive: true, primaryOverchargeEnergy: ARC_OVERCHARGE_ENERGY_MAX,
  warframeArmor: ARC_WARFRAME_ARMOR_MAX,
  vendettaClose: true,
  fractalResetActive: true,
  meleeExposureStacks: ARC_EXPOSURE_MAX_STACKS,
  retaliationShields: ARC_RETALIATION_SHIELDS_MAX,
  retaliationOvershields: ARC_RETALIATION_OVERSHIELDS_MAX,
};

/* Auto arcanes searches Secondary Kinship with the wiki's 3-buff example, without using a custom manual count.
 * Selecting Kinship manually still uses the Active Warframe buffs value from the arcane slot (0-99). */
export function autoArcConditionState(arcState: ArcaneState): ArcaneState {
  return { ...arcState, kinshipBuffs: ARC_KINSHIP_DEFAULT_BUFFS };
}

/* Secondary Shiver is additive with base damage mods on most weapons, but multiplicative on these wiki-listed weapons. */
const SHIVER_MULTIPLICATIVE = new Set(['Cyanex', 'Catchmoon', 'Epitaph', 'Epitaph Prime', 'Seer', 'Kuva Seer', 'Sepulcrum', 'Tenet Spirex']);

const STORE_KEY = 'wf-disabled-mods';
export const disabled = new Set<string>();
try {
  if (typeof localStorage !== 'undefined') JSON.parse(localStorage.getItem(STORE_KEY) || '[]').forEach((n: string) => disabled.add(n));
} catch { /* storage unavailable */ }
export function saveDisabled() { try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(disabled))); } catch { /* storage unavailable */ } }

export const RV_FIELDS: Array<[string, string]> = [
  ['dmg', 'rvdmg'], ['cc', 'rvcc'], ['cd', 'rvcd'], ['sc', 'rvsc'], ['ms', 'rvms'], ['fr', 'rvfr'], ['rl', 'rvrl'], ['mag', 'rvmag'],
  ['dur', 'rvdur'], ['impact', 'rvimp'], ['puncture', 'rvpun'], ['slash', 'rvsla'], ['elv', 'rvelv'], ['facv', 'rvfacv'],
];
export function rvNum(rv: RivenState, k: string) { const v = parseFloat(rv.stats[k]); return isFinite(v) ? v / 100 : 0; }
export function rivenMod(rv: RivenState): Mod | null {
  if (!rv.on) return null;
  const m: Mod = { name: 'Your Riven', category: 'Riven', verified: true, isRiven: true };
  [['dmg', 'dmg'], ['cc', 'cc'], ['cd', 'cd'], ['sc', 'sc'], ['ms', 'ms'], ['fr', 'fr'], ['rl', 'rl'], ['mag', 'mag'], ['dur', 'dur'], ['impact', 'impact'], ['puncture', 'puncture'], ['slash', 'slash']]
    .forEach((p) => { const v = rvNum(rv, p[0]); if (v) m[p[1]] = v; });
  if (rv.el && rvNum(rv, 'elv')) { m.elem = rvNum(rv, 'elv'); m.element = rv.el as Mod['element']; m.type = 'elem'; }
  if (rv.fac && rvNum(rv, 'facv')) { m.faction = rv.fac; m.fdmg = rvNum(rv, 'facv'); }
  return m;
}

export function familyFor(w: Weapon) {
  if (w.slot === 'Melee') return 'melee';
  if (w.slot === 'Secondary') return 'pistol';
  return w.cls === 'Shotgun' ? 'shotgun' : 'rifle';
}
function modOnWeapon(x: Mod, w: Weapon) {
  if (x.requiresWeapon && x.requiresWeapon !== w.name) return false;
  if (x.requiresWeapons && !x.requiresWeapons.includes(w.name)) return false;
  if (x.excludeWeapons && x.excludeWeapons.includes(w.name)) return false;
  if (x.onlyClasses && !x.onlyClasses.includes(w.cls)) return false;
  if (x.excludeClasses && x.excludeClasses.includes(w.cls)) return false;
  return true;
}
export function forcedModOptions(w: Weapon) {
  const fam = familyFor(w), modelled = (LIB[fam] && LIB[fam].mods) || [];
  return modelled.filter((x) => x.modeled !== false && !disabled.has(x.name) && modOnWeapon(x, w)).map((x) => x.name).filter(Boolean);
}
/* Force-mod dropdown choices, including disabled entries so their reason can be shown on hover. */
export function forcedModChoices(w: Weapon) {
  const fam = familyFor(w), list = (LIB[fam] && LIB[fam].mods) || [];
  return list
    .filter((x) => modOnWeapon(x, w))
    .map((x) => ({
      name: x.name,
      disabled: x.modeled === false || disabled.has(x.name),
      reason: x.modeled === false ? ('Not modeled' + (x.note ? ': ' + x.note : '')) : (disabled.has(x.name) ? 'Disabled: marked as not owned in Mods you don\u2019t own.' : undefined),
    }))
    .filter((x) => x.name);
}
/* set bonuses: how many pieces of each set the build uses (weapon pieces only; Warframe pieces add to the count) */
export function setSummary(mods: Mod[]) {
  const sets: Record<string, ModSet> = MODS_DATA.sets || {}, count: Record<string, number> = {};
  const out: Array<{ name: string; n: number; of: number; text: string; affects: boolean; why: string; wiki: string }> = [];
  mods.forEach((m) => { if (m.set) count[m.set] = (count[m.set] || 0) + 1; });
  Object.keys(count).forEach((name) => {
    const s = sets[name]; if (!s) return;
    const t = s.tiers[Math.min(count[name], s.tiers.length) - 1];
    out.push({ name, n: count[name], of: s.pieces, text: s.tierText.replace('{t}', t), affects: !!s.affectsWeaponDamage, why: s.why, wiki: s.wiki || '' });
  });
  return out;
}

/* Arcane slot */
function arcaneFits(a: any, w: Weapon) {
  if (a.requiresDual && !DUAL_SECONDARY.has(w.name)) return false;
  if (a.slot === 'Longbow') return w.slot === 'Primary' && w.cls === 'Bow';
  if (a.slot === w.slot) return true;
  return a.slot === 'Shotgun' && w.slot === 'Primary' && w.cls === 'Shotgun';
}
export function arcaneOptions(w: Weapon) { return ARC.filter((a) => arcaneFits(a, w)); }
export function currentArcane(w: Weapon, arcName: string, arcState: ArcaneState = DEFAULT_ARC_STATE): any {
  const a = arcaneOptions(w).filter((x) => x.name === arcName)[0];
  if (!a) return null;
  const r = a.ranks[0];   // max rank only
  const st = Object.assign({}, DEFAULT_ARC_STATE, arcState);
  if (a.kind === 'unmodeled' || a.modeled === false) return { name: a.name, kind: 'unmodeled', modeled: false, note: a.note || '' };
  if (a.kind === 'utility') return { name: a.name, kind: 'utility', note: a.note || '' };
  if (a.kind === 'critStacks') return { name: a.name, kind: 'critStacks', bonus: a.critPerHit, reset: r.resetBigCrits };
  if (a.kind === 'flatOnProc') return { name: a.name, kind: 'flatOnProc', flat: r.flatDamage || 0 };
  if (a.kind === 'flareStacks') { const maxStacks = Math.round((r.maxDamage || 0) / Math.max(r.damagePerStack || 0.01, 0.01)); return { name: a.name, kind: 'flareStacks', per: r.damagePerStack || 0, max: maxStacks, dur: a.durationS || 10 }; }
  if (a.kind === 'conditionalCrit') return { name: a.name, kind: 'conditionalCrit', bonus: st.overcharge ? (r.bonus || 0) : 0, baseBonus: r.bonus || 0, active: st.overcharge };
  if (a.kind === 'weakCrit') return { name: a.name, kind: 'weakCrit', bonus: st.accuracy ? (r.critChance || 0) : 0, baseBonus: r.critChance || 0, dur: a.durationS || 4, active: st.accuracy };
  if (a.kind === 'buffCrit') { const perBuff = r.critChancePerBuff || 0.2004, buffs = Math.max(0, Math.floor(st.kinshipBuffs)); return { name: a.name, kind: 'buffCrit', perBuff, buffs, bonus: perBuff * buffs }; }
  if (a.kind === 'outburst') { const per = r.critChancePerCombo || 0.2, perCd = r.critDamagePerCombo || per, combo = r.combo || 12; return { name: a.name, kind: 'outburst', bonus: per * combo, bonusCd: perCd * combo, combo, dur: a.durationS || 30 }; }
  if (a.kind === 'ammoEfficiency') return { name: a.name, kind: 'ammoEfficiency', ammoEff: st.akimbo ? (r.ammoEfficiency || 0) : 0, baseAmmoEff: r.ammoEfficiency || 0, active: st.akimbo, modeled: a.modeled || false };
  if (a.kind === 'chipflip') return { name: a.name, kind: 'chipflip', pellets: r.pellets || 3, critChance: r.critChance || 1.5, critDamage: r.critDamage || 1.5, dur: r.durationS || 5 };
  if (a.kind === 'randomStatus') return { name: a.name, kind: 'randomStatus', chance: st.scourge ? (r.chance || 0.15) : 0, baseChance: r.chance || 0.15, statuses: r.statuses || 7, active: st.scourge };
  if (a.kind === 'encumber') return { name: a.name, kind: 'encumber', chance: r.chance || 0.24 };
  if (a.kind === 'punctureCold') return { name: a.name, kind: 'punctureCold', stacks: r.coldStacks || 3, radius: r.radius || 15 };
  if (a.kind === 'shiver') return { name: a.name, kind: 'shiver', per: r.damagePerStack || 0.45, maxStacks: 10, mult: SHIVER_MULTIPLICATIVE.has(w.name) };
  if (a.kind === 'surge') return { name: a.name, kind: 'surge', mult: r.maxMultiplier || 8, perEnergy: r.damagePerEnergy || 0.005 };
  if (a.kind === 'overguardDamage') return { name: a.name, kind: 'overguardDamage', mult: r.multiplier || 8 };
  if (a.kind === 'baseDamage') return { name: a.name, kind: 'baseDamage', flatBase: st.dauntless ? (r.baseDamage || 0) : 0, baseFlat: r.baseDamage || 0, overguard: r.overguard || 0, active: st.dauntless };
  if (a.kind === 'conjVoltage') return { name: a.name, kind: 'conjVoltage', rlPer: r.reloadSpeedPerStack || 0, msPer: r.multishotPerStack || 0, max: a.maxStacks || 40, dur: a.durationS || 12 };
  if (a.kind === 'procStacks') return { name: a.name, kind: 'procStacks', trigger: a.trigger || 'Cold', perCd: r.criticalDamagePerStack || 0, perMs: r.multishotPerStack || 0, dur: a.durationS || 12, cap: a.maxStacks || 40 };
  if (a.kind === 'platedRound') return { name: a.name, kind: 'platedRound', dur: a.durationS || 10 };
  if (a.kind === 'crux') return { name: a.name, kind: 'crux', perSc: r.statusChancePerStack || 0, perAmmo: r.ammoEfficiencyPerStack || 0, dur: a.durationS || 10, cap: a.maxStacks || 10 };
  if (a.kind === 'warframeArmorDamage') return { name: a.name, kind: 'warframeArmorDamage', perArmor: r.damagePerArmorOver1000 || 0, cap: r.damageCap || 0, armor: st.warframeArmor };
  if (a.kind === 'conditionalMultishotEnergy') return { name: a.name, kind: 'conditionalMultishotEnergy', cap: r.multishotCap || 0, maxEnergy: r.maxEnergyCap || 1000, active: st.primaryOverchargeActive, energy: st.primaryOverchargeEnergy };
  if (a.kind === 'conditionalMultishotReload') return { name: a.name, kind: 'conditionalMultishotReload', multishot: r.multishot || 0, reloadSpeed: r.reloadSpeed || 0, dur: a.durationS || 15, active: st.vendettaClose };
  if (a.kind === 'conditionalReload') return { name: a.name, kind: 'conditionalReload', reloadSpeed: r.reloadSpeed || 0, dur: a.durationS || 5, active: st.fractalResetActive };
  if (a.kind === 'shieldDamage') return { name: a.name, kind: 'shieldDamage', perShields: r.percentPer200Shields || 0, perOvershields: r.percentPer200Overshields || 0, shields: st.retaliationShields, overshields: st.retaliationOvershields };
  if (a.kind === 'conditionalElement') return { name: a.name, kind: 'conditionalElement', element: a.element || 'Corrosive', perStack: r.corrosiveDamagePerStack || 0, stacks: Math.max(0, Math.min(ARC_EXPOSURE_MAX_STACKS, Math.floor(st.meleeExposureStacks))), maxStacks: ARC_EXPOSURE_MAX_STACKS, dur: a.durationS || 25 };
  if (a.kind === 'doughty') return { name: a.name, kind: 'doughty', bonus: r.critMultiplierBonus || 1 };
  if (a.kind === 'frozenDamageMult') return { name: a.name, kind: 'frozenDamageMult', mult: r.damageMult || 2.5 };
  if (a.kind === 'duplicateCrit') return { name: a.name, kind: 'duplicateCrit', chance: r.chance || 1 };
  if (a.kind === 'nextShotWeak') return { name: a.name, kind: 'nextShotWeak', bonus: r.damageBonus || 3 };
  if (a.kind === 'killStacks') {
    return {
      name: a.name, kind: 'killStacks', per: r.damagePerStack || 0, max: a.maxStacks || 1, dur: a.durationS || 4, rl: r.reloadSpeed || 0,
      weakOnly: !!a.weakPointOnly, headshotBonus: a.headshotBonus || 0, meleeOnly: a.trigger === 'meleeKill', comboDuration: r.comboDuration || 0,
    };
  }
  return { name: a.name, kind: 'utility', note: a.note || '' };
}
export function arcaneInfo(w: Weapon, arcName: string, arcState: ArcaneState = DEFAULT_ARC_STATE) {
  const c = currentArcane(w, arcName, arcState);
  if (!c) return '';
  if (c.kind === 'unmodeled') return 'Not modeled: ' + c.note;
  if (c.kind === 'utility') return c.note || 'No single-target damage effect.';
  if (c.kind === 'chipflip') return 'Weak Point hits with 3 pellets: +' + Math.round(c.critChance * 100) + '% Critical Chance for ' + c.dur + ' s; non-Weak Point hits with 3 pellets: +' + Math.round(c.critDamage * 100) + '% Critical Hit Damage for ' + c.dur + ' s. Additive with crit mods; both buffs affect all outgoing damage, are tracked with real ' + c.dur + ' s timers in the shot-by-shot simulation and use their exact stationary shot uptime in the analytic model.';
  if (c.kind === 'randomStatus') return Math.round(c.baseChance * 100) + '% chance on each melee hit to apply ' + c.statuses + ' random Status Effects while Combo Count is below 6x (6x or more stops it); random statuses exclude Tau, Bind, Marrow and Rend (13 standard types). Counted only when Combo below 6x is on in the arcane slot (currently ' + (c.active ? 'on' : 'off') + ').';
  if (c.kind === 'encumber') return Math.round(c.chance * 100) + '% chance per status effect from this secondary to apply one extra random status effect (13 standard types, excluding Tau/Bind/Marrow/Rend), at most one per shot/instant. Exact chance per shot with floor(status chance) guaranteed procs plus the fractional proc per pellet, and fractional multishot handled as its own pellet roll. In the simulation, forced procs also count toward the trigger chance.';
  if (c.kind === 'critStacks') return '+' + Math.round(c.bonus * 100) + '% absolute crit chance per hit; the stacks reset after ' + c.reset + ' big critical hit' + (c.reset > 1 ? 's' : '') + ' (orange or red crits). Simulated multishot hits from the same shot count as one hit; at most 30 activations per second.';
  if (c.kind === 'flatOnProc') return 'Deals ' + c.flat + ' flat damage on every status proc (matches the proc type). Not affected by damage mods or crit; scales with proc rate and faction damage once.';
  if (c.kind === 'flareStacks') return 'Each Heat proc adds 1 stack of secondary damage for ' + c.dur + ' s, up to ' + c.max + ' stacks (' + Math.round(c.per * 100) + '% per stack, max ' + Math.round(c.per * c.max * 100) + '% base damage), at most one stack per shot. All stacks share one timer; if ' + c.dur + ' s pass without a Heat proc they are lost at once. Expected stacks use the capped Poisson shared-timer formula with the per-shot Heat trigger chance.';
  if (c.kind === 'conditionalCrit') return '+' + Math.round(c.baseBonus * 100) + '% critical chance while Overshields are active (rank 5). Additive with critical chance mods: base crit x (1 + crit mods + ' + c.baseBonus.toFixed(1) + '). Counted only when Overshields active is on in the arcane slot (currently ' + (c.active ? 'on' : 'off') + ').';
  if (c.kind === 'weakCrit') return '+' + Math.round(c.baseBonus * 100) + '% critical chance on Weak Point hits for ' + c.dur + ' s after rolling (rank 5). Additive with mods like Pistol Gambit and Pistol Acuity; only Weak Point hits are affected. Counted only when Roll buff active is on in the arcane slot (currently ' + (c.active ? 'on' : 'off') + ').';
  if (c.kind === 'buffCrit') return '+' + (c.perBuff * 100).toFixed(2) + '% critical chance per active Warframe buff applied to allies (rank 5), additive with critical chance mods. Counted with ' + c.buffs + ' active buff' + (c.buffs === 1 ? '' : 's') + ' (+' + (c.bonus * 100).toFixed(2) + '%); set the number of Active Warframe buffs in the arcane slot. Starts at 3 buffs (the wiki example); Auto arcanes evaluates Secondary Kinship with 3 buffs, while selecting it manually lets you use any count up to 99.';
  if (c.kind === 'outburst') return '+' + Math.round((c.bonusCd / c.combo) * 100) + '% Critical Chance and +' + Math.round((c.bonusCd / c.combo) * 100) + '% Critical Damage per combo consumed when swapping to this secondary, for ' + c.dur + ' s at rank 5. Assumes ' + c.combo + 'x combo consumed (+' + Math.round(c.bonus * 100) + '% each); additive with mods like Pistol Gambit and Target Cracker.';
  if (c.kind === 'ammoEfficiency') return '+' + Math.round(c.baseAmmoEff * 100) + '% Ammo Efficiency while sliding or aim gliding with Dual Pistols, Dual Shotguns or (Prisma) Dual Decurions. Reduces ammo cost per shot: Base x (1 - ' + c.baseAmmoEff + '). Hard capped at +75%. Not available on Exalted Weapons. Counted only when Sliding / aim gliding is on in the arcane slot (currently ' + (c.active ? 'on' : 'off') + ').';
  if (c.kind === 'punctureCold') return 'Each Puncture status applies ' + c.stacks + ' Cold stacks to the target and nearby enemies within ' + c.radius + ' m (rank 5). Cold stacks use the normal 10-stack cap and 6 s duration (scaled by status duration mods) and do not combine with modded elements. Only the main target is simulated. The analytic model uses a compound-Poisson batch arrival (1 Cold per Cold proc, 3 Cold per Puncture proc) with the 10-stack cap and individual expiry; the simulation applies the 3 stacks directly.';
  if (c.kind === 'shiver') return '+' + Math.round(c.per * 100) + '% damage per active Cold stack on the target at rank 5 (max +' + Math.round(c.per * 100 * c.maxStacks) + '% at ' + c.maxStacks + ' stacks). ' + (c.mult ? 'On this weapon the wiki lists it acting multiplicatively with damage mods like Hornet Strike, so it is applied as a separate multiplier.' : 'Additive with damage mods like Hornet Strike on most weapons; expected/real Cold stacks come from the weapon or Secondary Cryogenic.') + ' Reduced-effectiveness cases (Ballistica series charge attacks and Incarnon-modified secondaries) and radial damage are not modelled.';
  if (c.kind === 'surge') return 'On ability cast: next shot gets +' + (c.perEnergy * 100).toFixed(1) + '% damage per current energy, up to x' + c.mult + ' (rank 5); accumulates across casts and is consumed on firing. Assumes the maximum x' + c.mult + ' multiplier is ready for every shot.';
  if (c.kind === 'overguardDamage') return 'Deals x' + c.mult + ' damage to enemy Overguard at rank 5; steals 1 Overguard per 100 damage (cap 15,000). The defensive Overguard steal is not simulated.';
  if (c.kind === 'baseDamage') return 'Consumes ' + c.overguard + ' Overguard per hit to add +' + c.baseFlat + ' base damage before mods at rank 5. Counted only when Overguard available is on in the arcane slot (currently ' + (c.active ? 'on' : 'off') + ').';
  if (c.kind === 'conjVoltage') return 'Each Electricity proc adds 1 stack for ' + c.dur + ' s: +' + (c.rlPer * 100).toFixed(1) + '% reload speed and +' + (c.msPer * 100).toFixed(1) + '% multishot per stack (rank 5), up to ' + c.max + ' stacks. All stacks share one timer and are lost together. Expected stacks use the exact capped Poisson shared-timer formula and solve the multishot/reload feedback loop.';
  if (c.kind === 'procStacks') return 'On applying a ' + c.trigger + ' status effect: +' + (c.perCd * 100).toFixed(1).replace(/\.0$/, '') + '% Critical Damage and +' + (c.perMs * 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') + '% Multishot per stack at rank 5, up to ' + c.cap + ' stacks, for ' + c.dur + ' s. All stacks share one timer and are lost together. Uses expected stacks from this primary\'s ' + c.trigger + ' procs (multishot feedback loop solved); external sources are not counted and the simulation uses those expected values.';
  if (c.kind === 'platedRound') return 'On reloading a primary magazine: damage bonus = 15 x sqrt(5 x magazine size) x reloaded fraction for ' + c.dur + ' s at rank 5, additive with Serration. Bows, battery magazines (AmmoType None) and melee cannot trigger it; partial reloads are not simulated. Modeled as the sustained average over the magazine firing time.';
  if (c.kind === 'crux') return 'On Weak Point Hit: +' + Math.round(c.perSc * 100) + '% Status Chance and +' + Math.round(c.perAmmo * 100) + '% Ammo Efficiency per stack for ' + c.dur + ' s at rank 5, up to ' + c.cap + ' stacks. All stacks are lost when the timer expires; each weak-point pellet can add a stack. Uses the Weak point hits setting; expected stacks solve the ammo-efficiency/sustained-rate loop and the simulation uses those expected values.';
  if (c.kind === 'warframeArmorDamage') {
    const bonus = Math.min(c.cap, Math.max(0, c.armor - 1000) * c.perArmor);
    return 'Damage bonus = min(' + Math.round(c.cap * 100) + '%, max(Warframe Armor - 1000, 0) x ' + (c.perArmor * 100).toFixed(1) + '%) at rank 5, additive with Serration. Current Warframe armor: ' + c.armor + ' → +' + Math.round(bonus * 100) + '% damage (0-1000 armor gives nothing; caps at 1500 armor).';
  }
  if (c.kind === 'conditionalMultishotEnergy') {
    const bonus = c.active ? c.cap * Math.min(1, c.energy / c.maxEnergy) : 0;
    return 'While Energy is above 90%: +' + Math.round(c.cap * 100) + '% Multishot at ' + c.maxEnergy + ' maximum Energy, scaling linearly with max Energy (rank 5), additive with multishot mods. Current Energy above 90%: ' + (c.active ? 'on' : 'off') + '; Warframe max energy: ' + c.energy + ' → +' + Math.round(bonus * 100) + '% Multishot.';
  }
  if (c.kind === 'conditionalMultishotReload') return 'On killing an enemy within 5 m with a shotgun: +' + Math.round(c.multishot * 100) + '% Multishot and +' + Math.round(c.reloadSpeed * 100) + '% Reload Speed for ' + c.dur + ' s at rank 5, additive with multishot and reload mods. Counted only when Kill within 5 m (sustained) is on (currently ' + (c.active ? 'on' : 'off') + '); assumes the buff is kept refreshed.';
  if (c.kind === 'conditionalReload') return 'On ability cast: +' + Math.round(c.reloadSpeed * 100) + '% Reload Speed for ' + c.dur + ' s at rank 5, additive with reload mods like Fast Hands. Counted only when Ability cast in last ' + c.dur + ' s is on (currently ' + (c.active ? 'on' : 'off') + '); ability cast uptime is not otherwise simulated.';
  if (c.kind === 'shieldDamage') {
    const bonus = c.perShields * Math.floor(c.shields / 200) + c.perOvershields * Math.floor(c.overshields / 200);
    return 'Melee damage bonus = ' + Math.round(c.perShields * 100) + '% x floor(Current Shields / 200) + ' + Math.round(c.perOvershields * 100) + '% x floor(Current Overshields / 200) at rank 5, additive with mods like Pressure Point. Current shields: ' + c.shields + '; overshields: ' + c.overshields + ' → +' + Math.round(bonus * 100) + '% damage.';
  }
  if (c.kind === 'conditionalElement') return 'On ability cast: adds +' + Math.round(c.perStack * 100) + '% Corrosive Damage per stack to melee strikes for ' + c.dur + ' s at rank 5, up to ' + c.maxStacks + ' stacks (+' + Math.round(c.perStack * c.maxStacks * 100) + '%), sharing one refreshed timer. Current stacks: ' + c.stacks + ' (+' + Math.round(c.perStack * c.stacks * 100) + '% Corrosive damage as a direct element); ability casts are not otherwise simulated.';
  if (c.kind === 'doughty') return 'Adds +round(Puncture share x modded Status Chance in percent x 0.1 x ' + c.bonus.toFixed(1) + ', one decimal) Critical Multiplier, capped at +50x. Computed from the modded weapon\'s final Puncture share and total status chance (including mods and stacks), then added flat to the final Critical Multiplier.';
  if (c.kind === 'frozenDamageMult') return 'Deals x' + c.mult + ' damage to fully frozen enemies (10 Cold stacks) at rank 5. Rolling to apply Cold around the player is not simulated; the multiplier applies when the target reaches 10 Cold stacks from melee Cold procs (analytic uses the probability of 10 Cold stacks, simulation checks real stacks). Incoming critical damage from freezing is already part of the Cold status curve.';
  if (c.kind === 'duplicateCrit') return 'On Base (yellow, critical tier 1) Critical Hits: ' + Math.round(c.chance * 100) + '% chance at rank 5 for the attack to strike a second time, rerolling critical tier and status chance. Modeled as a direct-damage multiplier 1 + chance x P(tier 1) from the current modded crit chance; extra duplicate status rolls and forced-proc exceptions are not separately simulated.';
  if (c.kind === 'nextShotWeak') return 'On Weak Point Hit: the next shot deals +' + Math.round(c.bonus * 100) + '% damage at rank 5, multiplicative with mods like Serration. Bows only (not crossbows). Modeled as expected next-shot factor 1 + ' + Math.round(c.bonus * 100) + '% x P(any weak-point pellet in the previous shot) from the Weak point hits setting; first-shot and same-shot multishot edge cases are simplified.';
  if (c.kind === 'killStacks' && c.weakOnly) return '+' + Math.round(c.per * 100) + '% damage per Weak Point kill stack (up to ' + c.max + ' stacks = +' + Math.round(c.per * c.max * 100) + '%), ' + c.dur + ' s and decay one at a time. Rank 5 passive: +' + Math.round(c.headshotBonus * 100) + '% headshot multiplier (additive with other headshot bonuses) and -50% recoil (recoil not modelled). Weak Point kills follow the Weak point hits setting.';
  return '+' + Math.round(c.per * 100) + '% damage per kill stack (up to ' + c.max + ' stacks = +' + Math.round(c.per * c.max * 100) + '%), ' + c.dur + ' s timer and decay one at a time' + (c.rl ? '; passive +' + Math.round(c.rl * 100) + '% reload speed' : '; the passive reload bonus needs max rank');
}

/* Exilus slot */
export function exilusOptions(w: Weapon, entry: WeaponEntry) {
  return LIB[familyFor(w)].mods.filter((m) => m.exilus && applicable(m, entry));
}
export function exilusInfo(m: Mod | null) { return m ? m.note || 'Utility mod.' : ''; }

/* weapon trigger required by a mod (Semi-Pistol Cannonade) */
export function normTrigger(t: unknown) { return String(t || '').toLowerCase().replace(/\s+/g, '').replace(/-auto$/, ''); }
export function applicable(mod: Mod, entry: WeaponEntry) {
  if (mod.requiresTrigger && normTrigger(entry.Trigger) !== normTrigger(mod.requiresTrigger)) return false;
  if (mod.requiresWeapon && entry.Name !== mod.requiresWeapon) return false;
  if (mod.requiresWeapons && !mod.requiresWeapons.includes(String(entry.Name || ''))) return false;
  if (mod.excludeWeapons && mod.excludeWeapons.includes(String(entry.Name || ''))) return false;
  const cls = String(entry.Class || '');
  if (mod.onlyClasses && !mod.onlyClasses.includes(cls)) return false;
  if (mod.excludeClasses && mod.excludeClasses.includes(cls)) return false;
  return true;
}
/* Weapon passives that add to the normal additive stat pools. Like conditional mods, aiming effects are only counted while the conditional switch is on. */
export const WEAPON_PASSIVES: Record<string, { cd?: number; name: string }> = {
  'Vesper 77': { name: 'Laser sight: aiming adds +40% Critical Damage (additive with crit damage mods)', cd: 0.4 },
};

/* ---------- optimisation ---------- */
export function conflicts(mod: Mod, chosen: Mod[], ignore?: Mod) {
  return chosen.some((c) => c !== ignore && ((mod.excludes || []).indexOf(c.name) >= 0 || (c.excludes || []).indexOf(mod.name) >= 0));
}
export function elemCount(list: Mod[]) { return list.filter((m) => m.elem).length; }
export function without(cfg: any, type: string) {
  const c = Object.assign({}, cfg);
  c.lamT = Object.assign({}, cfg.lamT); c.lamT[type] = 0;
  if (cfg.lamNat) { c.lamNat = Object.assign({}, cfg.lamNat); c.lamNat[type] = 0; }
  if (cfg.lamExtra) { c.lamExtra = Object.assign({}, cfg.lamExtra); c.lamExtra[type] = 0; }
  if (cfg.baseExtra) { c.baseExtra = Object.assign({}, cfg.baseExtra); c.baseExtra[type] = 0; }
  if (cfg.forcedCrit) {
    c.forcedCrit = Object.assign({}, cfg.forcedCrit);
    c.forcedCrit[type] = [];
  }
  if (cfg.convPerHit) {
    c.convPerHit = Object.assign({}, cfg.convPerHit);
    c.convPerHit[type] = 0;
    if (cfg.conv && (cfg.conv.from === type || cfg.conv.to === type)) {
      c.convPerHit[cfg.conv.to] = 0;
      c.conv = Object.assign({}, cfg.conv, { chance: 0 });
    }
  }
  if (type === 'Tau') c.tauActive = false;
  return c;
}

/* Search strategy:
 *  1. Beam search over the whole eligible library. All single mods and all compatible pairs are
 *     evaluated first, then the beam keeps W partial builds at each slot, so elemental combinations
 *     and multi-mod synergies are not pre-filtered by a fixed baseline build.
 *  2. More finalists are re-scored with the full analytic model, the best 16 (24 thorough) are
 *     polished with single swaps, and the best gets two-slot refills.
 *  3. A fast deterministic multi-kill screen (10 kills, all elemental orderings) covers the
 *     polished builds plus 8 extra fine finalists; the top 8 entries (12 thorough) are decided by
 *     an adaptive Monte Carlo race with the real fightSim engine (precision-first final arbiter).
 * Evaluations are memoised per mod set and coarse/fine mode for the duration of one optimization. */
export function optimize(ctx: BuildContext, lib: Mod[], env: any = {}, flags: { thorough?: boolean } = {}): Mod[] {
  if (!env.T) env.T = ctx.T || 60;
  const fixed = ctx.fixed || [], slotsFree = Math.max(0, SLOT_COUNT - fixed.length), maxEl = Math.max(0, MAX_ELEMENTS - elemCount(fixed));
  const base = ctx.base, goal = ctx.goal, enemy = ctx.enemy, opts = ctx.opts;
  if (env.shieldMech == null) env.shieldMech = !!ctx.shieldMech;
  const libPool = lib.filter((m) => !fixed.some((f) => conflicts(m, [f])));
  const memoCoarse = new Map<string, number[]>(), memoFine = new Map<string, number[]>(), memoDiscrete = new Map<string, any>();
  function keyOf(mods: Mod[]) {
    const names = fixed.map((m) => m.name).concat(mods.map((m) => m.name)).sort();
    return names.join('\u0001');
  }
  function score(mods: Mod[]): any { return evalScore(mods, false); }
  function scoreCoarse(mods: Mod[]): any { return evalScore(mods, true); }
  function evalScore(mods: Mod[], coarse: boolean): any {
    const key = (coarse ? 'c\u0001' : 'f\u0001') + keyOf(mods);
    const memo = coarse ? memoCoarse : memoFine;
    const hit = memo.get(key);
    if (hit) return hit;
    const runEnv = coarse ? Object.assign({}, env, { T: ctx.T || 60, coarse: true }) : env;
    const sc = F.evaluateBuild(base, fixed.concat(mods), enemy, runEnv, goal, opts).score;
    memo.set(key, sc);
    return sc;
  }
  function sortStates(a: { score: any }, b: { score: any }) { return S.better(a.score, b.score) ? -1 : S.better(b.score, a.score) ? 1 : 0; }
  function dedupeKey(mods: Mod[]) { return mods.map((m) => m.name).sort().join('\u0001'); }

  // Expand a beam one slot at a time; used by the main search, pair moves and refill fallback.
  function expandBeam(seed: Mod[], pool: Mod[], width: number, scFn: (m: Mod[]) => any, target: number): Array<{ mods: Mod[]; score: any }> {
    let beam: Array<{ mods: Mod[]; score: any }> = [{ mods: seed.slice(), score: scFn(seed) }];
    while (beam.length && beam[0].mods.length < target) {
      const next = new Map<string, { mods: Mod[]; score: any }>();
      for (const st of beam) {
        if (st.mods.length >= target) { next.set(dedupeKey(st.mods), st); continue; }
        for (const cand of pool) {
          if (st.mods.indexOf(cand) >= 0 || conflicts(cand, st.mods)) continue;
          if (cand.elem && elemCount(st.mods) + 1 > maxEl) continue;
          const mods = st.mods.concat(cand);
          const k = dedupeKey(mods);
          if (next.has(k)) continue;
          next.set(k, { mods, score: scFn(mods) });
        }
      }
      if (!next.size) break;
      beam = Array.from(next.values()).sort(sortStates).slice(0, width);
    }
    return beam;
  }

  const BEAM_WIDTH = flags.thorough ? 48 : 20;
  const FINAL_WIDTH = flags.thorough ? 80 : 32;
  // Main beam: keep every single and every pair, then W partial builds per following slot.
  let beam: Array<{ mods: Mod[]; score: any }> = [{ mods: [], score: scoreCoarse([]) }];
  for (let step = 1; step <= slotsFree && beam.length; step++) {
    const next = new Map<string, { mods: Mod[]; score: any }>();
    for (const st of beam) {
      for (const cand of libPool) {
        if (st.mods.indexOf(cand) >= 0 || conflicts(cand, st.mods)) continue;
        if (cand.elem && elemCount(st.mods) + 1 > maxEl) continue;
        const mods = st.mods.concat(cand);
        const k = dedupeKey(mods);
        if (next.has(k)) continue;
        next.set(k, { mods, score: scoreCoarse(mods) });
      }
    }
    if (!next.size) break;
    const sorted = Array.from(next.values()).sort(sortStates);
    const keep = step === 1 || step === slotsFree ? (step === 1 && slotsFree > 1 ? sorted.length : FINAL_WIDTH) : BEAM_WIDTH;
    beam = sorted.slice(0, keep);
  }
  // Re-score more finalists with the accurate continuous model before polishing.
  const fineScored = beam.slice(0, FINAL_WIDTH).map((c) => ({ mods: c.mods, score: score(c.mods) })).sort(sortStates);
  // Precision-oriented polishing: more finalists (16 default / 24 thorough) instead of 10, so
  // ramp-dependent builds that the stationary continuous model slightly undervalues can recover.
  const SINGLE_POLISH = Math.min(flags.thorough ? 24 : 16, fineScored.length);
  const fineKeep = fineScored.slice(0, SINGLE_POLISH);

  function polish(input: Mod[], cur: any): { mods: Mod[]; score: any } {
    const chosen = input.slice();
    for (let round = 0; round < 4; round++) {
      let improved = false;
      for (let i = 0; i < chosen.length; i++) {
        let bestSwap: Mod | null = null, swapScore = cur;
        for (const cand of libPool) {
          if (chosen.indexOf(cand) >= 0 || conflicts(cand, chosen, chosen[i])) continue;
          const trial = chosen.slice(); trial[i] = cand;
          if (elemCount(trial) > maxEl) continue;
          const sc2 = score(trial);
          if (S.better(sc2, swapScore)) { bestSwap = cand; swapScore = sc2; }
        }
        if (bestSwap) { chosen[i] = bestSwap; cur = swapScore; improved = true; }
      }
      if (chosen.length < slotsFree) {
        const f = expandBeam(chosen, libPool, 2, score, slotsFree)[0];
        if (f && S.better(f.score, cur)) { chosen.splice(0, chosen.length, ...f.mods); cur = f.score; improved = true; }
      }
      if (!improved) break;
    }
    return { mods: chosen, score: cur };
  }

  // Single-mod rise/fall polish on every shortlisted finalist.
  let polished = fineKeep.map((c) => polish(c.mods, c.score)).sort(sortStates);

  // Pair moves: remove two slots and refill both with a width-2 beam over the whole library.
  // Run on the best candidate (and repeat once if it improves) to keep the cost bounded.
  function pairPolish(input: Mod[], cur: any): { mods: Mod[]; score: any } {
    let chosen = input.slice(), best = cur;
    for (let round = 0; round < 2; round++) {
      let improved = false;
      outer: for (let i = 0; i < chosen.length; i++) {
        for (let j = i + 1; j < chosen.length; j++) {
          const seed = chosen.filter((_, k) => k !== i && k !== j);
          const top = expandBeam(seed, libPool, 2, score, slotsFree)[0];
          if (top && S.better(top.score, best)) {
            chosen = top.mods; best = top.score; improved = true; break outer;
          }
        }
      }
      if (!improved) break;
    }
    return { mods: chosen, score: best };
  }
  if (polished.length) {
    const pp = pairPolish(polished[0].mods, polished[0].score);
    if (S.better(pp.score, polished[0].score)) {
      polished = [pp].concat(polished.slice(1)).sort(sortStates);
      // Re-run single swaps after a pair move so adjacent improvements are not left behind.
      const again = polish(polished[0].mods, polished[0].score);
      if (S.better(again.score, polished[0].score)) polished[0] = again;
    }
  }

  // Precision final: deterministic multi-kill screen (cheap) across polished and extra fine
  // finalists and all elemental orderings, then an adaptive Monte Carlo race with the exact
  // shot-by-shot engine (real Enervate stacks/resets, overkill, proc clumping, shield gate).
  // Monte Carlo is the final arbiter; the deterministic screen only shortlists and sets a horizon.
  type DiscEntry = { mods: Mod[]; ord: Mod[]; cfg: any; ev: any; score: any };
  function discreteEntries(mods: Mod[]) {
    const key = keyOf(mods);
    const hit = memoDiscrete.get(key);
    if (hit) return hit as DiscEntry[];
    const entries: DiscEntry[] = [];
    const screenEnv = Object.assign({}, env, { maxKills: 10, warmupKills: 5 });
    for (const ord of S.orderings(fixed.concat(mods), base)) {
      const cfg = S.configure(base, ord, opts), ev = F.engageDiscrete(cfg, enemy, screenEnv), sc = F.scoreOf(cfg, ev, goal);
      entries.push({ mods, ord, cfg, ev, score: sc });
    }
    entries.sort(sortStates);
    memoDiscrete.set(key, entries);
    return entries;
  }
  const screenMods: Mod[][] = polished.map((c) => c.mods);
  const screenedKeys = new Set(screenMods.map(dedupeKey));
  const extraStop = Math.min(fineScored.length, SINGLE_POLISH + 8);
  for (const c of fineScored.slice(SINGLE_POLISH, extraStop)) {
    const k = dedupeKey(c.mods);
    if (!screenedKeys.has(k)) { screenedKeys.add(k); screenMods.push(c.mods); }
  }
  const screenEntries = screenMods.flatMap((m) => discreteEntries(m)).sort(sortStates);
  let finalOrd: Mod[] = screenEntries.length ? screenEntries[0].ord : fixed.concat(polished[0]?.mods || []);
  const MC_K = Math.min(flags.thorough ? 12 : 8, screenEntries.length);
  const picked = screenEntries.slice(0, MC_K);
  if (picked.length) {
    const cands = picked.map((e, i) => ({ id: i, cfg: e.cfg, T: horizonForRate(e.ev.rate, 30, 300) }));
    const race = raceMonteCarlo(cands, {
      enemy, env, initialRuns: 24, batchRuns: 24, maxRuns: 192, warmupKills: 5, z: 2.5, seed: 1,
    });
    const win = race.find((r) => r.finite && r.samples > 0);
    if (win) finalOrd = picked[win.id as number].ord;
  }
  const finalFree = finalOrd.filter((m) => fixed.indexOf(m) < 0);
  return fixed.concat(finalFree);
}

/* Incarnon Genesis evolutions (currently modeled for Strun Wraith). */
export function applyIncarnon(w: Weapon, entry: WeaponEntry, sel: [number, number, number]) {
  const data: IncarnonWeapon | undefined = INC[w.name];
  if (!data) return { e: entry, evoRl: 0 };
  if (!(sel[0] >= 0 || sel[1] >= 0 || sel[2] >= 0)) return { e: entry, evoRl: 0 };
  const e: WeaponEntry = Object.assign({}, entry);
  const isInc = /incarnon/i.test(e.AttackName || '');
  const isAoe = /aoe/i.test(e.AttackName || '');
  let evoRl = 0, changed = false;
  // EVO2: flat base damage per pellet (both forms); Blazing Barrel also adds multishot.
  const ev2: EvolutionPerk | undefined = data.evo2 && data.evo2[sel[0]];
  if (ev2 && !isAoe) {
    let baseDmg = parseFloat(e.BaseDamage || '');
    if (!isFinite(baseDmg)) baseDmg = (parseFloat(e.TotalDamage || '') || 0) / Math.max(1, parseFloat(e.Multishot || '') || 1);
    const oldBase = baseDmg;
    let ms = parseFloat(e.Multishot || '') || 1;
    if (ev2.dmgPerPellet) baseDmg += ev2.dmgPerPellet;
    if (ev2.msPerStack && ev2.maxStacks) ms += ev2.msPerStack * ev2.maxStacks;
    // Flat damage is per pellet and spread proportionally over the weapon's existing damage types.
    const scale = oldBase > 0 ? baseDmg / oldBase : 1;
    if (scale !== 1) S.TYPES.forEach((k) => {
      if (e[k] === undefined || e[k] === null || e[k] === '') return;
      const v = parseFloat(e[k] as string);
      if (isFinite(v)) e[k] = String(v * scale);
    });
    e.BaseDamage = String(baseDmg);
    e.Multishot = String(ms);
    e.TotalDamage = String(baseDmg * ms);
    changed = true;
  }
  // EVO3: reload speed stacks additively with reload mods, so it reaches sim.ts through opts.
  const ev3: EvolutionPerk | undefined = data.evo3 && data.evo3[sel[1]];
  if (ev3 && ev3.reloadSpeed && !isInc) evoRl = ev3.reloadSpeed;
  // EVO4: base critical chance applies to both forms; base status chance to the Normal form, Incarnon status chance to Incarnon Form.
  const ev4: EvolutionPerk | undefined = data.evo4 && data.evo4[sel[2]];
  if (ev4) {
    const sc = parseFloat(e.StatusChance || '') || 0, cc = parseFloat(e.CritChance || '') || 0;
    if (ev4.baseCrit) { e.CritChance = String(cc + ev4.baseCrit); changed = true; }
    if (isInc) {
      if (ev4.incarnonStatus) { e.StatusChance = String(sc + ev4.incarnonStatus); changed = true; }
    } else if (ev4.baseStatus) { e.StatusChance = String(sc + ev4.baseStatus); changed = true; }
  }
  if (changed) {
    // TotalDamage is total per shot (not per pellet), so AvgShotDmg = TotalDamage x critEff.
    const total = parseFloat(e.TotalDamage || '') || 0;
    const cc2 = parseFloat(e.CritChance || '') || 0, cm2 = parseFloat(e.CritMultiplier || '') || 1;
    const critEff = 1 + cc2 * (cm2 - 1);
    e.AvgShotDmg = String(total * critEff);
    e.BaseDps = ''; e.BurstDps = ''; e.SustainedDps = ''; e.LifetimeDmg = '';
  }
  return { e, evoRl };
}

export function factionSupportsShield(name: string) {
  const f = ED.factions[name] || ED.factions.Grineer;
  return f.shield !== false;
}
export function factionSupportsArmor(name: string) {
  const f = ED.factions[name] || ED.factions.Grineer;
  return f.armor !== false;
}
/* Remove stats that the chosen faction cannot have; e.g. Grineer never use shields and armor caps only apply when armor is allowed. */
export function normalizeEnemyConfig(c: EnemyConfig): EnemyConfig {
  const shieldOk = factionSupportsShield(c.faction), armorOk = factionSupportsArmor(c.faction);
  if ((shieldOk || c.shield === 0) && (armorOk || (c.armor === 0 && c.cap === 0))) return c;
  const next = { ...c };
  if (!shieldOk) next.shield = 0;
  if (!armorOk) { next.armor = 0; next.cap = 0; }
  return next;
}
export function currentEnemy(state: BuildState) {
  const c = normalizeEnemyConfig(state.custom), faction = ED.factions[c.faction];
  const def = { name: c.faction + ' enemy', factionName: c.faction, health: c.health, shield: c.shield, armor: c.armor, armorCap: c.cap, baseLevel: c.base };
  return EN.build(def, faction, state.level, state.eximus, state.sp);
}

/* Kuva, Tenet and Coda weapons can roll a 25%-60% progenitor elemental bonus (wiki Kuva/Tenet/Coda Weapons). */
export function isAdversaryWeapon(name: string) {
  return /^(Kuva|Tenet|Coda)\s+\S/.test(name || '') || /^Dual Coda\s+\S/.test(name || '');
}

export function context(w: Weapon, idx: number, state: BuildState): BuildContext {
  let e: WeaponEntry = w.entries[idx] || w.entries[0];
  // Progenitor Elemental Bonus (Kuva/Coda/Tenet): 25%-60% of base damage; use the 60% maximum as chosen element.
  if (state.elemBonus && isAdversaryWeapon(w.name)) {
    const eb: WeaponEntry = Object.assign({}, e);
    const baseDmg = parseFloat(e.BaseDamage || '') || 0;
    const cur = parseFloat(eb[state.elemBonus] || '') || 0;
    eb[state.elemBonus] = String(cur + baseDmg * 0.6);
    e = eb;
  }
  const inc = applyIncarnon(w, e, state.inc);
  e = inc.e;
  const m = calc(e, w.slot);
  const base = S.prepare(e as unknown as Record<string, unknown>, m, w.slot);
  const fam = familyFor(w), modelled = LIB[fam].mods.filter((x) => x.modeled !== false);
  const riven = rivenMod(state.rv);
  const eligible = modelled.filter((x) => !disabled.has(x.name) && applicable(x, e) && (state.cond || !x.conditional) && (!x.requiresWeakPoint || state.weak > 0));
  const maxForced = Math.max(0, SLOT_COUNT - (riven ? 1 : 0));
  const forcedNames = Array.from(new Set(state.forcedMods.filter(Boolean))).slice(0, maxForced);
  const forced = forcedNames.map((name) => eligible.find((x) => x.name === name) || null).filter((x): x is Mod => !!x);
  const fixed = (riven ? [riven] : []).concat(forced);
  const fixedNames = new Set(fixed.map((x) => x.name));
  const lib = eligible.filter((x) => !fixedNames.has(x.name));
  const passive = state.cond ? WEAPON_PASSIVES[w.name] || null : null;
  const opts: BuildOpts = { reload: state.reload, weakRate: state.weak / 100, evoRl: inc.evoRl || 0, arcane: currentArcane(w, state.arc, state.arcState), passive, cond: state.cond };
  return { w, e, m, base, fam, modelled, lib, fixed, opts, enemy: currentEnemy(state), goal: state.goal, T: state.T || 60, shieldMech: !!state.shieldMech };
}

export function finish(ctx: BuildContext, chosen: Mod[], exh: ExhaustiveInfo | null = null): BuildResult {
  const base = ctx.base, opts = ctx.opts, enemy = ctx.enemy, env = { T: ctx.T || 60, shieldMech: !!ctx.shieldMech };
  const built = F.evaluateBuild(base, chosen, enemy, env, ctx.goal, opts);
  const stockOpts = Object.assign({}, opts, { arcane: null });
  const stock = F.evaluateBuild(base, [], enemy, env, ctx.goal, stockOpts);
  // Baseline with every status source stripped (natural, forced, conversion, random and Cryogenic extras).
  const noProcs = Object.assign({}, built.cfg);
  noProcs.lamT = {}; noProcs.lamNat = {}; noProcs.lamExtra = {}; noProcs.baseExtra = {}; noProcs.forcedCrit = {}; noProcs.convPerHit = {};
  S.TYPES.forEach((k) => { noProcs.lamT[k] = 0; noProcs.lamNat[k] = 0; noProcs.lamExtra[k] = 0; noProcs.baseExtra[k] = 0; });
  noProcs.conv = built.cfg.conv ? Object.assign({}, built.cfg.conv, { chance: 0 }) : null;
  noProcs.tauActive = false;
  const evNone = F.engage(noProcs, enemy, env);
  let evNoArc: any = null;
  if (opts.arcane) evNoArc = F.evaluateBuild(base, chosen, enemy, env, ctx.goal, Object.assign({}, opts, { arcane: null })).ev;
  const contrib: Record<string, number> = {};
  S.TYPES.forEach((k) => {
    if (built.cfg.lamT[k] > 1e-6) { const r0 = F.engage(without(built.cfg, k), enemy, env).rate; contrib[k] = r0 > 0 ? built.ev.rate / r0 - 1 : 0; }
  });
  const steady = S.evaluate(built.cfg, { armor: enemy.armor, T: 60, steps: 48, detail: true }).steady;
  return { w: ctx.w, e: ctx.e, m: ctx.m, base, modelled: ctx.modelled, lib: ctx.lib, chosen: built.mods, built, stock,
    evNone, evNoArc, contrib, steady, enemy, fam: ctx.fam, exh: exh || null, opts };
}

/* ---------- exhaustive search ---------- */
export function binom(n: number, k: number) { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }

/* iterates every conflict-free combination of r mods from pool (at most MAX_ELEMENTS elementals) */
export class Enumerator {
  pool: Mod[];
  r: number;
  maxEl: number;
  n: number;
  chosen: Mod[] = [];
  ptr: number[] = [0];
  depth = 0;
  ne = 0;
  started = false;
  constructor(pool: Mod[], r: number, maxEl = MAX_ELEMENTS) {
    this.pool = pool; this.r = r; this.maxEl = maxEl; this.n = pool.length;
  }
  next(): Mod[] | null {
    if (this.started) { this.depth = this.r - 1; const last = this.chosen.pop(); if (last && last.elem) this.ne--; this.ptr[this.depth]++; }
    this.started = true;
    while (this.depth >= 0) {
      if (this.depth === this.r) return this.chosen;
      let j = this.ptr[this.depth], maxJ = this.n - (this.r - this.depth), placed = false;
      while (j <= maxJ) {
        const mod = this.pool[j];
        if (!conflicts(mod, this.chosen) && !(mod.elem && this.ne >= this.maxEl)) {
          this.chosen.push(mod); if (mod.elem) this.ne++;
          this.ptr[this.depth] = j; this.ptr[this.depth + 1] = j + 1; this.depth++; placed = true; break;
        }
        j++;
      }
      if (!placed) { this.depth--; if (this.depth < 0) return null; const m = this.chosen.pop(); if (m && m.elem) this.ne--; this.ptr[this.depth]++; }
    }
    return null;
  }
  fraction() {
    const total = binom(this.n, this.r); let rank = 0, prev = -1;
    for (let d = 0; d < this.chosen.length; d++) {
      for (let j = prev + 1; j < this.ptr[d]; j++) rank += binom(this.n - 1 - j, this.r - 1 - d);
      prev = this.ptr[d];
    }
    return total ? Math.min(1, rank / total) : 1;
  }
}

export function startExhaustive(ctx: BuildContext, heurAll: Mod[], budget: BudgetKey, ui: ExhaustiveUi): ExhaustiveHandle {
  const fixed = ctx.fixed || [], slotsFree = SLOT_COUNT - fixed.length, maxEl = MAX_ELEMENTS - elemCount(fixed);
  const heurMods = heurAll.filter((m) => fixed.indexOf(m) < 0);
  const base = ctx.base, lib = ctx.lib, goal = ctx.goal, enemy = ctx.enemy, size = Math.min(slotsFree, lib.length);
  const combos = BUDGETS[budget].combos;
  let K = lib.length;
  while (K > Math.max(size, heurMods.length) && binom(K, size) > combos) K--;
  function ev(mods: Mod[], env: any) { return F.evaluateBuild(base, fixed.concat(mods), enemy, env, goal, ctx.opts); }
  const heurScore = ev(heurMods, {}).score;
  let pool = heurMods.slice();
  let rest = lib.filter((x) => pool.indexOf(x) < 0);
  if (pool.length + rest.length > K) {
    const ranked = rest.map((cand) => {
      let bestSc: any = null;
      if (heurMods.length < slotsFree && !conflicts(cand, heurMods)) bestSc = ev(heurMods.concat(cand), {}).score;
      heurMods.forEach((x) => {
        if (conflicts(cand, heurMods, x)) return;
        const sc = ev(heurMods.map((y) => y === x ? cand : y), {}).score;
        if (!bestSc || S.better(sc, bestSc)) bestSc = sc;
      });
      return { m: cand, s: bestSc || [-1, -1] };
    }).sort((a, c) => S.better(a.s, c.s) ? -1 : S.better(c.s, a.s) ? 1 : 0);
    rest = ranked.map((o) => o.m);
  }
  pool = pool.concat(rest.slice(0, Math.max(0, K - pool.length)));
  const r = Math.min(size, pool.length), en = new Enumerator(pool, r, maxEl);
  const scanEnv = { T: ctx.T || 60, coarse: true };
  const top: Array<{ mods: Mod[]; score: any }> = [], TOP = 80;
  let tested = 0, lastUi = 0, cancelled = false;
  const t0 = performance.now();
  const job: ExhaustiveHandle = { upper: binom(pool.length, r), cancel: () => { cancelled = true; }, start: () => { setTimeout(tick, 0); } };

  function consider(combo: Mod[], sc: any) {
    if (top.length >= TOP && !S.better(sc, top[top.length - 1].score)) return;
    const item = { mods: combo.slice(), score: sc };
    let i = top.length;
    top.push(item);
    while (i > 0 && S.better(item.score, top[i - 1].score)) { top[i] = top[i - 1]; i--; }
    top[i] = item;
    if (top.length > TOP) top.pop();
  }
  function done() {
    let best = { mods: heurMods, score: heurScore }, improved = false;
    top.forEach((t) => {
      const e2 = ev(t.mods, {});
      if (S.better(e2.score, best.score)) { best = { mods: t.mods, score: e2.score }; improved = true; }
    });
    ui.done(fixed.concat(best.mods), { complete: !cancelled && pool.length === lib.length, cancelled, tested, pool: pool.length, lib: lib.length, r,
      seconds: (performance.now() - t0) / 1000, improved, gain: improved ? (best.score[0] / heurScore[0] - 1) * 100 : 0, fullSpace: binom(lib.length, size) });
  }
  function tick() {
    if (cancelled) { done(); return; }
    const stop = performance.now() + 30; let n = 0;
    for (;;) {
      const combo = en.next();
      if (!combo) { done(); return; }
      tested++;
      consider(combo, ev(combo, scanEnv).score);
      if ((++n & 15) === 0 && performance.now() > stop) break;
    }
    const now = performance.now();
    if (now - lastUi > 150) {
      lastUi = now;
      const f = en.fraction(), el = (now - t0) / 1000;
      ui.progress({ tested, fraction: f, elapsed: el, eta: f > 0.002 ? el * (1 - f) / f : null, pool: pool.length, lib: lib.length, r, upper: job.upper });
    }
    setTimeout(tick, 0);
  }
  return job;
}

export function rivenKey(state: BuildState) { return state.rv.on ? JSON.stringify([state.rv.el, state.rv.fac, state.rv.stats]) : ''; }
export function cacheKey(state: BuildState) {
  const c = state.custom;
  return [rivenKey(state), state.w ? state.w.key : '', state.idx, state.goal, state.T, state.shieldMech, state.reload, state.weak, state.cond, state.arc, JSON.stringify(state.arcState), state.autoArc, state.elemBonus, state.autoElem, state.exh ? state.budget : 'quick', state.level, state.eximus, state.sp, state.inc.join(','), state.exilus,
    state.forcedMods.join(','), [c.faction, c.health, c.shield, c.armor, c.cap, c.base].join(','), Array.from(disabled).sort().join('|')].join('#');
}

export function fxText(m: Mod, melee = false, kinboundActive = false, sacrificialActive = false) {
  const p: string[] = [];
  const add = (v: unknown, label: string) => { if (v) p.push((Number(v) > 0 ? '+' : '−') + Math.abs(Math.round(Number(v) * 100)) + '% ' + label); };
  const kin2 = kinboundActive && m.set === 'Kinbound';
  const sac2 = sacrificialActive && m.set === 'Sacrificial';
  const scale = kin2 || sac2 ? 1.25 : 1;
  const fdmg = kin2 && m.faction === 'Sentient' ? 0.70 : sac2 && m.faction === 'Sentient' ? 0.4125 : m.fdmg;
  add(m.dmg ? Number(m.dmg) * scale : 0, 'base damage');
  if (m.elem) {
    const el = m.element ? String(m.element) : 'Elemental';
    p.push((Number(m.elem) > 0 ? '+' : '−') + Math.abs(Math.round(Number(m.elem) * 100)) + '% ' + el + ' damage');
  }
  add(m.impact, 'Impact damage'); add(m.puncture, 'Puncture damage'); add(m.slash, 'Slash damage');
  if (m.punctureStacks) p.push('+' + m.punctureStacks + ' max Puncture stacks');
  add(m.dmgPerStatus, 'direct damage per unique status type');
  add(m.cc ? Number(m.cc) * scale : 0, 'critical chance'); add(m.cd, 'critical damage');
  add(m.sc, 'status chance'); add(m.sdmg || m.statusDamage, 'status damage'); add(m.dur, 'status duration');
  add(m.ms, 'multishot');
  add(m.fr ? Number(m.fr) * scale : 0, melee ? 'attack speed' : 'fire rate');
  add(m.mag, 'magazine capacity'); add(m.rl, 'reload speed');
  add(m.wpd, 'weak point damage'); add(m.wpcc, 'weak point critical chance');
  if (fdmg && m.faction) p.push('×' + (1 + Number(fdmg)).toFixed(2) + ' damage to ' + m.faction);
  if (m.forceProc) p.push(Math.round(m.forceProc.chance * 100) + '% chance on each ' + (m.forceProc.on === 'crit' ? 'critical hit' : 'hit') + ' to force a ' + m.forceProc.type + ' status');
  if (m.procConvert) p.push(Math.round(m.procConvert.chance * 100) + '% of ' + m.procConvert.from + ' status procs also apply ' + m.procConvert.to + (m.procConvert.slowChance ? ' (' + Math.round(m.procConvert.slowChance * 100) + '% below ' + m.procConvert.slowBelow + ' fire rate)' : ''));
  (m.locks || []).forEach((l) => { p.push(l === 'fr' ? 'fire rate cannot be modified' : l === 'ms' ? 'multishot cannot be modified' : l + ' cannot be modified'); });
  if (m.condition) p.push('Condition: ' + m.condition);
  return p.join(' · ');
}
export { ARC, INC, LIB };
