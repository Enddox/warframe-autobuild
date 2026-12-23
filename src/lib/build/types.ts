import type { Weapon, AttackCalc } from '../catalog';
import type { EnemyStats } from '../../engines/enemy';
import type { Mod, WeaponEntry } from '../../types/warframe';

export type Goal = 'dps';
export type BudgetKey = 'fast' | 'deep' | 'max' | 'all';

export interface RivenState {
  on: boolean;
  el: string;
  fac: string;
  stats: Record<string, string>;
}

export interface EnemyConfig {
  faction: string;
  health: number;
  shield: number;
  armor: number;
  cap: number;
  base: number;
}

export interface ArcaneState {
  overcharge: boolean;
  accuracy: boolean;
  akimbo: boolean;
  dauntless: boolean;
  scourge: boolean;
  kinshipBuffs: number;
  primaryOverchargeActive: boolean;
  primaryOverchargeEnergy: number;
  warframeArmor: number;
  vendettaClose: boolean;
  fractalResetActive: boolean;
  meleeExposureStacks: number;
  retaliationShields: number;
  retaliationOvershields: number;
}

export interface BuildState {
  w: Weapon | null;
  idx: number;
  goal: Goal;
  inc: [number, number, number];
  T: number;
  reload: boolean;
  autoArc: boolean;
  autoElem: boolean;
  elemBonus: string;
  seed: number;
  exilus: string;
  arc: string;
  arcState: ArcaneState;
  weak: number;
  cond: boolean;
  exh: boolean;
  budget: BudgetKey;
  level: number;
  eximus: boolean;
  sp: boolean;
  shieldMech: boolean;
  custom: EnemyConfig;
  rv: RivenState;
  forcedMods: string[];
}

export interface BuildOpts {
  reload: boolean;
  weakRate: number;
  evoRl: number;
  arcane: any;
  passive?: { cd?: number } | null;
  cond?: boolean;
}

export interface BuildContext {
  w: Weapon;
  e: WeaponEntry;
  m: AttackCalc;
  base: any;
  fam: string;
  modelled: Mod[];
  lib: Mod[];
  fixed: Mod[];
  opts: BuildOpts;
  enemy: EnemyStats;
  goal: Goal;
  T: number;
  shieldMech?: boolean;
}

export interface ExhaustiveInfo {
  complete: boolean;
  cancelled: boolean;
  tested: number;
  pool: number;
  lib: number;
  r: number;
  seconds: number;
  improved: boolean;
  gain: number;
  fullSpace: number;
}

export interface ExhaustiveProgress {
  tested: number;
  fraction: number;
  elapsed: number;
  eta: number | null;
  pool: number;
  lib: number;
  r: number;
  upper: number;
}

export interface BuildResult {
  w: Weapon;
  e: WeaponEntry;
  m: AttackCalc;
  base: any;
  modelled: Mod[];
  lib: Mod[];
  chosen: Mod[];
  built: any;
  stock: any;
  evNone: any;
  evNoArc: any;
  contrib: Record<string, number>;
  steady: any;
  enemy: EnemyStats;
  fam: string;
  exh: ExhaustiveInfo | null;
  opts: BuildOpts;
}

export interface ExhaustiveHandle {
  upper: number;
  cancel: () => void;
  start: () => void;
}

export interface ExhaustiveUi {
  progress: (p: ExhaustiveProgress) => void;
  done: (mods: Mod[], info: ExhaustiveInfo) => void;
}
