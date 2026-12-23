import { ENEMIES_DATA } from '../../data';
import { findFromParams, type Weapon } from '../catalog';
import { ARC_KINSHIP_MAX_BUFFS, ARC_OVERCHARGE_ENERGY_MAX, ARC_WARFRAME_ARMOR_MAX, ARC_EXPOSURE_MAX_STACKS, ARC_RETALIATION_SHIELDS_MAX, ARC_RETALIATION_OVERSHIELDS_MAX, BUDGETS, DEFAULT_ARC_STATE, GOALS, RV_FIELDS, SLOT_COUNT, TIMES, normalizeEnemyConfig } from './model';
import type { BudgetKey, BuildState, Goal, RivenState } from './types';

const ED = ENEMIES_DATA;

function intParam(params: URLSearchParams, k: string, d: number, lo: number, hi: number) {
  const v = parseInt(params.get(k) || '', 10);
  return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
}

function incParam(params: URLSearchParams, i: number) {
  const a = (params.get('inc') || '').split(',');
  const n = parseInt(a[i] || '', 10);
  return isFinite(n) ? n : -1;
}

function forcedParam(params: URLSearchParams) {
  const out: string[] = [];
  (params.get('fm') || '').split(',').slice(0, 8).forEach((raw, i) => {
    const name = raw.trim();
    if (name && !out.includes(name)) out[i] = name; // keep slot positions; drop duplicates
  });
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}

export function parseBuildState(params: URLSearchParams): BuildState {
  const legacy = ED.enemies.find((e) => e.name === params.get('enemy')) || null;
  const tRaw = intParam(params, 'time', 60, 1, 9999);
  const weakRaw = intParam(params, 'weak', 0, 0, 100);
  const w = findFromParams(params);
  const ai = parseInt(params.get('attack') || '', 10);
  const idx = w ? (isNaN(ai) ? w.mainIdx : Math.min(Math.max(ai, 0), w.entries.length - 1)) : 0;
  const rv: RivenState = {
    on: params.get('rv') === '1',
    el: ['Heat', 'Cold', 'Electricity', 'Toxin'].includes(params.get('rvel') || '') ? (params.get('rvel') || '') : '',
    fac: ['Grineer', 'Corpus', 'Infested'].includes(params.get('rvfac') || '') ? (params.get('rvfac') || '') : '',
    stats: {},
  };
  RV_FIELDS.forEach(([key, param]) => {
    const v = params.get(param);
    rv.stats[key] = v !== null && isFinite(parseFloat(v)) ? String(v) : '';
  });
  const faction = params.get('cf');
  const forcedMods = forcedParam(params);
  if (rv.on && forcedMods.length > SLOT_COUNT - 1) forcedMods.length = SLOT_COUNT - 1;
  const custom = normalizeEnemyConfig({
    faction: faction && ED.factions[faction] ? faction : (legacy ? legacy.faction : 'Grineer'),
    health: intParam(params, 'ch', legacy ? legacy.health : 300, 1, 1e9),
    shield: intParam(params, 'cs', legacy ? legacy.shield : 0, 0, 1e9),
    armor: intParam(params, 'ca', legacy ? legacy.armor : 500, 0, 1e9),
    cap: intParam(params, 'cc', legacy ? (legacy.armorCap || 0) : 0, 0, 1e9),
    base: intParam(params, 'cb', legacy ? legacy.baseLevel : 8, 1, 9999),
  });
  return {
    w, idx,
    goal: (GOALS[params.get('goal') as Goal] ? params.get('goal') : 'dps') as Goal,
    inc: [incParam(params, 0), incParam(params, 1), incParam(params, 2)],
    T: TIMES.includes(tRaw) ? tRaw : 60,
    reload: params.get('reload') !== '0',
    autoArc: params.get('autoarc') === '1',
    autoElem: params.get('autoelem') === '1',
    elemBonus: params.get('elembonus') || '',
    seed: 1,
    exilus: params.get('exilus') || '',
    arc: params.get('arc') || '',
    arcState: {
      overcharge: params.get('overcharge') !== '0',
      accuracy: params.get('accuracy') !== '0',
      akimbo: params.get('akimbo') !== '0',
      dauntless: params.get('dauntless') !== '0',
      scourge: params.get('scourge') !== '0',
      kinshipBuffs: intParam(params, 'buffs', DEFAULT_ARC_STATE.kinshipBuffs, 0, ARC_KINSHIP_MAX_BUFFS),
      primaryOverchargeActive: params.get('primaryovercharge') !== '0',
      primaryOverchargeEnergy: intParam(params, 'maxenergy', DEFAULT_ARC_STATE.primaryOverchargeEnergy, 0, ARC_OVERCHARGE_ENERGY_MAX),
      warframeArmor: intParam(params, 'wfarmor', DEFAULT_ARC_STATE.warframeArmor, 0, ARC_WARFRAME_ARMOR_MAX),
      vendettaClose: params.get('vendetta') !== '0',
      fractalResetActive: params.get('fractal') !== '0',
      meleeExposureStacks: intParam(params, 'exposure', DEFAULT_ARC_STATE.meleeExposureStacks, 0, ARC_EXPOSURE_MAX_STACKS),
      retaliationShields: intParam(params, 'shields', DEFAULT_ARC_STATE.retaliationShields, 0, ARC_RETALIATION_SHIELDS_MAX),
      retaliationOvershields: intParam(params, 'overshields', DEFAULT_ARC_STATE.retaliationOvershields, 0, ARC_RETALIATION_OVERSHIELDS_MAX),
    },
    weak: [0, 25, 50, 100].includes(weakRaw) ? weakRaw : 0,
    cond: params.get('cond') !== '0',
    exh: params.get('exh') === '1',
    budget: (BUDGETS[params.get('budget') as BudgetKey] ? params.get('budget') : 'fast') as BudgetKey,
    level: intParam(params, 'level', 60, 1, 9999),
    eximus: params.get('eximus') === '1',
    sp: params.get('sp') === '1',
    shieldMech: params.get('sg') === '1',
    custom,
    rv,
    forcedMods,
  };
}

export function buildParams(state: BuildState) {
  if (!state.w) return new URLSearchParams();
  const p = new URLSearchParams({ weapon: state.w.name, slot: state.w.slot, goal: state.goal, time: String(state.T), level: String(state.level) });
  if (state.eximus) p.set('eximus', '1');
  if (state.sp) p.set('sp', '1');
  if (state.shieldMech) p.set('sg', '1');
  const c = state.custom;
  p.set('cf', c.faction); p.set('ch', String(c.health)); p.set('cs', String(c.shield)); p.set('ca', String(c.armor));
  if (c.cap) p.set('cc', String(c.cap));
  p.set('cb', String(c.base));
  if (!state.reload) p.set('reload', '0');
  if (state.weak) p.set('weak', String(state.weak));
  if (state.exilus) p.set('exilus', state.exilus);
  if (state.rv.on) {
    p.set('rv', '1');
    if (state.rv.el) p.set('rvel', state.rv.el);
    if (state.rv.fac) p.set('rvfac', state.rv.fac);
    RV_FIELDS.forEach(([key, param]) => { if (state.rv.stats[key] !== '') p.set(param, state.rv.stats[key]); });
  }
  if (state.arc) p.set('arc', state.arc);
  if (!state.arcState.overcharge) p.set('overcharge', '0');
  if (!state.arcState.accuracy) p.set('accuracy', '0');
  if (!state.arcState.akimbo) p.set('akimbo', '0');
  if (!state.arcState.dauntless) p.set('dauntless', '0');
  if (!state.arcState.scourge) p.set('scourge', '0');
  if (state.arcState.kinshipBuffs !== DEFAULT_ARC_STATE.kinshipBuffs) p.set('buffs', String(state.arcState.kinshipBuffs));
  if (!state.arcState.primaryOverchargeActive) p.set('primaryovercharge', '0');
  if (state.arcState.primaryOverchargeEnergy !== DEFAULT_ARC_STATE.primaryOverchargeEnergy) p.set('maxenergy', String(state.arcState.primaryOverchargeEnergy));
  if (state.arcState.warframeArmor !== DEFAULT_ARC_STATE.warframeArmor) p.set('wfarmor', String(state.arcState.warframeArmor));
  if (!state.arcState.vendettaClose) p.set('vendetta', '0');
  if (!state.arcState.fractalResetActive) p.set('fractal', '0');
  if (state.arcState.meleeExposureStacks !== DEFAULT_ARC_STATE.meleeExposureStacks) p.set('exposure', String(state.arcState.meleeExposureStacks));
  if (state.arcState.retaliationShields !== DEFAULT_ARC_STATE.retaliationShields) p.set('shields', String(state.arcState.retaliationShields));
  if (state.arcState.retaliationOvershields !== DEFAULT_ARC_STATE.retaliationOvershields) p.set('overshields', String(state.arcState.retaliationOvershields));
  if (state.autoArc) p.set('autoarc', '1');
  if (state.inc.some((v) => v >= 0)) p.set('inc', state.inc.join(','));
  if (state.forcedMods.length) p.set('fm', state.forcedMods.join(','));
  if (state.elemBonus) p.set('elembonus', state.elemBonus);
  if (state.autoElem) p.set('autoelem', '1');
  if (!state.cond) p.set('cond', '0');
  if (state.exh) { p.set('exh', '1'); p.set('budget', state.budget); }
  if (state.idx !== state.w.mainIdx) p.set('attack', String(state.idx));
  return p;
}

export function setWeapon(state: BuildState, w: Weapon, idx = w.mainIdx): BuildState {
  const inc: [number, number, number] = state.w && state.w.name !== w.name ? [-1, -1, -1] : state.inc;
  return { ...state, w, idx, inc };
}
