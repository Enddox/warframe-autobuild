/* Catalogue: grouping weapon attacks, per-attack calculations, rankings and search.
 * Ported from vanilla app.js. */
import { DATASETS } from '../data';
import type { Slot, WeaponEntry } from '../types/warframe';
import { clean, num } from './format';

export const SLOTS: Slot[] = ['Primary', 'Secondary', 'Melee'];

// The melee dataset has no Incarnon attack rows, so melee Incarnon weapons use an exact-name list.
const MELEE_INCARNON = new Set([
  'Ack & Brunt', 'Anku', 'Bo', 'Ceramic Dagger', 'Destreza', 'Dual Ichor', 'Furax',
  'Hate', 'Innodem', 'Magistar', 'Nami Solo', 'Obex', 'Okina', 'Praedos', 'Ruvox', 'Sibear', 'Skana', 'Thalys',
]);

export interface AttackCalc {
  total: number;
  cc: number;
  cm: number;
  sc: number;
  ms: number;
  rate: number;
  reload: number | null;
  mag: number | null;
  critEff: number;
  expDmg: number;
  baseShot: number;
  baseDps: number;
  expDps: number;
  critBonus: number;
  procs: number;
  procsShot: number;
  crits: number;
  burst: number | null;
  sustained: number | null;
  magDmg: number | null;
  lifetime: number | null;
}

export interface Weapon {
  key: string;
  name: string;
  slot: Slot;
  entries: WeaponEntry[];
  main: WeaponEntry;
  mainIdx: number;
  cls: string;
  incarnon: boolean;
  m: AttackCalc;
  wiki: string;
}

/* Per-attack calculations. */
export function calc(e: WeaponEntry, slot: Slot): AttackCalc {
  const melee = slot === 'Melee';
  const cc = num(e.CritChance) || 0;
  const cm = num(e.CritMultiplier) || 1;
  const critEff = 1 + cc * (cm - 1);
  const total = num(e.TotalDamage) || 0;
  const ms = melee ? 1 : (num(e.Multishot) || 1);
  const sc = num(e.StatusChance) || 0;
  let expDmg = num(e.AvgShotDmg);
  if (expDmg === null) expDmg = total * ms * critEff;
  const rate = melee ? (num(e.FireRate) || 0) : (num(e.EffectiveFireRate) || num(e.FireRate) || 0);
  const baseShot = critEff > 0 ? expDmg / critEff : expDmg;
  const expDps = expDmg * rate;
  const baseDps = baseShot * rate;
  let procsShot = num(e.AvgProcCount);
  if (procsShot === null) procsShot = Math.min(sc, 1) * ms;
  let mag = melee ? null : num(e.Magazine);
  if (mag !== null && mag <= 0) mag = null;
  const reload = melee ? null : num(e.Reload);
  const ammoMax = melee ? null : num(e.AmmoMax);
  const ammoCost = num(e.AmmoCost) || 1;
  const burst = melee ? null : (num(e.BurstDps) !== null ? num(e.BurstDps) : expDps);
  let sustained: number | null = null;
  if (!melee) {
    sustained = num(e.SustainedDps);
    if (sustained === null && mag && rate) sustained = expDmg * mag / (mag / rate + (reload || 0));
  }
  let lifetime: number | null = null;
  if (!melee) {
    lifetime = num(e.LifetimeDmg);
    if (lifetime === null && ammoMax !== null && mag) lifetime = expDmg * (ammoMax + mag) / ammoCost;
  }
  return {
    total, cc, cm, sc, ms, rate, reload, mag,
    critEff, expDmg, baseShot, baseDps, expDps,
    critBonus: expDps - baseDps, procs: procsShot * rate, procsShot, crits: Math.min(1, cc) * ms * rate,
    burst, sustained, magDmg: mag ? expDmg * mag : null, lifetime,
  };
}

export const bySlot: Record<Slot, Weapon[]> = { Primary: [], Secondary: [], Melee: [] };
export const byKey = new Map<string, Weapon>();
export let snapshot: string | null = null;

SLOTS.forEach((slot) => {
  const src = DATASETS[slot];
  if (!src || !Array.isArray(src.weapons)) return;
  if (src.downloaded_at_utc && (!snapshot || src.downloaded_at_utc > snapshot)) snapshot = src.downloaded_at_utc;
  const groups = new Map<string, WeaponEntry[]>();
  src.weapons.forEach((e) => {
    if (!e || !e.Name) return;
    if (!groups.has(e.Name)) groups.set(e.Name, []);
    groups.get(e.Name)!.push(e);
  });
  groups.forEach((entries, name) => {
    const main = entries.find((e) => e.AttackName === 'Normal Attack') || entries[0];
    const w: Weapon = {
      key: `${slot}|${name}`, name, slot, entries, main, mainIdx: entries.indexOf(main),
      cls: clean(main.Class) || '',
      incarnon: slot === 'Melee' ? MELEE_INCARNON.has(name) : entries.some((e) => /incarnon/i.test(e.AttackName || '')),
      m: calc(main, slot),
      wiki: main.Wiki || entries.find((e) => e.Wiki)?.Wiki || '',
    };
    bySlot[slot].push(w);
    byKey.set(w.key, w);
  });
  bySlot[slot].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
});

export const all: Weapon[] = [...bySlot.Primary, ...bySlot.Secondary, ...bySlot.Melee];

const rankCache: Record<string, number[]> = {};
export function rank(slot: Slot, metric: keyof AttackCalc, value: number | null) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const k = `${slot}:${metric}`;
  if (!rankCache[k]) {
    rankCache[k] = bySlot[slot]
      .map((w) => w.m[metric] as number | null)
      .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v))
      .sort((a, b) => b - a);
  }
  const arr = rankCache[k];
  let lo = 0, hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] > value) lo = mid + 1; else hi = mid;
  }
  return { pos: lo + 1, of: arr.length };
}

export function search(q: string, limit = 12, slot?: Slot | null) {
  q = (q || '').toLowerCase().trim();
  if (!q) return [];
  const out: Array<{ w: Weapon; s: number }> = [];
  all.forEach((w) => {
    if (slot && w.slot !== slot) return;
    const n = w.name.toLowerCase();
    let s = -1;
    if (n === q) s = 0;
    else if (n.startsWith(q)) s = 1;
    else if (n.indexOf(' ' + q) !== -1) s = 2;
    else if (n.indexOf(q) !== -1) s = 3;
    if (s >= 0) out.push({ w, s });
  });
  out.sort((a, b) => a.s - b.s || a.w.name.localeCompare(b.w.name));
  return out.slice(0, limit).map((o) => o.w);
}

export type RoutePage = 'detail' | 'build' | 'weapons';
export function weaponUrl(w: Pick<Weapon, 'name' | 'slot'>, page: RoutePage = 'detail', extra?: Record<string, string | number>) {
  const p = new URLSearchParams({ weapon: w.name, slot: w.slot });
  if (extra) Object.keys(extra).forEach((k) => p.set(k, String(extra[k])));
  return `/${page}?${p.toString()}`;
}

export function findFromParams(params: URLSearchParams) {
  const name = params.get('weapon') || params.get('name');
  const slot = params.get('slot');
  if (!name) return null;
  if (slot && byKey.has(`${slot}|${name}`)) return byKey.get(`${slot}|${name}`) || null;
  return all.find((w) => w.name === name) || null;
}

export function missingData() {
  return SLOTS.every((s) => !bySlot[s].length);
}
