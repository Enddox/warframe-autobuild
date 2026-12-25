/* URL state and verdict helpers for the dedicated two-Riven comparison page. */
import { RV_FIELDS, rvNum } from './model';
import { buildParams, parseBuildState } from './state';
import type { BuildState, RivenState } from './types';
import type { MarginalEstimate } from '../../engines/marginal';

export interface CompareState { base: BuildState; a: RivenState; b: RivenState; }

const ELEMENTS = ['Heat', 'Cold', 'Electricity', 'Toxin'];
const FACTIONS = ['Grineer', 'Corpus', 'Infested'];

export function emptyCompareRiven(): RivenState {
  return { on: true, el: '', fac: '', stats: {} };
}

export function rivenHasStats(rv: RivenState): boolean {
  return RV_FIELDS.some(([key]) => {
    const raw = rv.stats[key];
    return raw !== undefined && raw !== '' && isFinite(parseFloat(raw)) && rvNum(rv, key) !== 0;
  });
}

function parsePrefixedRiven(params: URLSearchParams, prefix: string): RivenState {
  const stats: Record<string, string> = {};
  for (const [key, param] of RV_FIELDS) {
    const raw = params.get(prefix + param);
    stats[key] = raw !== null && isFinite(parseFloat(raw)) ? String(raw) : '';
  }
  const el = params.get(prefix + 'rvel') || '';
  const fac = params.get(prefix + 'rvfac') || '';
  return { on: true, el: ELEMENTS.includes(el) ? el : '', fac: FACTIONS.includes(fac) ? fac : '', stats };
}

function appendPrefixedRiven(sp: URLSearchParams, prefix: string, rv: RivenState) {
  if (rv.el) sp.set(prefix + 'rvel', rv.el);
  if (rv.fac) sp.set(prefix + 'rvfac', rv.fac);
  for (const [key, param] of RV_FIELDS) {
    const raw = rv.stats[key];
    if (raw !== undefined && raw !== '') sp.set(prefix + param, raw);
  }
}

/* Base scenario uses the same standard URL params as Mod autobuild (weapon, slot, cf/ch/cs/ca/cc/cb,
 * level, weak, cond, reload, time, sg, attack, inc...). Rivens A/B use the same parameter names
 * prefixed with a/b: e.g. arvsc=145&arvms=191&brvcc=120, arvel=Heat, arvelv=60, arvfac=Grineer, arvfacv=30. */
export function parseCompareState(params: URLSearchParams): CompareState {
  const parsed = parseBuildState(params);
  const base: BuildState = {
    ...parsed,
    rv: { on: false, el: '', fac: '', stats: {} },
    forcedMods: [],
    autoArc: false,
    autoElem: false,
    elemBonus: '',
    exh: false,
    arc: '',
  };
  return { base, a: parsePrefixedRiven(params, 'a'), b: parsePrefixedRiven(params, 'b') };
}

export function compareParams(state: CompareState): URLSearchParams {
  if (!state.base.w) return new URLSearchParams();
  const sp = buildParams({
    ...state.base,
    rv: { on: false, el: '', fac: '', stats: {} },
    forcedMods: [],
    autoArc: false,
    autoElem: false,
    elemBonus: '',
    exh: false,
    arc: '',
  });
  appendPrefixedRiven(sp, 'a', state.a);
  appendPrefixedRiven(sp, 'b', state.b);
  return sp;
}

export type WinnerKind = 'a' | 'b' | 'tie' | 'none';
export interface CompareVerdict {
  winner: WinnerKind;
  /** Positive advantage of the winner over the other Riven, when available. */
  advantage: MarginalEstimate | null;
  /** Signed A-vs-B estimate: positive means Riven A is faster (T_B / T_A - 1). */
  signed: MarginalEstimate | null;
}

/* aOverB = paired study with full build A and variant B: gain > 0 means A kills faster.
 * bOverA = paired study with full build B and variant A: gain > 0 means B kills faster. */
export function verdictOf(aOverB?: MarginalEstimate | null, bOverA?: MarginalEstimate | null): CompareVerdict {
  const A = aOverB || null, B = bOverA || null;
  if (A && A.gain != null) {
    const g = A.gain, ci = A.ci;
    if (g > 0 && (ci == null || g - ci > 0)) return { winner: 'a', advantage: A, signed: A };
    if (g < 0 && (ci == null || g + ci < 0)) {
      const adv = B && B.gain != null && B.gain > 0 ? B : null;
      return { winner: 'b', advantage: adv, signed: A };
    }
    if (ci != null) return { winner: 'tie', advantage: null, signed: A };
    if (g > 0) return { winner: 'a', advantage: A, signed: A };
    if (g < 0) return { winner: 'b', advantage: B && B.gain != null && B.gain > 0 ? B : null, signed: A };
    return { winner: 'tie', advantage: null, signed: A };
  }
  if (B && B.gain != null) {
    if (B.gain > 0) return { winner: 'b', advantage: B, signed: B };
    if (B.gain < 0) return { winner: 'a', advantage: null, signed: B };
    return { winner: 'tie', advantage: null, signed: B };
  }
  if (A && A.missingVariant > 0) return { winner: 'a', advantage: null, signed: A };
  if (B && B.missingVariant > 0) return { winner: 'b', advantage: null, signed: B };
  return { winner: 'none', advantage: null, signed: null };
}
