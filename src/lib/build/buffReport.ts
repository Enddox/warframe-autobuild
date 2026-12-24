/* Human-readable report of every dynamic stack buff that the event engine can track.
 * Values are derived from the same cfg fields that `playerStats()` uses in combat.ts, so the
 * displayed stat ranges match what the simulation actually applies at those stack counts.
 */
import { fmt, pct } from '../format';

export interface BuffObserved { min: number; max: number; }

export interface BuffReportRow {
  key: string;
  name: string;
  /** Stack/state range: "0 – 4 / 4 stacks", "inactive – active", "inactive". */
  head: string;
  /** Stat range at the observed min/max, plus the theoretical cap when it was not reached. */
  detail: string;
  hint: string;
  observed: BuffObserved;
  cap: number | null;
  binary: boolean;
  /** Observed max is above zero. */
  active: boolean;
  /** Observed min and max differ. */
  changed: boolean;
}

const EPS = 1e-9;

interface Metric { label: string; at: (n: number) => string; }

function obsOf(observed: Record<string, BuffObserved> | undefined, key: string): BuffObserved {
  const o = observed && observed[key];
  if (!o || !Number.isFinite(o.min) || !Number.isFinite(o.max)) return { min: 0, max: 0 };
  return { min: Math.max(0, o.min), max: Math.max(0, o.max) };
}
const fmtN = (n: number) => fmt(n, Number.isInteger(n) ? 0 : 2);
const z = (v: number) => Math.abs(v) < 1e-9 ? 0 : v; // avoid "-0"/"-0.0%" from 0.4 x 3 - 1.2 floating noise
function range(a: number, b: number, f: (n: number) => string) {
  return Math.abs(a - b) <= EPS ? f(a) : `${f(a)} – ${f(b)}`;
}
function describe(metrics: Metric[], o: BuffObserved, cap: number | null) {
  const parts = metrics.map((m) => `${m.label} ${range(o.min, o.max, m.at)}`);
  let text = parts.join('; ');
  if (cap != null && o.max < cap - EPS) {
    text += ` (cap ${fmtN(cap)}: ${metrics.map((m) => `${m.label} ${m.at(cap)}`).join('; ')})`;
  }
  return text;
}
function binaryHead(o: BuffObserved) {
  const lo = o.min > EPS, hi = o.max > EPS;
  if (lo && hi) return 'active';
  if (hi) return 'inactive – active';
  return 'inactive';
}
function observedText(o: BuffObserved, cap: number | null, unit = 'stacks') {
  return `${range(o.min, o.max, fmtN)}${cap != null ? ` of ${fmtN(cap)}` : ''} ${unit}`;
}

export function dynamicBuffReport(cfg: any, observed?: Record<string, BuffObserved>): BuffReportRow[] {
  if (!cfg) return [];
  const d = cfg.dyn || {};
  const rows: BuffReportRow[] = [];
  const nameOf = (obj: any, fallback: string) => (obj && obj.name) || fallback;
  const msAllowed = !!d.allowMs && !cfg.melee;
  // Multishot at zero stacks of the buff, plus its additive % contribution in units of base ms0.
  const msAt = (extraPct: number) => fmt(z((d.pBase || 0) + (msAllowed ? (d.ms0 || 1) * extraPct : 0)), 2) + 'x';

  const pushStacks = (key: string, name: string, cap: number | null, metrics: Metric[], mechanics: string) => {
    const o = obsOf(observed, key);
    rows.push({
      key, name,
      head: `${range(o.min, o.max, fmtN)}${cap != null ? ` / ${fmtN(cap)}` : ''} stacks`,
      detail: describe(metrics, o, cap),
      hint: `${mechanics} Observed across all runs: ${observedText(o, cap)}.`,
      observed: o, cap, binary: false,
      active: o.max > EPS, changed: o.max > o.min + EPS,
    });
  };

  const pushBinary = (key: string, name: string, metric: Metric, mechanics: string, cap: number | null = 1) => {
    const raw = obsOf(observed, key);
    const o = { min: raw.min > EPS ? 1 : 0, max: raw.max > EPS ? 1 : 0 };
    rows.push({
      key, name,
      head: binaryHead(o),
      detail: `${metric.label} ${o.max > 0 ? range(o.min, o.max, metric.at) : `${metric.at(0)} (active: ${metric.at(1)})`}`,
      hint: `${mechanics} Observed across all runs: ${binaryHead(o)}.`,
      observed: raw, cap, binary: true,
      active: o.max > 0, changed: o.max > o.min,
    });
  };

  // --- Galvanized mods (kill stacks / weak-point kills) ---
  if (d.galvMs) {
    pushStacks('gdN', nameOf(d.galvMs, 'Galvanized multishot'), d.galvMs.max, [
      { label: 'Multishot', at: (n) => msAt(n * (d.msPerGalv || 0)) },
    ], msAllowed
      ? `On kill: +${pct(d.msPerGalv || 0, 0)} multishot per stack (additive with multishot mods), ${fmtN(d.galvMs.dur)} s, max ${d.galvMs.max} stacks. Multishot shown includes static mods plus this buff's stacks only; other dynamic multishot buffs add on top.`
      : 'Multishot is locked by another equipped mod, so these stacks add no multishot.');
  }
  if (d.galvCc) {
    pushStacks('gcN', nameOf(d.galvCc, 'Galvanized critical chance'), d.galvCc.max, [
      { label: 'Crit chance', at: (n) => pct(z((d.ccStatic || 0) + n * (d.ccPerGalv || 0)), 1) },
    ], `Weak-point kills add +${pct(d.galvCc.per || 0, 0)} critical chance per stack (${pct(d.galvCc.per || 0, 0)} of base crit per stack, additive with crit mods), ${fmtN(d.galvCc.dur)} s each, max ${d.galvCc.max} stacks. Body-shot crit chance is shown.`);
  }
  if (d.galvCd) {
    pushStacks('galvCdN', nameOf(d.galvCd, 'Galvanized critical damage'), d.galvCd.max, [
      { label: 'Crit damage', at: (n) => fmt(z((d.cmStatic || 0) + n * (d.cmPerGalv || 0)), 2) + 'x' },
    ], `On kill: +${pct(d.galvCd.per || 0, 0)} critical damage per stack (additive with crit damage mods), ${fmtN(d.galvCd.dur)} s, max ${d.galvCd.max} stacks.`);
  }
  if (d.galvSc) {
    pushStacks('gsDurN', nameOf(d.galvSc, 'Galvanized status chance'), d.galvSc.max, [
      { label: 'Status chance', at: (n) => pct(Math.max(0, z((d.sc0 || 0) * (1 + (d.scStaticPct || 0) + n * (d.scPerGalv || 0)))), 1) },
    ], `On kill: +${pct(d.galvSc.per || 0, 0)} status chance per stack (additive with status mods), ${fmtN(d.galvSc.dur)} s, max ${d.galvSc.max} stacks.`);
  }
  if (d.galvGs) {
    pushStacks('gsN', nameOf(d.galvGs, 'Galvanized damage per status'), d.galvGs.max, [
      { label: 'Direct damage per unique status type', at: (n) => '+' + pct(z((d.gsStatic || 0) + n * (d.gsPerGalv || 0)), 0) },
    ], `On kill: +${pct(d.galvGs.per || 0, 0)} direct damage per unique status type on the target per stack, ${fmtN(d.galvGs.dur)} s, max ${d.galvGs.max} stacks. Multiplied by the number of unique status types (U) on the target; additive with base damage mods.`);
  }

  // --- Kill-stack arcanes (Merciless / Deadhead) ---
  if (cfg.arc) {
    const a = cfg.arc;
    pushStacks('arcN', nameOf(a, 'Kill-stack arcane'), a.max, [
      { label: 'Base damage', at: (n) => '+' + pct(z(n * (a.per || 0)), 0) },
    ], `On kill${a.weakOnly ? ' (weak-point kills only)' : ''}: +${pct(a.per || 0, 0)} base damage per stack (additive with base damage mods), ${fmtN(a.dur)} s, max ${a.max} stacks; stacks decay one at a time.`);
  }
  if (cfg.arcFlare) {
    const a = cfg.arcFlare;
    pushStacks('flareStacks', nameOf(a, 'Cascadia Flare'), a.max, [
      { label: 'Base damage', at: (n) => '+' + pct(z(n * (a.per || 0)), 0) },
    ], `Each Heat proc adds 1 stack (at most one per shot/tick), shared ${fmtN(a.dur)} s timer, max ${a.max} stacks; +${pct(a.per || 0, 0)} base damage per stack (additive with base damage mods).`);
  }
  if (cfg.arcProcSet) {
    const a = cfg.arcProcSet;
    const metrics: Metric[] = [
      { label: 'Crit damage', at: (n) => fmt(z((d.cmStatic || 0) + n * (d.cm0 || 1) * (a.perCd || 0)), 2) + 'x' },
      { label: 'Multishot', at: (n) => msAt(n * (a.perMs || 0)) },
    ];
    pushStacks('frostSet', nameOf(a, a.trigger === 'Toxin' ? 'Primary Blight' : 'Primary Frostbite'), a.cap, metrics,
      `Each ${a.trigger} proc adds 1 stack, shared ${fmtN(a.dur)} s timer, max ${a.cap} stacks; +${pct(a.perCd || 0, 2)} critical damage and +${pct(a.perMs || 0, 2)} multishot per stack (additive with crit damage/multishot mods). Multishot shown includes static mods plus this buff's stacks only; other dynamic multishot buffs add on top.`);
  }
  if (cfg.arcVoltage) {
    const a = cfg.arcVoltage;
    const metrics: Metric[] = [
      { label: 'Multishot', at: (n) => msAt(n * (a.perMs || 0)) },
      { label: 'Reload speed', at: (n) => '+' + pct(z(n * (a.perRl || 0)), 1) },
    ];
    if ((d.reloadBase || 0) > 0) {
      metrics.push({ label: 'Reload time', at: (n) => fmt(z((d.reloadBase || 0) / Math.max(0.05, (d.reloadDenomBase || 1) + n * (a.perRl || 0))), 2) + ' s' });
    }
    pushStacks('voltage', nameOf(a, 'Conjunction Voltage'), a.cap, metrics,
      `Each Electricity proc adds 1 stack, shared ${fmtN(a.dur)} s timer, max ${a.cap} stacks; +${pct(a.perMs || 0, 1)} multishot and +${pct(a.perRl || 0, 1)} reload speed per stack (additive with multishot/reload mods). Multishot shown includes static mods plus this buff's stacks only; other dynamic multishot buffs add on top.`);
  }
  if (cfg.arcCrux) {
    const a = cfg.arcCrux;
    pushStacks('crux', nameOf(a, 'Primary Crux'), a.cap, [
      { label: 'Status chance', at: (n) => pct(Math.max(0, z((d.sc0 || 0) * (1 + (d.scStaticPct || 0) + n * (a.perSc || 0)))), 1) },
      { label: 'Ammo efficiency', at: (n) => '+' + pct(Math.max(0, z(Math.min(0.75, (d.ammoEffStatic || 0) + n * (a.perAmmo || 0)))), 0) },
    ], `Each weak-point hit (pellet) adds 1 stack, shared ${fmtN(a.dur)} s timer, max ${a.cap} stacks; +${pct(a.perSc || 0, 0)} status chance (additive with status mods) and +${pct(a.perAmmo || 0, 0)} ammo efficiency per stack (simulator cap +75% ammo efficiency).`);
  }

  // --- Primary Plated Round: the tracked value is the additive damage bonus, not a stack count ---
  if (cfg.arcPlated) {
    const full = (d.arcPlated && d.arcPlated.full) || cfg.arcPlated.full || 0;
    const raw = obsOf(observed, 'plated');
    const mechanics = full > 0
      ? `Full reload grants +${pct(full, 1)} base damage for ${fmtN((d.arcPlated && d.arcPlated.dur) || cfg.arcPlated.dur || 10)} s (additive with base damage mods); partial reloads are not simulated.`
      : 'Requires a reloadable magazine (not bows or battery weapons).';
    if (full <= 0) {
      rows.push({
        key: 'plated', name: nameOf(cfg.arcPlated, 'Primary Plated Round'),
        head: 'inactive', detail: 'No effect on this weapon (needs a non-bow, non-battery magazine)',
        hint: mechanics, observed: raw, cap: 0, binary: true, active: false, changed: false,
      });
    } else {
      const o = { min: raw.min > EPS ? 1 : 0, max: raw.max > EPS ? 1 : 0 };
      const active = o.max > 0;
      rows.push({
        key: 'plated', name: nameOf(cfg.arcPlated, 'Primary Plated Round'),
        head: binaryHead(o),
        detail: active
          ? `Base damage ${range(raw.min, Math.max(raw.min, raw.max), (v) => '+' + pct(Math.max(0, z(v)), 1))}`
          : `Base damage +0% (active: +${pct(full, 1)})`,
        hint: `${mechanics} Observed across all runs: ${binaryHead(o)}.`,
        observed: raw, cap: 1, binary: true, active, changed: o.max > o.min,
      });
    }
  }

  // --- Shotgun Chipflip: two independent 5 s binary buffs ---
  if (cfg.arcChip) {
    const a = cfg.arcChip;
    const baseName = nameOf(a, 'Shotgun Chipflip');
    const ccPer = a.ccPer != null ? a.ccPer : (d.cc0 || 0) * (a.critChance || 1.5);
    const cmPer = a.cmPer != null ? a.cmPer : (d.cm0 || 1) * (a.critDamage || 1.5);
    const common = `Weak Point hits with ${a.pellets || 3}+ pellets in one shot activate Heads for ${fmtN(a.dur || 5)} s; non-Weak Point hits with ${a.pellets || 3}+ pellets activate Tails for ${fmtN(a.dur || 5)} s. Both can be active together.`;
    pushBinary('chipHeads', `${baseName} (Heads)`, {
      label: 'Crit chance',
      at: (on) => pct(z((d.ccStatic || 0) + on * ccPer), 1),
    }, `${common} Heads: +${pct(a.critChance || 1.5, 0)} critical chance (additive with critical chance mods).`);
    pushBinary('chipTails', `${baseName} (Tails)`, {
      label: 'Crit damage',
      at: (on) => fmt(z((d.cmStatic || 0) + on * cmPer), 2) + 'x',
    }, `${common} Tails: +${pct(a.critDamage || 1.5, 0)} critical damage (additive with critical damage mods).`);
  }

  // --- Secondary Enervate: uncapped flat crit stacks that reset after Big Critical Hits ---
  if (cfg.arcCrit) {
    const a = cfg.arcCrit;
    const o = obsOf(observed, 'enS');
    const bonus = a.bonus || 0.1;
    rows.push({
      key: 'enS', name: nameOf(a, 'Secondary Enervate'),
      head: `${range(o.min, o.max, fmtN)} stacks`,
      detail: describe([{ label: 'Crit chance', at: (n) => pct(z((d.ccStatic || 0) + n * bonus), 1) }], o, null),
      hint: `Each shot that hits adds 1 stack (at most 30 activations/s): +${pct(bonus, 1)} flat critical chance per stack (additive with crit mods). No fixed stack cap; stacks reset after ${a.reset || 6} Big Critical Hits (orange or red crits). Observed across all runs: ${observedText(o, null)}.`,
      observed: o, cap: null, binary: false,
      active: o.max > EPS, changed: o.max > o.min + EPS,
    });
  }

  // Reached buffs first (stable order within each group), then configured buffs that never triggered.
  return rows.sort((a, b) => Number(b.changed) - Number(a.changed));
}
