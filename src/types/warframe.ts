export type Slot = 'Primary' | 'Secondary' | 'Melee';

export type DamageType =
  | 'Impact'
  | 'Puncture'
  | 'Slash'
  | 'Heat'
  | 'Cold'
  | 'Electricity'
  | 'Toxin'
  | 'Blast'
  | 'Radiation'
  | 'Gas'
  | 'Magnetic'
  | 'Viral'
  | 'Corrosive'
  | 'Tau'
  | 'Bind'
  | 'Marrow'
  | 'Rend'
  | 'Void';

export interface WeaponEntry {
  Name: string;
  AttackName?: string;
  Trigger?: string;
  Class?: string;
  Slot?: string;
  BaseDamage?: string;
  TotalDamage?: string;
  BaseDps?: string;
  AvgShotDmg?: string;
  BurstDps?: string;
  SustainedDps?: string;
  LifetimeDmg?: string;
  CritChance?: string;
  CritMultiplier?: string;
  StatusChance?: string;
  Multishot?: string;
  FireRate?: string;
  EffectiveFireRate?: string;
  Magazine?: string;
  Reload?: string;
  AmmoMax?: string;
  AmmoPickup?: string;
  AmmoCost?: string;
  Mastery?: string;
  IsSilent?: string;
  Introduced?: string;
  IntroducedDate?: string;
  InternalName?: string;
  Family?: string;
  MeleeRange?: string;
  SweepRadius?: string;
  ComboDur?: string;
  ForcedProcs?: string;
  ShotType?: string;
  ShotSpeed?: string;
  Accuracy?: string;
  IncarnonCharges?: string;
  IncarnonChargeGain?: string;
  Wiki?: string;
  [key: string]: string | undefined;
}

export interface WeaponDataset {
  source?: string;
  api?: string;
  dataset?: string;
  downloaded_at_utc?: string;
  count?: number;
  weapons: WeaponEntry[];
}

export interface ProcConvert {
  from: DamageType;
  to: DamageType;
  chance: number;
  slowChance?: number;
  slowBelow?: number;
}

export interface ForceProc {
  type: DamageType;
  chance: number;
  on: 'crit';
}

export interface Mod {
  name: string;
  category?: string;
  note?: string;
  verified?: boolean;
  modeled?: boolean;
  conditional?: boolean;
  condition?: string;
  wiki?: string;
  exilus?: boolean;
  isRiven?: boolean;
  set?: string;
  requiresTrigger?: string;
  requiresWeapon?: string;
  requiresWeapons?: string[];
  onlyClasses?: string[];
  excludeClasses?: string[];
  excludeWeapons?: string[];
  requiresWeakPoint?: boolean;
  excludes?: string[];
  locks?: string[];
  type?: string;
  element?: DamageType;
  faction?: string;
  dmg?: number;
  sc?: number;
  cc?: number;
  cd?: number;
  ms?: number;
  fr?: number;
  frBow?: number;
  rl?: number;
  mag?: number;
  elem?: number;
  impact?: number;
  puncture?: number;
  slash?: number;
  punctureStacks?: number;
  dmgPerStatus?: number;
  sdmg?: number;
  statusDamage?: number;
  fdmg?: number;
  dur?: number;
  wpd?: number;
  wpcc?: number;
  procConvert?: ProcConvert;
  forceProc?: ForceProc;
  [key: string]: unknown;
}

export interface ModFamily {
  label: string;
  mods: Mod[];
}

export interface ModSet {
  pieces: number;
  affectsWeaponDamage: boolean;
  bonus: string;
  tiers: string[];
  tierText: string;
  why: string;
  wiki?: string;
}

export interface ModsData {
  families: Record<string, ModFamily>;
  sets: Record<string, ModSet>;
}

export interface ArcaneRank {
  damagePerStack?: number;
  reloadSpeed?: number;
  resetBigCrits?: number;
  flatDamage?: number;
  maxDamage?: number;
  bonus?: number;
  ammoEfficiency?: number;
  [key: string]: number | undefined;
}

export interface Arcane {
  name: string;
  slot: Slot;
  kind: string;
  durationS?: number;
  maxStacks?: number;
  critPerHit?: number;
  ranks: ArcaneRank[];
  note?: string;
  effect?: string;
  disabledReason?: string;
  verified?: boolean;
  modeled?: boolean;
  wiki?: string;
  [key: string]: unknown;
}

export interface ArcanesData {
  arcanes: Arcane[];
}

export interface Faction {
  bonus?: string;
  scaling: string;
  mods?: Partial<Record<DamageType, number>>;
  weakMult?: number;
  shield?: boolean;
  armor?: boolean;
  statNote?: string;
  wiki?: string;
  wikiDamage?: string;
}

export interface EnemyPreset {
  name: string;
  faction: string;
  health: number;
  shield: number;
  armor: number;
  armorCap?: number;
  baseLevel: number;
  verified?: boolean;
  note?: string;
  weakMult?: number;
}

export interface EnemiesData {
  factions: Record<string, Faction>;
  enemies: EnemyPreset[];
}

export interface EvolutionPerk {
  name: string;
  dmgPerPellet?: number;
  msPerStack?: number;
  maxStacks?: number;
  reloadSpeed?: number;
  baseStatus?: number;
  baseCrit?: number;
  incarnonStatus?: number;
  note?: string;
}

export interface IncarnonWeapon {
  genesis: string;
  evo1: { name: string; note?: string };
  evo2: EvolutionPerk[];
  evo3: EvolutionPerk[];
  evo4: EvolutionPerk[];
}

export interface IncarnonData {
  source?: string;
  updated?: string;
  weapons: Record<string, IncarnonWeapon>;
}

export interface WikiData {
  home: string;
  sources: Record<string, string>;
  missingArcanes: Record<string, string>;
}
