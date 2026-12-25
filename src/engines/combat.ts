/* Deterministic expected-value and stochastic shot-by-shot event engine.
 *
 * Shared by engageDiscrete() (expected procs) and fightSim() (random rolls). Same rules and
 * timers in both: real shot/reload schedule, dynamic Galvanized/arcane stacks, status caps and
 * expiry, wiki DoT tick schedules/combine rules, armor strip ramp, shield/Overguard break rules.
 * Verified against the WARFRAME Wiki pages listed in docs/model.md.
 */
import * as S from './sim';
import { SHIELD_GATE_DURATION, shieldGateMultiplier, shieldRechargeDelay, shieldRechargePctPerSec, shieldRechargeIntegral } from './shield';

const TYPES = S.TYPES, DOT = S.DOT, C = S.curves;
const durOf = S.durOf, ticksOf = S.ticksOf;
const BLAST_K = S.BLAST_K, clamp = S.clamp;
const EPS = 1e-9;

function mod(enemy: any, type: string) { const m = enemy.mods && enemy.mods[type]; return m === undefined ? 1 : m; }

interface StackEntry { amt: number; exp: number; }
type StackTable = Record<string, StackEntry[]>;
interface BuffStack { n: number; exp: number; dur: number; max: number; per?: number; }
interface ChipShot { t: number; pH: number; pT: number; }
interface DotEv { t: number; kind: 'dot' | 'blast' | 'heat' | 'sample'; type?: string; raw: number; active: boolean; gen: number; gas?: GasInst; }
interface GasInst { active: boolean; exp: number; }
interface HeatState { id: number; tickDmg: number; expiry: number; nextTick: number; rampStart: number; stacks: number; }

class MinHeap<T> {
  private a: T[] = [];
  private cmp: (x: T, y: T) => number;
  constructor(cmp: (x: T, y: T) => number) { this.cmp = cmp; }
  get size() { return this.a.length; }
  peek(): T | undefined { return this.a[0]; }
  push(v: T) {
    const a = this.a; a.push(v); let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(a[p], a[i]) <= 0) break;
      const tmp = a[p]; a[p] = a[i]; a[i] = tmp; i = p;
    }
  }
  pop(): T | undefined {
    const a = this.a; if (!a.length) return undefined;
    const top = a[0], last = a.pop()!;
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        let l = i * 2 + 1, r = l + 1, m = i;
        if (l < a.length && this.cmp(a[l], a[m]) < 0) m = l;
        if (r < a.length && this.cmp(a[r], a[m]) < 0) m = r;
        if (m === i) break;
        const tmp = a[m]; a[m] = a[i]; a[i] = tmp; i = m;
      }
    }
    return top;
  }
}

/* ---------------- runtime state ---------------- */
class Session {
  cfg: any; enemy: any; expected: boolean; respawn: boolean; T: number; rand: () => number;
  shieldMech = false; maxKills = Infinity;
  // Optional enemy shield gate / regeneration state.
  shieldAccum = 0; shieldLastHit = -Infinity; shieldLastUpdate: number | null = null;
  gateUntil: number | null = null; rechargeStart: number | null = null;
  // Continuous beam state (merged multishot tick, per-target damage ramp, infinite Microwave status).
  beam: any = null; microwave = false; beamRamp = 1; beamLastHit: number | null = null;
  trackStats = false; buffExt: Record<string, { min: number; max: number }> = {};
  trace: any = null;
  now = 0; endedAt: number | null = null; capped = false;
  O = 0; Sh = 0; H = 0; maxO = 0; maxSh = 0; maxH = 0; tO: number | null = null; tS: number | null = null;
  gen = 0;
  status: StackTable = {};
  coldFreezeUntil: number | null = null;
  heat: HeatState | null = null; heatExpiredAt: number | null = null; heatId = 0;
  gasInstances: GasInst[] = [];
  blasts: Array<{ raw: number; amt: number; ev: DotEv }> = [];
  mk: StackTable = {};
  // Player buffs
  killBuffs: Record<string, BuffStack> = {};
  galvCcExps: number[] = [];
  shared: Record<string, BuffStack> = {};
  arcKill: BuffStack | null = null;
  plated: { start: number; until: number; bonus: number } = { start: Infinity, until: -Infinity, bonus: 0 };
  chipHeadsUntil = -Infinity; chipTailsUntil = -Infinity;
  chipHistory: ChipShot[] = [];
  enervate = { n: 0, big: 0, lastInc: -Infinity };
  prevWeak = false; prevWeakProb = 0;
  // Shot state
  heap = new MinHeap<DotEv>((a, b) => a.t - b.t);
  nextShot = 0; ammoLeft = 0; reloading = false; reloadStart = 0; reloadEnd = 0;
  arcN = 0; // generic killStacks arc count is also kept synced in arcKill
  events = { kills: [] as Array<{ t: number; weak: boolean; gen: number; arcN?: number }>, reloads: [] as Array<{ start: number; end: number }>, shots: [] as number[] };
  damageTotals: Record<string, number> = { direct: 0, dot: 0, arcane: 0, blast: 0, magnetic: 0 };
  procTotals: Record<string, number> = {};
  statusApplied: Record<string, number> = {};
  critHits = 0; hitCount = 0; shotsFired = 0; reloadTime = 0;
  traceDamage: any = null;

  constructor(cfg: any, enemy: any, o: { expected: boolean; respawn: boolean; T: number; rand?: () => number; trace?: any; stack0?: number; shieldMech?: boolean; maxKills?: number; trackStats?: boolean }) {
    this.cfg = cfg; this.enemy = enemy; this.expected = o.expected; this.respawn = o.respawn; this.T = o.T;
    this.shieldMech = !!o.shieldMech; this.maxKills = o.maxKills == null ? Infinity : o.maxKills;
    this.trackStats = !!o.trackStats;
    this.beam = cfg.beam || null;
    this.beamRamp = this.beam ? this.beam.rampStart : 1;
    this.rand = o.rand || (() => 0.5);
    this.trace = o.trace || null;
    this.traceDamage = this.trace ? this.trace : null;
    this.maxO = enemy.overguard || 0; this.maxSh = enemy.shield || 0; this.maxH = enemy.health || 0;
    const d = cfg.dyn || {};
    // Persistent kill-stack sources: Galvanized mods and kill-stack arcanes.
    for (const key of ['galvMs', 'galvCd', 'galvSc', 'galvGs']) {
      const r = (d as any)[key]; if (r) this.killBuffs[key] = { n: 0, exp: 0, dur: r.dur, max: r.max, per: r.per };
    }
    if (cfg.arc) {
      this.arcKill = { n: o.stack0 || 0, exp: (o.stack0 || 0) > 0 ? cfg.arc.dur : 0, dur: cfg.arc.dur, max: cfg.arc.max, per: cfg.arc.per };
    }
    if (cfg.arcFlare) this.shared.flare = { n: 0, exp: 0, dur: cfg.arcFlare.dur, max: cfg.arcFlare.max, per: cfg.arcFlare.per };
    if (cfg.arcProcSet) this.shared.procSet = { n: 0, exp: 0, dur: cfg.arcProcSet.dur, max: cfg.arcProcSet.cap };
    if (cfg.arcVoltage) this.shared.voltage = { n: 0, exp: 0, dur: cfg.arcVoltage.dur, max: cfg.arcVoltage.cap };
    if (cfg.arcCrux) this.shared.crux = { n: 0, exp: 0, dur: cfg.arcCrux.dur, max: cfg.arcCrux.cap };
    this.ammoLeft = d.magCapacity != null ? d.magCapacity : 0;
    this.spawnTarget(0);
    if (this.trace) this.heap.push({ t: 0, kind: 'sample', raw: 0, active: true, gen: -1 });
  }

  /* ---------- stack helpers ---------- */
  private active(status: StackTable, type: string, t: number) {
    const a = status[type]; if (!a) return 0; let s = 0;
    for (let i = 0; i < a.length; i++) if (a[i].exp > t + EPS) s += a[i].amt;
    return s;
  }
  private prune(status: StackTable, type: string, t: number) {
    const a = status[type]; if (!a) return;
    for (let i = a.length - 1; i >= 0; i--) if (a[i].exp <= t + EPS) a.splice(i, 1);
  }
  private addStack(status: StackTable, type: string, amt: number, t: number, dur: number, cap = Infinity) {
    if (!(amt > EPS)) return 0;
    this.prune(status, type, t);
    const a = status[type] || (status[type] = []);
    let add = cap < Infinity ? Math.min(amt, cap) : amt;
    if (cap < Infinity) {
      let total = 0; for (const e of a) total += e.amt;
      let over = total + add - cap;
      while (over > EPS && a.length) {
        const e = a[0];
        if (e.amt <= over + EPS) { over -= e.amt; a.shift(); }
        else { e.amt -= over; over = 0; }
      }
    }
    if (add > EPS) a.push({ amt: add, exp: t + dur });
    return add;
  }
  private coldCap() { return this.O > 0 ? 4 : 10; }
  private isFrozen(t: number) { return this.coldFreezeUntil != null && t < this.coldFreezeUntil - EPS; }

  /* ---------- optional enemy shield gate / regeneration (wiki Shield#Shield Gating) ---------- */
  private shieldGateActive(t: number) { return this.gateUntil != null && t < this.gateUntil - EPS; }
  private integrateShieldRegen(from: number, to: number) {
    if (!(to > from + EPS) || !(this.maxSh > 0)) return;
    if (this.rechargeStart == null) this.rechargeStart = from;
    const e0 = Math.max(0, from - this.rechargeStart), e1 = Math.max(0, to - this.rechargeStart);
    const pct = shieldRechargePctPerSec(this.enemy.level || 1);
    const gain = this.maxSh * pct * shieldRechargeIntegral(e0, e1);
    this.Sh = Math.min(this.maxSh, this.Sh + gain);
    if (this.Sh >= this.maxSh - EPS) { this.Sh = this.maxSh; this.shieldAccum = 0; this.rechargeStart = null; }
  }
  private advanceShield(t: number) {
    if (!this.shieldMech) return;
    if (this.shieldLastUpdate == null) { this.shieldLastUpdate = t; return; }
    const t0 = this.shieldLastUpdate, dt = t - t0;
    this.shieldLastUpdate = t;
    if (!(dt > EPS) || !(this.maxSh > 0)) return;
    if (this.Sh >= this.maxSh - EPS) { this.Sh = this.maxSh; this.shieldAccum = 0; this.rechargeStart = null; return; }
    if (this.Sh < 0) this.Sh = 0;
    // Magnetic status prevents shield regeneration for its duration (wiki Shield).
    if (this.active(this.status, 'Magnetic', t0) > EPS) return;
    const delay = shieldRechargeDelay(this.shieldAccum);
    const regenFrom = this.shieldLastHit + delay;
    if (regenFrom >= t - EPS) return;
    this.integrateShieldRegen(Math.max(t0, regenFrom), t);
  }
  /* Advance the per-target continuous beam damage ramp (wiki Continuous Weapon):
   * starts at rampStart, rises linearly to 100% over rampTime while hitting; after decayDelay
   * without a hit it decays back to rampStart over decayTime. New targets restart at rampStart. */
  private takeBeamRamp(t: number) {
    const b = this.beam;
    if (!b) return 1;
    const start = b.rampStart;
    let f: number;
    if (this.beamLastHit == null) f = start;
    else {
      const gap = t - this.beamLastHit;
      let cur = this.beamRamp;
      if (gap > b.decayDelay + EPS) {
        const dec = Math.min(1, (gap - b.decayDelay) / b.decayTime);
        cur = Math.max(start, cur - (cur - start) * dec);
        f = cur; // re-hit starts from the decayed value, then ramps in later ticks
      } else {
        const dt = this.cfg.rate > 0 ? Math.min(gap, 1 / this.cfg.rate) : 0;
        f = Math.min(1, cur + (1 - start) * dt / b.rampTime);
      }
    }
    this.beamLastHit = t;
    this.beamRamp = f;
    return f;
  }
  cleanup(t: number) {
    this.advanceShield(t);
    // Cold freeze end: 3 Cold stacks remain (wiki Damage/Cold).
    if (this.coldFreezeUntil != null && t >= this.coldFreezeUntil - EPS) {
      this.status.Cold = [{ amt: 3, exp: t + durOf(this.cfg, 'Cold') }];
      this.coldFreezeUntil = null;
    }
    for (const k of Object.keys(this.status)) this.prune(this.status, k, t);
    // Heat expiry
    if (this.heat && t > this.heat.expiry + EPS) { this.heatExpiredAt = this.heat.expiry; this.heat = null; }
    // Lazy decay for kill-stack buffs (one stack per timeout, timer reset)
    for (const key of Object.keys(this.killBuffs)) {
      const b = this.killBuffs[key];
      while (b.n > 0 && t >= b.exp - EPS) { b.n--; b.exp += b.dur; if (b.n <= 0) b.exp = 0; }
    }
    if (this.arcKill) {
      const b = this.arcKill;
      while (b.n > 0 && t >= b.exp - EPS) { b.n--; b.exp += b.dur; if (b.n <= 0) b.exp = 0; }
    }
    for (const key of Object.keys(this.shared)) {
      const b = this.shared[key];
      if (b.n > 0 && t >= b.exp - EPS) { b.n = 0; b.exp = 0; }
    }
    // Galvanized Crosshairs/Scope individual stack expiry
    if (this.galvCcExps.length) {
      this.galvCcExps = this.galvCcExps.filter((e) => e > t + EPS);
    }
    // Gas instances: expire and evict dead
    for (const g of this.gasInstances) if (g.exp <= t + EPS) g.active = false;
    this.gasInstances = this.gasInstances.filter((g) => g.active && g.exp > t + EPS);
  }
  private heatActive(t: number) { return this.heat != null && t <= this.heat.expiry + EPS; }
  private uniqueStatusCount(t: number) {
    let U = 0;
    if (this.microwave) U++; // Nukor/Kuva Nukor unique status, infinite duration
    for (const k of TYPES) {
      if (k === 'Heat') { if (this.heatActive(t)) U++; }
      else if (k === 'Cold') { if (this.isFrozen(t) || this.active(this.status, 'Cold', t) > EPS) U++; }
      else if (k === 'Blast') { if (this.blasts.some((b) => b.ev.active)) U++; }
      else if (this.active(this.status, k, t) > EPS) U++;
    }
    return U;
  }
  private heatArmorFactor(t: number) {
    const durMult = this.cfg.durMult || 1;
    if (this.heat && t <= this.heat.expiry + EPS) {
      const steps = Math.min(4, Math.max(0, Math.floor((t - this.heat.rampStart) / (0.5 * durMult) + EPS)));
      return Math.pow(0.5, steps / 4);
    }
    if (this.heatExpiredAt != null) {
      const el = t - this.heatExpiredAt;
      if (el < 6 * durMult) {
        const done = Math.min(4, Math.floor(el / (1.5 * durMult) + EPS));
        return Math.pow(0.5, (4 - done) / 4);
      }
    }
    return 1;
  }

  /* ---------- player dynamic stats ---------- */
  private chipActiveProbs(t: number, _P: number) {
    if (!this.cfg.arcChip) return { pHead: 0, pTail: 0 };
    if (this.expected) {
      const dur = this.cfg.arcChip.dur;
      let ph = 0, pt = 0;
      for (const s of this.chipHistory) {
        if (s.t + dur > t + EPS) { ph = 1 - (1 - ph) * (1 - s.pH); pt = 1 - (1 - pt) * (1 - s.pT); }
      }
      return { pHead: ph, pTail: pt };
    }
    return { pHead: this.chipHeadsUntil > t + EPS ? 1 : 0, pTail: this.chipTailsUntil > t + EPS ? 1 : 0 };
  }
  private playerStats(t: number) {
    const cfg = this.cfg;
    const d = cfg.dyn;
    let P = d.msBase != null ? d.msBase : d.pBase;
    if (cfg.melee) P = 1;
    else if (!cfg.melee && d.allowMs) {
      let dynMs = 0;
      if (this.killBuffs.galvMs) dynMs += this.killBuffs.galvMs.n * d.msPerGalv;
      if (this.shared.procSet && cfg.arcProcSet) dynMs += this.shared.procSet.n * cfg.arcProcSet.perMs;
      if (this.shared.voltage && cfg.arcVoltage) dynMs += this.shared.voltage.n * cfg.arcVoltage.perMs;
      P += d.ms0 * dynMs;
    }
    // Galvanized crit chance stacks
    const galvCcN = this.galvCcExps.length;
    let scPct = d.scStaticPct;
    if (this.killBuffs.galvSc) scPct += this.killBuffs.galvSc.n * d.scPerGalv;
    if (this.shared.crux && d.arcCrux) scPct += this.shared.crux.n * d.arcCrux.perSc;
    const sc = Math.max(0, d.sc0 * (1 + scPct));
    let gs = d.gsStatic;
    if (this.killBuffs.galvGs) gs += this.killBuffs.galvGs.n * d.gsPerGalv;
    const chip = this.chipActiveProbs(t, P);
    const enervateBonus = cfg.arcCrit && !this.expected ? this.enervate.n * cfg.arcCrit.bonus : 0;
    const ccBody = d.ccStatic + galvCcN * d.ccPerGalv + (cfg.arcChip ? chip.pHead * cfg.arcChip.ccPer : 0) + enervateBonus;
    const ccWp = d.ccWpStatic + galvCcN * d.ccPerGalv + (cfg.arcChip ? chip.pHead * cfg.arcChip.ccPer : 0) + enervateBonus;
    let cm = d.cmStatic;
    if (this.killBuffs.galvCd) cm += this.killBuffs.galvCd.n * d.cmPerGalv;
    if (this.shared.procSet && cfg.arcProcSet) cm += this.shared.procSet.n * d.cm0 * cfg.arcProcSet.perCd;
    if (cfg.arcChip) cm += chip.pTail * cfg.arcChip.cmPer;
    if (cfg.arcDoughty && d.doughtyRank) {
      cm = d.cmStatic - (cfg.arcDoughty || 0) + Math.min(50, Math.round((d.punctureShare || 0) * (sc * 100) * 0.1 * d.doughtyRank * 10) / 10);
      // re-add the non-doughty dynamic stacks
      if (this.killBuffs.galvCd) cm += this.killBuffs.galvCd.n * d.cmPerGalv;
      if (this.shared.procSet && cfg.arcProcSet) cm += this.shared.procSet.n * d.cm0 * cfg.arcProcSet.perCd;
      if (cfg.arcChip) cm += chip.pTail * cfg.arcChip.cmPer;
    }
    const coldStacks = this.isFrozen(t) ? 10 : this.active(this.status, 'Cold', t);
    const coldBonus = this.isFrozen(t) ? 1.0 : C.coldBonus(coldStacks);
    const shiverBonus = cfg.arcShiver ? cfg.arcShiver.per * coldStacks : 0;
    const multShiver = cfg.arcShiver && cfg.arcShiver.mult ? shiverBonus : 0;
    let additive = 0;
    if (this.arcKill) additive += this.arcKill.n * cfg.arc.per;
    if (cfg.arcShiver && !cfg.arcShiver.mult) additive += shiverBonus;
    if (this.shared.flare) additive += this.shared.flare.n * cfg.arcFlare.per;
    if (this.plated.until > t + EPS && t >= this.plated.start - EPS) additive += this.plated.bonus;
    let ammoEff = d.ammoEffStatic;
    if (this.shared.crux && d.arcCrux) ammoEff += this.shared.crux.n * d.arcCrux.perAmmo;
    ammoEff = Math.min(0.75, Math.max(0, ammoEff));
    const reloadDenom = d.reloadDenomBase + (this.shared.voltage && d.arcVoltage ? this.shared.voltage.n * d.arcVoltage.perRl : 0);
    const reload = Math.max(0, d.reloadBase / Math.max(0.05, reloadDenom));
    return {
      P: Math.max(0, P), ccBody, ccWp, cm, coldBonus, coldStacks, frozen: this.isFrozen(t), shiverBonus, multShiver,
      additive, multShiverExpected: multShiver, sc, p: sc, gs, chip,
      ammoCost: (cfg.ammoBase || 1) * Math.max(0.25, 1 - ammoEff), reload,
    };
  }
  private multiplierDot(p: any) {
    const cfg = this.cfg;
    if (cfg.arcShiver && cfg.arcShiver.mult) return 1 + p.shiverBonus;
    if (p.additive > 0) return Math.max(0, 1 + cfg.dmgB + p.additive) / Math.max(1e-9, 1 + cfg.dmgB);
    return 1;
  }
  private targetState(t: number, p: any) {
    const cfg = this.cfg, A = this.enemy.armor || 0;
    const punc = this.active(this.status, 'Puncture', t);
    const viral = this.active(this.status, 'Viral', t);
    const mag = this.active(this.status, 'Magnetic', t);
    const corr = this.active(this.status, 'Corrosive', t);
    const armE = A > 0
      ? C.armorFactor(A * (1 - C.corrStrip(corr)) * this.heatArmorFactor(t))
      : 1;
    const U = this.uniqueStatusCount(t);
    const pMax = cfg.pMax || 5;
    const punCC = C.punctureCC(punc, pMax);
    const ccBodyRaw = p.ccBody + punCC;
    const ccWpRaw = p.ccWp + punCC;
    const cm = p.cm;
    const cold = p.coldBonus;
    // expected crit multiplier for direct hits and status snapshots (same helpers as analytic model)
    const arcCrit = cfg.arcCrit;
    const vig = cfg.vigP || 0;
    const critAt = (ccRaw: number) => {
      const eff = S.ccEff(cfg, ccRaw);
      const pc = S.hitCritProb(ccRaw, arcCrit);
      return { cc: ccRaw, eff, pc, mult: 1 + (eff + vig * pc) * (cm - 1 + cold) };
    };
    const cb = critAt(ccBodyRaw), cw = critAt(ccWpRaw);
    const wr = cfg.weakRate || 0;
    const critE = (1 - wr) * cb.mult + wr * cw.mult;
    const critDirect = (1 - wr) * cb.mult + wr * cfg.wpMult * cw.mult;
    return {
      punc, viral, mag, corr, armE, U, punCC, viralE: C.viralMult(viral), magE: C.viralMult(mag),
      ccBodyRaw, ccWpRaw, ccBodyEff: cb, ccWpEff: cw, cm, coldBonus: cold,
      critE, critDirect, uniqueStatuses: U,
    };
  }

  /* ---------- packet damage ---------- */
  private addRawTo(pkt: any, raw: number, type: string, tru: boolean, armor: boolean, st: any, _p: any, _t: number, outMult: number) {
    if (!(raw > 0)) return;
    const cfg = this.cfg;
    raw *= (cfg.arcSurgeMult || 1) * outMult;
    const m = tru ? 1 : mod(this.enemy, type);
    pkt.o += raw * st.magE * (cfg.arcFortifier ? cfg.arcFortifier.mult : 1);
    const h = raw * m * (armor ? st.armE : 1) * st.viralE;
    if (type === 'Toxin') pkt.hTox += h;
    else { pkt.s += raw * m * st.magE; pkt.hNon += h; }
  }
  private outputMult(_t: number, p: any, shotOut = 1) {
    return shotOut * (this.cfg.arcFrozenMult ? 1 + (this.cfg.arcFrozenMult - 1) * (p.frozen ? 1 : 0) : 1);
  }
  private directPacket(p: any, t: number, st: any, opts: { weight?: number; critMult?: number; isWp?: boolean; wp?: number; shotOut?: number; fixedCrit?: number }) {
    const cfg = this.cfg;
    const pkt = { o: 0, s: 0, hTox: 0, hNon: 0 };
    const outMult = this.outputMult(t, p, opts.shotOut || 1);
    const weight = opts.weight == null ? 1 : opts.weight;
    const f = cfg.sumA > 0
      ? ((cfg.sumA + cfg.B0 * (p.gs * st.U + p.additive)) / cfg.sumA) * (1 + p.multShiver)
      : 1;
    const crit = opts.fixedCrit != null ? opts.fixedCrit
      : (opts.critMult != null ? opts.critMult * (opts.isWp && opts.wp ? opts.wp : 1) : st.critDirect);
    for (const k of TYPES) {
      if (!(cfg.A[k] > 0)) continue;
      this.addRawTo(pkt, weight * cfg.A[k] * f * crit * cfg.fm, k, false, true, st, p, t, outMult);
    }
    return pkt;
  }
  /* apply packet at time t; returns true if target died. Handles Magnetic breaks (wiki Damage/Magnetic). */
  private recordDamage(t: number, source: string, dealt: number) {
    if (!(dealt > 0)) return;
    this.damageTotals[source] = (this.damageTotals[source] || 0) + dealt;
    if (this.trace) this.trace.damage(t, source, dealt);
  }
  private applyPacket(pkt: any, t: number, meta: { weak?: boolean; gateBypass?: number; gated?: boolean; layerBreak?: boolean; source?: string } = {}): boolean {
    this.advanceShield(t);
    const before = this.O + this.Sh + this.H;
    let carry = 1;
    const brokePools: number[] = [];
    if (this.O > 0 && pkt.o > 0) {
      const ro = pkt.o;
      if (ro <= this.O + EPS) { this.O = Math.max(0, this.O - ro); carry = 0; if (this.O <= EPS) { this.O = 0; if (this.maxO > 0) brokePools.push(this.maxO); } }
      else {
        if (this.O > EPS) brokePools.push(this.maxO);
        carry = (ro - this.O) / ro; this.O = 0; this.tO = t;
      }
    }
    if (carry > 0) {
      const byp = carry * pkt.hTox, nonTox = carry * pkt.hNon;
      const gated = !!meta.gated && this.shieldMech && this.maxSh > 0;
      const bypassFrac = meta.weak ? 1 : (meta.gateBypass != null ? meta.gateBypass : 0);
      const gateMult = shieldGateMultiplier(bypassFrac);
      let hd: number;
      if (this.Sh > 0 && pkt.s > 0) {
        const rs = carry * pkt.s;
        if (rs <= this.Sh + EPS) {
          this.Sh = Math.max(0, this.Sh - rs);
          this.shieldAccum = Math.min(2, this.shieldAccum + rs / this.maxSh);
          this.shieldLastHit = t; this.rechargeStart = null;
          hd = byp;
          if (this.Sh <= EPS) {
            this.Sh = 0; this.shieldAccum = Math.max(2, this.shieldAccum);
            if (this.maxSh > 0) {
              brokePools.push(this.maxSh);
              if (gated) this.gateUntil = Math.max(this.gateUntil ?? -Infinity, t + SHIELD_GATE_DURATION);
            }
          }
        } else {
          const absorbed = this.Sh, c2 = (rs - absorbed) / rs;
          if (absorbed > 0 && this.maxSh > 0) {
            this.shieldAccum = Math.min(2, this.shieldAccum + absorbed / this.maxSh);
            this.shieldLastHit = t; this.rechargeStart = null;
          }
          this.Sh = 0; this.tS = t; this.shieldAccum = Math.max(2, this.shieldAccum);
          if (this.maxSh > 0) brokePools.push(this.maxSh);
          let mult = 1;
          if (gated) { this.gateUntil = Math.max(this.gateUntil ?? -Infinity, t + SHIELD_GATE_DURATION); mult = gateMult; }
          hd = byp + nonTox * c2 * mult;
        }
      } else {
        // No shield absorption (shields already down, or pure bypass damage): gate direct hits while active.
        const mult = gated && this.shieldGateActive(t) ? gateMult : 1;
        hd = byp + nonTox * mult;
      }
      if (hd >= this.H - EPS) {
        this.H = 0;
        this.recordDamage(t, meta.source || 'direct', before - (this.O + this.Sh));
        this.onKill(t, !!meta.weak);
        return true;
      }
      this.H -= hd;
    }
    this.recordDamage(t, meta.source || 'direct', before - (this.O + this.Sh + this.H));
    if (brokePools.length && meta.layerBreak !== false) {
      // Magnetic forced Electricity proc for each broken Shield/Overguard layer.
      const magStacks = Math.min(10, this.active(this.status, 'Magnetic', t));
      if (magStacks > 0) for (const pool of brokePools) this.magneticBreak(pool, magStacks, t);
    }
    return false;
  }
  private magneticBreak(pool: number, stacks: number, t: number) {
    if (!(pool > 0) || !(stacks > 0)) return;
    const cfg = this.cfg;
    const sdmg = 1 + (cfg.sdmg || 0);
    const elec = 1 + ((cfg.rawElBonus && cfg.rawElBonus.Electricity) || 0);
    // total 3% of max shield/overguard per Magnetic stack over 6 s; status damage double-dips; no base damage mods; faction twice.
    const perTick = 0.005 * pool * stacks * elec * sdmg * sdmg * cfg.fm * cfg.fm;
    const N = ticksOf(cfg, 'Electricity');
    if (N <= 0) return;
    // Status entry for unique-status accounting (does not count as a weapon proc for Voltage/Flare)
    this.addStack(this.status, 'Electricity', 1, t, durOf(cfg, 'Electricity'));
    for (let i = 0; i < N; i++) {
      const ev: DotEv = { t: t + DOT.Electricity.delay + i, kind: 'dot', type: '__magElectric', raw: perTick, active: true, gen: this.gen };
      this.heap.push(ev);
    }
    if (this.trace) this.trace.procBin(t, '__magnetic', 0);
  }
  private onKill(t: number, weak: boolean) {
    this.events.kills.push({ t, weak, gen: this.gen, arcN: this.arcKill?.n || 0 });
    if (this.trace) this.trace.kill(t);
    // Kill-stack mods: Galvanized mods count kills from weapon (including status procs); weak-only crit chance stacks count weak-point kills.
    for (const key of ['galvMs', 'galvCd', 'galvSc', 'galvGs']) {
      const b = this.killBuffs[key];
      if (b) { b.n = Math.min(b.max, b.n + 1); b.exp = t + b.dur; }
    }
    if (weak && this.cfg.dyn && this.cfg.dyn.galvCc) {
      this.galvCcExps.push(t + this.cfg.dyn.galvCc.dur);
      if (this.galvCcExps.length > this.cfg.dyn.galvCc.max) this.galvCcExps.shift();
    }
    if (this.arcKill) {
      if (!this.cfg.arc.weakOnly || weak) {
        this.arcKill.n = Math.min(this.arcKill.max, this.arcKill.n + 1);
        this.arcKill.exp = t + this.arcKill.dur;
      }
    }
    if (this.respawn) this.spawnTarget(t);
    else { this.endedAt = t; this.capped = false; }
  }
  private spawnTarget(t: number) {
    this.gen++;
    this.O = this.maxO; this.Sh = this.maxSh; this.H = this.maxH; this.tO = null; this.tS = null;
    this.status = {}; this.mk = {};
    this.coldFreezeUntil = null; this.heat = null; this.heatExpiredAt = null;
    this.gasInstances = []; this.blasts = [];
    this.shieldAccum = 0; this.shieldLastHit = -Infinity; this.gateUntil = null; this.rechargeStart = null;
    this.shieldLastUpdate = t;
    this.microwave = false;
    this.beamRamp = this.beam ? this.beam.rampStart : 1;
    this.beamLastHit = null;
    // old dot events remain in heap but are ignored through gen
  }
  private layerSnapshot(t: number) {
    if (this.trace) this.trace.state(t, this.O, this.Sh, this.H, this);
  }

  /* ---------- statuses / procs ---------- */
  private addHeatProc(amt: number, t: number, critMult: number, p: any, procScale = 1) {
    if (!(amt > EPS)) return;
    const cfg = this.cfg;
    const rawSnap = DOT.Heat.k * cfg.modBase * procScale * (1 + ((cfg.procBonus && cfg.procBonus.Heat) || 0)) * critMult
      * cfg.fm * cfg.fm * (1 + (cfg.sdmg || 0)) * this.multiplierDot(p) * amt;
    const wasActive = this.heatActive(t);
    if (!wasActive) {
      this.heatExpiredAt = null;
      this.heat = { id: ++this.heatId, tickDmg: rawSnap, expiry: t + durOf(cfg, 'Heat'), nextTick: t + 1, rampStart: t, stacks: 0 };
      const ev: DotEv = { t: this.heat.nextTick, kind: 'heat', raw: 0, active: true, gen: this.gen };
      this.heap.push(ev);
    } else {
      this.heat!.tickDmg += rawSnap;
      this.heat!.expiry = Math.max(this.heat!.expiry, t + durOf(cfg, 'Heat'));
    }
    this.heat!.stacks += amt;
    this.addStack(this.status, 'Heat', amt, t, durOf(cfg, 'Heat')); // only for unique status reporting? heatActive used separately but harmless
  }
  private processHeatTick(ev: DotEv, t: number): boolean {
    const h = this.heat;
    if (!h || !ev.active || ev.gen !== this.gen) return false;
    if (Math.abs(h.nextTick - ev.t) > 1e-6) return false;
    if (t > h.expiry + EPS) return false;
    const p = this.playerStats(t), st = this.targetState(t, p);
    const pkt = { o: 0, s: 0, hTox: 0, hNon: 0 };
    this.addRawTo(pkt, h.tickDmg, 'Heat', false, true, st, p, t, this.outputMult(t, p));
    h.nextTick += 1;
    const killed = this.applyPacket(pkt, t, { weak: false, source: 'dot' });
    if (killed) return true;
    if (h.nextTick <= h.expiry + EPS) {
      // keep same event object in heap with new time (reinsert)
      this.heap.push({ t: h.nextTick, kind: 'heat', raw: 0, active: true, gen: this.gen });
    }
    return false;
  }
  private scheduleDotInstance(type: string, amt: number, t: number, critMult: number, p: any, procScale = 1) {
    if (!(amt > EPS)) return;
    const cfg = this.cfg;
    const d = DOT[type]; if (!d) return;
    const rawSnap = d.k * cfg.modBase * procScale * (1 + ((cfg.procBonus && cfg.procBonus[type]) || 0)) * critMult
      * cfg.fm * cfg.fm * (1 + (cfg.sdmg || 0)) * this.multiplierDot(p) * amt;
    const N = ticksOf(cfg, type);
    if (type === 'Gas') {
      // Up to 10 instances; new instances replace the oldest (wiki Damage/Gas).
      const g: GasInst = { active: true, exp: t + durOf(cfg, 'Gas') };
      this.gasInstances = this.gasInstances.filter((x) => x.active && x.exp > t + EPS);
      while (this.gasInstances.length >= 10) {
        const old = this.gasInstances.shift()!; old.active = false;
      }
      this.gasInstances.push(g);
      for (let i = 0; i < N; i++) {
        const ev: DotEv = { t: t + d.delay + i, kind: 'dot', type, raw: rawSnap, active: true, gen: this.gen, gas: g };
        this.heap.push(ev);
      }
      return;
    }
    for (let i = 0; i < N; i++) {
      const ev: DotEv = { t: t + d.delay + i, kind: 'dot', type, raw: rawSnap, active: true, gen: this.gen };
      this.heap.push(ev);
    }
  }
  private addBlastProc(amt: number, t: number, critMult: number, p: any, procScale = 1) {
    if (!(amt > EPS)) return;
    const cfg = this.cfg;
    const raw = BLAST_K * cfg.modBase * procScale * (1 + ((cfg.procBonus && cfg.procBonus.Blast) || 0)) * critMult
      * cfg.fm * cfg.fm * (1 + (cfg.sdmg || 0)) * this.multiplierDot(p) * amt;
    const pending = this.blasts.filter((b) => b.ev.active);
    const pendingAmt = pending.reduce((s, b) => s + b.amt, 0);
    if (pendingAmt + amt >= 10 - 1e-9) {
      // 10 stacks: all pending stacks and the new proc detonate now (single-target damage; AoE ignored).
      const allRaw = pending.reduce((s, b) => s + b.raw, 0) + raw;
      for (const b of pending) b.ev.active = false;
      this.blasts = [];
      this.status.Blast = [];
      const p2 = this.playerStats(t), st2 = this.targetState(t, p2);
      const pkt = { o: 0, s: 0, hTox: 0, hNon: 0 };
      this.addRawTo(pkt, allRaw, 'Blast', false, true, st2, p2, t, this.outputMult(t, p2));
      this.applyPacket(pkt, t, { weak: false, source: 'blast' });
      return;
    }
    const ev: DotEv = { t: t + durOf(cfg, 'Blast'), kind: 'blast', raw, active: true, gen: this.gen };
    this.blasts.push({ raw, amt, ev });
    this.addStack(this.status, 'Blast', amt, t, durOf(cfg, 'Blast'), 10);
    this.heap.push(ev);
  }
  private addColdStacks(amt: number, t: number) {
    if (!(amt > EPS)) return;
    if (this.isFrozen(t)) return; // Frozen enemies cannot receive additional Cold stacks
    const cap = this.coldCap();
    this.addStack(this.status, 'Cold', amt, t, durOf(this.cfg, 'Cold'), cap);
    if (cap >= 10 && !this.isFrozen(t) && this.active(this.status, 'Cold', t) >= 10 - EPS) {
      // 10th stack: Frozen for 3 s (scaled by status duration); stacks stay at 10 until thaw.
      this.status.Cold = [];
      this.coldFreezeUntil = t + 3 * (this.cfg.durMult || 1);
    }
  }
  private applyStatus(type: string, amt: number, t: number, critMult: number, p: any, meta: { critTier?: number; noArcane?: boolean; gasFrom?: boolean; procScale?: number } = {}): boolean {
    if (!(amt > EPS)) return false;
    this.advanceShield(t);
    const cfg = this.cfg;
    const procScale = meta.procScale == null ? 1 : meta.procScale;
    if (type === 'Cold') {
      if (this.isFrozen(t)) return false;
      this.addColdStacks(amt, t);
    } else if (type === 'Heat') {
      this.addHeatProc(amt, t, critMult, p, procScale);
    } else if (type === 'Blast') {
      this.addBlastProc(amt, t, critMult, p, procScale);
    } else if (DOT[type]) {
      this.addStack(this.status, type, amt, t, durOf(cfg, type), TYPES_CAP[type] || Infinity);
      this.scheduleDotInstance(type, amt, t, critMult, p, procScale);
      if (type === 'Toxin') {
        // Toxin status has no extra non-dot stack; handled as dot instance
      }
    } else {
      const cap = type === 'Puncture' ? (cfg.pMax || 5) : (TYPES_CAP[type] || Infinity);
      this.addStack(this.status, type, amt, t, durOf(cfg, type), cap);
    }
    // Shared-timer weapon arcane stacks (exact per proc; expected mode uses fractional expectations).
    if (!meta.noArcane) {
      if (cfg.arcProcSet && type === cfg.arcProcSet.trigger) this.addShared('procSet', amt, t);
      if (cfg.arcVoltage && type === 'Electricity') this.addShared('voltage', amt, t);
      if (cfg.arcFlare && type === 'Heat' && !this.flareThisShot) {
        const add = this.expected ? this.flareShotChance : 1;
        if (add > 0) { this.addShared('flare', add, t); this.flareThisShot = true; }
      }
    }
    // Secondary Cryogenic: each Puncture status applies 3 Cold stacks (not a Cold proc).
    if (cfg.arcCryo && type === 'Puncture') this.addColdStacks(cfg.arcCryo.stacks * amt, t);
    // Cascadia Empowered: flat hit on every status proc, matching proc type (no mods/crit; faction once).
    if (cfg.arcFlat > 0 && amt > EPS && !meta.noArcane) {
      const p2 = this.playerStats(t), st2 = this.targetState(t, p2);
      const pkt = { o: 0, s: 0, hTox: 0, hNon: 0 };
      const outMult = this.outputMult(t, p2);
      const raw = cfg.arcFlat * cfg.fm * amt;
      this.addRawTo(pkt, raw, type, false, true, st2, p2, t, outMult);
      if (this.applyPacket(pkt, t, { weak: false, source: 'arcane' })) return true;
    }
    this.statusApplied[type] = (this.statusApplied[type] || 0) + amt;
    return false;
  }
  private addShared(key: string, amt: number, t: number) {
    const b = this.shared[key]; if (!b) return;
    if (b.n > 0 && t >= b.exp - EPS) { b.n = 0; }
    b.n = Math.min(b.max, b.n + amt);
    b.exp = t + b.dur;
  }
  statusSnapshot(t: number) {
    const out: Record<string, number> = {};
    if (this.microwave) out.Microwave = 1;
    for (const k of TYPES) {
      let v = 0;
      if (k === 'Heat') v = this.heatActive(t) ? Math.max(1, this.heat!.stacks) : 0;
      else if (k === 'Cold') v = this.isFrozen(t) ? 10 : this.active(this.status, 'Cold', t);
      else if (k === 'Blast') v = this.blasts.filter((b) => b.ev.active).length;
      else v = this.active(this.status, k, t);
      if (v > 1e-9) out[k] = v;
    }
    return out;
  }
  private observeBuffStats(t: number) {
    if (!this.trackStats) return;
    const b: Record<string, number> = this.buffSnapshot(t);
    for (const k of Object.keys(b)) {
      const v = b[k];
      const e = this.buffExt[k];
      if (!e) this.buffExt[k] = { min: v, max: v };
      else { if (v < e.min) e.min = v; if (v > e.max) e.max = v; }
    }
  }
  buffSnapshot(t: number) {
    return {
      enS: this.enervate.n,
      gsN: this.killBuffs.galvGs?.n || 0,
      gcN: this.galvCcExps.length,
      gdN: this.killBuffs.galvMs?.n || 0,
      gsDurN: this.killBuffs.galvSc?.n || 0,
      galvCdN: this.killBuffs.galvCd?.n || 0,
      arcN: this.arcKill?.n || 0,
      flareStacks: this.shared.flare && (this.shared.flare.n <= 0 || t < this.shared.flare.exp) ? this.shared.flare.n : 0,
      frostSet: this.shared.procSet && (this.shared.procSet.n <= 0 || t < this.shared.procSet.exp) ? this.shared.procSet.n : 0,
      voltage: this.shared.voltage && (this.shared.voltage.n <= 0 || t < this.shared.voltage.exp) ? this.shared.voltage.n : 0,
      crux: this.shared.crux && (this.shared.crux.n <= 0 || t < this.shared.crux.exp) ? this.shared.crux.n : 0,
      plated: t >= this.plated.start - EPS && t < this.plated.until - EPS ? this.plated.bonus : 0,
      chipHeads: this.chipHeadsUntil > t + EPS ? 1 : 0,
      chipTails: this.chipTailsUntil > t + EPS ? 1 : 0,
    };
  }
  flareThisShot = false; flareShotChance = 0;
  // trigger proc may add Flare etc.
  private applyProc(type: string, amt: number, t: number, critMult: number, p: any, meta: any = {}): boolean {
    this.procTotals[type] = (this.procTotals[type] || 0) + amt;
    if (this.trace) this.trace.procBin(t, type, amt);
    return this.applyStatus(type, amt, t, critMult, p, meta);
  }

  /* ---------- damage event processing ---------- */
  private processDotEvent(ev: DotEv, t: number): boolean {
    if (!ev.active || ev.gen !== this.gen) return false;
    if (ev.kind === 'heat') return this.processHeatTick(ev, t);
    if (ev.kind === 'blast') {
      ev.active = false;
      const idx = this.blasts.findIndex((b) => b.ev === ev);
      if (idx >= 0) this.blasts.splice(idx, 1);
      const p = this.playerStats(t), st = this.targetState(t, p);
      const pkt = { o: 0, s: 0, hTox: 0, hNon: 0 };
      const raw = ev.raw;
      this.addRawTo(pkt, raw, 'Blast', false, true, st, p, t, this.outputMult(t, p));
      return this.applyPacket(pkt, t, { weak: false, source: 'blast' });
    }
    const type = ev.type!;
    if (ev.gas && !ev.gas.active) return false;
    const p = this.playerStats(t), st = this.targetState(t, p);
    let ty = type;
    if (ty === '__magElectric') ty = 'Electricity';
    const pkt = { o: 0, s: 0, hTox: 0, hNon: 0 };
    const d = DOT[ty] || DOT.Electricity;
    const raw = ev.raw;
    this.addRawTo(pkt, raw, ty, type === 'Slash', d.armor, st, p, t, this.outputMult(t, p));
    ev.active = false;
    const killed = this.applyPacket(pkt, t, { weak: false, source: type === '__magElectric' ? 'magnetic' : 'dot' });
    if (type === 'Gas' && ev.gas) {
      // if this was gas fifth tick etc; remaining events check active
    }
    return killed;
  }

  /* ---------- shots ---------- */
  private scheduleNextShot(t: number) {
    const d = this.cfg.dyn;
    const periodic = this.cfg.mag != null && this.cfg.mag > 0 && this.cfg.reload != null;
    const p = this.playerStats(t);
    if (!periodic) { this.nextShot = t + 1 / this.cfg.rate; return; }
    const magEmpty = !(this.ammoLeft >= p.ammoCost - EPS);
    if (magEmpty) {
      this.reloadStart = t + 1 / this.cfg.rate;
      this.reloadEnd = this.reloadStart + p.reload;
      this.reloading = true;
      this.nextShot = this.reloadEnd;
      if (this.events.reloads.length < 5000) this.events.reloads.push({ start: this.reloadStart, end: this.reloadEnd });
      if (this.trace) this.trace.reload(t, this.reloadStart, this.reloadEnd);
      // Plated Round activates when the magazine refills (at reload end).
      if (this.cfg.arcPlated && d.arcPlated) {
        this.plated = { start: this.reloadEnd, until: this.reloadEnd + d.arcPlated.dur, bonus: d.arcPlated.full };
      }
      this.ammoLeft = d.magCapacity != null ? d.magCapacity : 0;
    } else {
      this.reloading = false;
      this.nextShot = t + 1 / this.cfg.rate;
    }
  }
  private consumeAmmo(t: number) {
    const periodic = this.cfg.mag != null && this.cfg.mag > 0 && this.cfg.reload != null;
    if (!periodic) return;
    const p = this.playerStats(t);
    this.ammoLeft = Math.max(0, this.ammoLeft - p.ammoCost);
  }
  private beforeShot(t: number) {
    this.flareThisShot = false;
    const cfg = this.cfg;
    if (cfg.arcFlare) {
      // Expected value of "at least one Heat proc in this shot/tick" from base status procs.
      const p = this.playerStats(t);
      const wHeat = cfg.w || {};
      const pEff = cfg.tauActive ? p.p * (1 + 0.1 * Math.min(10, this.active(this.status, 'Tau', t))) : p.p;
      const P = p.P;
      let noShot: number;
      if (cfg.beam) {
        const w = wHeat.Heat || 0;
        const noForK = (K: number) => { const q = K * pEff, nf = Math.floor(q + EPS), fr = q - nf; return Math.pow(1 - w, nf) * (1 - fr * w); };
        const nB = Math.floor(P + EPS), nF = P - nB;
        noShot = (1 - nF) * noForK(nB) + nF * noForK(nB + 1);
      } else {
        const pPellet = 1 - (() => {
          const w = wHeat.Heat || 0; const nf = Math.floor(pEff + EPS), fr = pEff - nf;
          return Math.pow(1 - w, nf) * (1 - fr * w);
        })();
        const nB = Math.floor(P + EPS), nF = P - nB;
        noShot = Math.pow(1 - pPellet, nB) * (1 - nF * pPellet);
      }
      this.flareShotChance = this.expected ? 1 - noShot : 0;
    }
  }
  private processShot(t: number) {
    const cfg = this.cfg;
    if (cfg.beam) return this.processBeamShot(t);
    const p = this.playerStats(t);
    // Number/weights of pellets for this shot (multishot sampled at fire time)
    const weights: number[] = [];
    let pellets = 0;
    if (cfg.melee) { weights.push(1); pellets = 1; }
    else if (this.expected) {
      const full = Math.floor(p.P + EPS), frac = Math.max(0, p.P - full);
      for (let i = 0; i < full; i++) weights.push(1);
      if (frac > EPS) weights.push(frac);
      pellets = weights.length;
    } else {
      const full = Math.floor(p.P + EPS), frac = p.P - full;
      pellets = full + (this.rand() < frac ? 1 : 0);
      for (let i = 0; i < pellets; i++) weights.push(1);
    }
    const wr = cfg.weakRate || 0;
    let shotCritFirst = 1;
    let shotOut = 1;
    if (cfg.arcNextShot) {
      if (this.expected) shotOut = 1 + cfg.arcNextShot.bonus * this.prevWeakProb;
      else shotOut = 1 + cfg.arcNextShot.bonus * (this.prevWeak ? 1 : 0);
    }
    let encShotProcs = 0;
    let anyWeakThisShot = false;
    let shotEnBig = false, shotEnHit = false;
    let chipHeadsHits = 0, chipTailsHits = 0;
    for (let wi = 0; wi < weights.length; wi++) {
      const weight = weights[wi];
      // Weak point roll
      let isWp = false;
      if (this.expected) isWp = false; // averaged below
      else isWp = wr > 0 && this.rand() < wr;
      if (isWp) anyWeakThisShot = true;
      // Direct hit
      const p0 = this.playerStats(t);
      const st0 = this.targetState(t, p0);
      let targetDied = false;
      if (this.expected) {
        // expected direct (includes weak-point share), plus fractional duplicate if Melee Duplicate
        const weakShare = wr > 0 && st0.critDirect > EPS ? (wr * (cfg.wpMult || 1) * st0.ccWpEff.mult) / st0.critDirect : 0;
        const pkt = this.directPacket(p0, t, st0, { weight, critMult: st0.critDirect, shotOut });
        this.recordDirectDamage(t, pkt, weight, p0, st0);
        targetDied = this.applyPacket(pkt, t, { weak: false, gated: true, gateBypass: weakShare, source: 'direct' });
        if (targetDied) {
          if (!this.respawn) return this.finishShot(t, true);
          // Killing pellet: its procs/duplicate are skipped; surviving stacks persist to the next enemy.
          if (cfg.arcCrux && wr > 0) this.addShared('crux', weight * wr, t);
          continue;
        }
        // Melee Duplicate: probability a variant tier1 crit; extra independent hit (rerolled crit/status)
        if (cfg.arcDuplicateChance) {
          const effCc = (1 - wr) * st0.ccBodyEff.eff + wr * st0.ccWpEff.eff;
          const pTier1 = (c: number) => c <= 0 ? 0 : c <= 1 ? c : c < 2 ? 2 - c : 0;
          const dupP = clamp(cfg.arcDuplicateChance * pTier1(effCc), 0, 1) * weight;
          if (dupP > EPS) {
            // deterministic extra fraction of a pellet with independent crit distribution
            const p1 = this.playerStats(t), s1 = this.targetState(t, p1);
            const pkt2 = this.directPacket(p1, t, s1, { weight: dupP, critMult: s1.critDirect, shotOut });
            this.recordDirectDamage(t, pkt2, dupP, p1, s1);
            if (this.applyPacket(pkt2, t, { weak: false, gated: true, gateBypass: weakShare, source: 'direct' })) {
              if (!this.respawn) return this.finishShot(t, true);
              if (cfg.arcCrux && wr > 0) this.addShared('crux', weight * wr, t);
              continue;
            }
          }
        }
        // Crux stack from expected weak point hit weight*wr (after direct; not for DoT/procs)
        if (cfg.arcCrux && wr > 0) this.addShared('crux', weight * wr, t);
        // Procs expectation for this pellet. Each piece carries its effective critical multiplier:
        // regular/random/conversion-only procs use the unconditional average; forced-on-crit procs use
        // the critical multiplier conditional on the hit being critical, and overlap between forced-on-crit
        // and conversion of the same type counts as a single proc.
        const pEff = cfg.tauActive ? p0.p * (1 + 0.1 * Math.min(10, this.active(this.status, 'Tau', t))) : p0.p;
        const tauEff = pEff;
        const procs: Record<string, number> = {};
        const procCritSum: Record<string, number> = {};
        const addP = (k: string, v: number, critMult: number) => {
          if (!(v > EPS)) return;
          procs[k] = (procs[k] || 0) + v;
          procCritSum[k] = (procCritSum[k] || 0) + v * critMult;
        };
        for (const k of TYPES) addP(k, weight * tauEff * (cfg.w[k] || 0), st0.critE);
        // duplicate independent status chance for fractional duplicate weight
        if (cfg.arcDuplicateChance) {
          const effCc = (1 - wr) * st0.ccBodyEff.eff + wr * st0.ccWpEff.eff;
          const pTier1 = (c: number) => c <= 0 ? 0 : c <= 1 ? c : c < 2 ? 2 - c : 0;
          const dupP = clamp(cfg.arcDuplicateChance * pTier1(effCc), 0, 1) * weight;
          if (dupP > EPS) for (const k of TYPES) addP(k, dupP * tauEff * (cfg.w[k] || 0), st0.critE);
        }
        // forced-on-crit + conversion procs, deduplicated by type and weighted by conditional crit multiplier
        const pCrit = (1 - wr) * S.hitCritProb(st0.ccBodyRaw, cfg.arcCrit) + wr * S.hitCritProb(st0.ccWpRaw, cfg.arcCrit);
        const critE = st0.critE;
        const mCond = pCrit > EPS ? 1 + (critE - 1) / pCrit : 1;
        const fcTypes = new Set<string>();
        for (const fp of (cfg.forced || [])) if (fp.on === 'crit') fcTypes.add(fp.type);
        let convTo: string | null = null, convB = 0;
        if (cfg.conv && cfg.conv.from && cfg.conv.to && cfg.conv.chance > 0) {
          const mu = tauEff * (cfg.w[cfg.conv.from] || 0);
          if (mu > 0) {
            const nf = Math.floor(mu), fr = mu - nf;
            const pConv = 1 - Math.pow(1 - cfg.conv.chance, nf) * (1 - fr * cfg.conv.chance);
            const convType: string = cfg.conv.to;
            if (pConv > EPS) { convTo = convType; convB = pConv; fcTypes.add(convType); }
          }
        }
        for (const k of fcTypes) {
          let keep = 1;
          for (const fp of (cfg.forced || [])) {
            if (fp.on === 'crit' && fp.type === k) keep *= 1 - clamp(pCrit * fp.chance, 0, 1);
          }
          const a = 1 - keep;                     // forced-on-crit event probability on any hit
          const b = convTo === k ? convB : 0;     // conversion event probability on any hit
          const total = a + b - a * b;
          if (!(total > EPS)) continue;
          const partCrit = a + pCrit * b - a * b; // event includes a critical hit
          const partNon = (1 - pCrit) * b;        // conversion-only on a non-critical hit
          const avgCrit = (partCrit * mCond + partNon) / total;
          addP(k, weight * total, avgCrit);
        }
        if (cfg.arcRandom && cfg.arcRandom.chance > 0) {
          const each = weight * cfg.arcRandom.chance * cfg.arcRandom.statuses / S.RANDOM_STATUS.length;
          for (const k of S.RANDOM_STATUS) addP(k, each, critE);
        }
        // encumber procs added after pellets
        // apply expected procs in deterministic order
        for (const k of TYPES) {
          const amt = procs[k]; if (!(amt > EPS)) continue;
          const critUse = (procCritSum[k] || 0) / amt;
          const px = this.playerStats(t);
          if (this.applyProc(k, amt, t, critUse, px)) {
            if (!this.respawn) return this.finishShot(t, true);
            break; // killed by a proc: remaining expected procs of this pellet are skipped
          }
        }
        // First pellet crit for encumber expectation; approximate with expected critE
        if (wi === 0) shotCritFirst = st0.critE;
        encShotProcs += Object.keys(procs).reduce((s, k) => s + (procs[k] || 0), 0);
      } else {
        // ---- stochastic pellet ----
        shotEnHit = true;
        const pr = p0;
        const st = this.targetState(t, pr);
        // Enervate stacks affect crit chance only in stochastic mode; targetState uses ccRaw already including enervate for cm? crit helpers use S.ccEff which for arcCrit uses cycle avg! Need stochastic raw crit roll.
        const cBody = st.ccBodyRaw, cWp = st.ccWpRaw;
        const ccRaw = isWp ? cWp : cBody;
        const tier = this.rollCritTier(ccRaw, t);
        let cmEff = st.cm - 1 + st.coldBonus;
        let critMultActual = 1 + tier * cmEff;
        // Vigilante set upgrade handled inside rollCritTier
        const critForDot = critMultActual;
        if (wi === 0) shotCritFirst = critForDot;
        if (tier >= 1) this.critHits += 1;
        this.hitCount += 1;
        if (tier >= 2) shotEnBig = true;
        // Direct damage packet: actual crit, weak multiplier separate
        const pkt = this.directPacket(pr, t, st, { critMult: critMultActual, isWp, wp: cfg.wpMult, shotOut });
        this.recordDirectDamage(t, pkt, 1, pr, st);
        targetDied = this.applyPacket(pkt, t, { weak: isWp, gated: true, source: 'direct' });
        if (targetDied) {
          if (!this.respawn || this.expected) return this.finishShot(t, true);
          if (cfg.arcCrux && isWp) this.addShared('crux', 1, t);
          if (isWp) chipHeadsHits++; else chipTailsHits++;
          continue; // target respawned; the killing hit's procs do not hit the new target
        }
        // Crux: weak point hit adds stack (after direct, before proc roll? applies to later pellets)
        if (cfg.arcCrux && isWp) this.addShared('crux', 1, t);
        // Melee Duplicate: base tier1 hit may create a second independent hit (rerolls crit and status)
        if (cfg.arcDuplicateChance && tier === 1 && !targetDied) {
          if (this.rand() < cfg.arcDuplicateChance) {
            const pr2 = this.playerStats(t), st2 = this.targetState(t, pr2);
            const cc2 = isWp ? st2.ccWpRaw : st2.ccBodyRaw;
            const tier2 = this.rollCritTier(cc2, t);
            const crit2 = 1 + tier2 * (st2.cm - 1 + st2.coldBonus);
            if (tier2 >= 1) this.critHits += 1;
            this.hitCount += 1;
            if (tier2 >= 2) shotEnBig = true;
            const pkt2 = this.directPacket(pr2, t, st2, { critMult: crit2, isWp, wp: cfg.wpMult, shotOut });
            this.recordDirectDamage(t, pkt2, 1, pr2, st2);
            if (this.applyPacket(pkt2, t, { weak: isWp, gated: true, source: 'direct' })) {
              if (!this.respawn || this.expected) return this.finishShot(t, true);
            } else {
              // duplicate hit rerolls crit tier and status chance (forced procs included)
              const dupEnc = this.resolveStochasticProcs(t, pr2, tier2, crit2, shotOut);
              encShotProcs += dupEnc;
              if (tier2 >= 1) { /* critHits already counted */ }
            }
          }
        }
        // Regular + forced + conversion + random procs
        const pEff = cfg.tauActive ? pr.p * (1 + 0.1 * Math.min(10, this.active(this.status, 'Tau', t))) : pr.p;
        let nProc = 0;
        const nf = Math.floor(pEff + EPS), fr = pEff - nf;
        nProc = nf + (this.rand() < fr ? 1 : 0);
        const types = cfg._types || (cfg._types = TYPES.filter((k: string) => (cfg.w[k] || 0) > 0));
        const cum: number[] = []; let acc = 0;
        for (const k of types) { acc += cfg.w[k]; cum.push(acc); }
        const forcedTypes: Record<string, boolean> = {};
        let procDead = false;
        for (let pi = 0; pi < nProc && types.length && !procDead; pi++) {
          const u = this.rand(); let k2 = 0; while (k2 < cum.length - 1 && u > cum[k2]) k2++;
          const ty = types[k2];
          encShotProcs++;
          if (this.applyProc(ty, 1, t, critForDot, pr)) procDead = true;
          if (cfg.conv && ty === cfg.conv.from && this.rand() < cfg.conv.chance) forcedTypes[cfg.conv.to] = true;
        }
        if (!procDead) {
          if (cfg.forced) for (const fp of cfg.forced) {
            if (fp.on === 'crit' && tier >= 1 && this.rand() < fp.chance) forcedTypes[fp.type] = true;
          }
          for (const ft of Object.keys(forcedTypes)) {
            encShotProcs++;
            if (this.applyProc(ft, 1, t, critForDot, pr)) { procDead = true; break; }
          }
        }
        if (!procDead && cfg.arcRandom && cfg.arcRandom.chance > 0) {
          if (this.rand() < cfg.arcRandom.chance) {
            for (let ri = 0; ri < cfg.arcRandom.statuses; ri++) {
              const rty = S.RANDOM_STATUS[Math.floor(this.rand() * S.RANDOM_STATUS.length)];
              encShotProcs++;
              if (this.applyProc(rty, 1, t, critForDot, pr)) break;
            }
          }
        }
        if (procDead) {
          if (!this.respawn || this.expected) return this.finishShot(t, true);
        }
        shotEnHit = true;
        // Chipflip counts pellets by actual weak/non-weak hits
        if (isWp) chipHeadsHits++; else chipTailsHits++;
        // Encumber count already includes all procs in this pellet (regular/forced/random)
        // For arcRandom status procs, our loop currently increments encShotProcs each.
      }
    }
    // After all pellets: Chipflip buffs (activate after shot; timers 5s)
    if (cfg.arcChip) {
      if (!this.expected) {
        if (chipHeadsHits >= cfg.arcChip.pellets) this.chipHeadsUntil = t + cfg.arcChip.dur;
        if (chipTailsHits >= cfg.arcChip.pellets) this.chipTailsUntil = t + cfg.arcChip.dur;
      } else {
        const pShot = this.playerStats(t);
        const nBase = Math.floor(pShot.P + EPS), nFrac = pShot.P - nBase;
        const binom = (n: number, k: number) => { let v = 1; for (let i = 1; i <= k; i++) v = v * (n - k + i) / i; return v; };
        const ge3 = (n: number, p0: number) => { let s = 0; for (let x = 3; x <= n; x++) s += binom(n, x) * Math.pow(p0, x) * Math.pow(1 - p0, n - x); return s; };
        const trig = (p0: number) => (1 - nFrac) * ge3(nBase, p0) + nFrac * ge3(nBase + 1, p0);
        const pH = trig(wr), pT = trig(1 - wr);
        this.chipHistory.push({ t, pH, pT });
        if (this.chipHistory.length > 64) this.chipHistory.shift();
      }
    }
    // Secondary Encumber: exact once-per-shot trigger, random status
    if (cfg.arcEncumber && cfg.arcEncumber.chance > 0) {
      if (this.expected) {
        const pShot0 = this.playerStats(t);
        const pEff0 = cfg.tauActive ? pShot0.p * (1 + 0.1 * Math.min(10, this.active(this.status, 'Tau', t))) : pShot0.p;
        const chance = S.encumberPerShot(pEff0, pShot0.P, cfg.arcEncumber.chance);
        if (chance > 0) {
          const each = chance / S.RANDOM_STATUS.length;
          for (const k of S.RANDOM_STATUS) {
            if (this.applyProc(k, each, t, shotCritFirst, this.playerStats(t), { noArcane: false })) {
              if (!this.respawn) return this.finishShot(t, true);
              break;
            }
          }
        }
      } else if (encShotProcs > 0) {
        const chance = 1 - Math.pow(1 - cfg.arcEncumber.chance, encShotProcs);
        if (this.rand() < chance) {
          const rty = S.RANDOM_STATUS[Math.floor(this.rand() * S.RANDOM_STATUS.length)];
          if (this.applyProc(rty, 1, t, shotCritFirst, this.playerStats(t))) {
            if (!this.respawn) return this.finishShot(t, true);
          }
        }
      }
    }
    // Charcrit arcane secondary Enervate: one activation per shot (hitscan pellets group), 30/s cap.
    if (cfg.arcCrit && !this.expected) {
      if (shotEnHit && t - this.enervate.lastInc >= 1 / 30 - EPS) {
        this.enervate.lastInc = t;
        this.enervate.n++;
        if (shotEnBig) {
          this.enervate.big++;
          if (this.enervate.big >= cfg.arcCrit.reset) { this.enervate.n = 0; this.enervate.big = 0; }
        }
      }
    }
    // Update Longbow Sharpshot previous-shot weak flag/probability
    if (cfg.arcNextShot) {
      const anyW = this.expected
        ? (wr > 0 ? 1 - Math.pow(1 - wr, p.P) : 0)
        : (anyWeakThisShot ? 1 : 0);
      this.prevWeakProb = anyW; this.prevWeak = !!anyWeakThisShot;
    }
    // Track trace/state
    this.shotsFired++;
    if (this.trace) this.trace.shot(t, pktSafe(this.lastPacket));
    return false;
  }
  /* Continuous / beam weapon tick (wiki Continuous Weapon + Multishot#Continuous Weapons).
   * One damage tick every 1/rate: multishot beams hitting this target merge into one tick
   * (damage and status chance summed, critical chance stays single-beam), damage follows the
   * per-target ramp, regular damaging status procs use the merged tick damage (double multishot),
   * and forced procs happen at most once per tick. */
  private processBeamShot(t: number): boolean {
    const cfg = this.cfg;
    const wr = cfg.weakRate || 0;
    const p0 = this.playerStats(t), st0 = this.targetState(t, p0);
    if (!(p0.P > 0)) return false;
    const ramp = this.takeBeamRamp(t);
    const P = p0.P;
    let shotOut = 1;
    if (cfg.arcNextShot) shotOut = this.expected
      ? 1 + cfg.arcNextShot.bonus * this.prevWeakProb
      : 1 + cfg.arcNextShot.bonus * (this.prevWeak ? 1 : 0);
    let directDead = false, procDead = false;
    let chipHeadsHits = 0, chipTailsHits = 0;
    let shotEnHit = false, shotEnBig = false;
    let anyWeakThisShot = false, encShotProcs = 0;
    const pEffAt = (pr: any) => cfg.tauActive ? pr.p * (1 + 0.1 * Math.min(10, this.active(this.status, 'Tau', t))) : pr.p;
    if (this.expected) {
      const critDirect = st0.critDirect;
      const weakShare = wr > 0 && critDirect > EPS ? (wr * (cfg.wpMult || 1) * st0.ccWpEff.mult) / critDirect : 0;
      const pkt = this.directPacket(p0, t, st0, { weight: P * ramp, critMult: critDirect, shotOut });
      this.recordDirectDamage(t, pkt, P * ramp, p0, st0);
      directDead = this.applyPacket(pkt, t, { weak: false, gated: true, gateBypass: weakShare, source: 'direct' });
      if (directDead && !this.respawn) return this.finishShot(t, true);
      if (!directDead && cfg.microwave) this.microwave = true;
      if (!directDead) {
        const procScale = P * ramp;
        const pEff = pEffAt(p0);
        // Regular status procs: merged status chance = P * per-beam status chance; proc amount is the
        // expected number of procs and procScale makes their damaging ticks use the merged damage.
        for (const k of TYPES) {
          const amt = P * pEff * (cfg.w[k] || 0);
          if (!(amt > EPS)) continue;
          const px = this.playerStats(t), stx = this.targetState(t, px);
          if (this.applyProc(k, amt, t, stx.critE, px, { procScale })) {
            if (!this.respawn) return this.finishShot(t, true);
            procDead = true; break;
          }
        }
        if (!procDead) {
          // Forced-on-crit + conversion procs (Hunter Munitions etc.): single merged crit roll per tick,
          // deduplicated per type and weighted by the critical multiplier conditional on a critical hit.
          const pCrit = (1 - wr) * S.hitCritProb(st0.ccBodyRaw, cfg.arcCrit) + wr * S.hitCritProb(st0.ccWpRaw, cfg.arcCrit);
          const critE = st0.critE;
          const mCond = pCrit > EPS ? 1 + (critE - 1) / pCrit : 1;
          const fcTypes = new Set<string>();
          for (const fp of (cfg.forced || [])) if (fp.on === 'crit') fcTypes.add(fp.type);
          let convTo: string | null = null, convB = 0;
          if (cfg.conv && cfg.conv.from && cfg.conv.to && cfg.conv.chance > 0) {
            const muConv = P * pEff * (cfg.w[cfg.conv.from] || 0);
            if (muConv > 0) {
              const nf = Math.floor(muConv), fr = muConv - nf;
              const pConv = 1 - Math.pow(1 - cfg.conv.chance, nf) * (1 - fr * cfg.conv.chance);
              const convType: string = cfg.conv.to;
              if (pConv > EPS) { convTo = convType; convB = pConv; fcTypes.add(convType); }
            }
          }
          for (const k of fcTypes) {
            let keep = 1;
            for (const fp of (cfg.forced || [])) {
              if (fp.on === 'crit' && fp.type === k) keep *= 1 - clamp(pCrit * fp.chance, 0, 1);
            }
            const a = 1 - keep;
            const b = convTo === k ? convB : 0;
            const total = a + b - a * b;
            if (!(total > EPS)) continue;
            const partCrit = a + pCrit * b - a * b;
            const partNon = (1 - pCrit) * b;
            const avgCrit = (partCrit * mCond + partNon) / total;
            if (this.applyProc(k, total, t, avgCrit, this.playerStats(t), { procScale })) {
              if (!this.respawn) return this.finishShot(t, true);
              procDead = true; break;
            }
          }
        }
        if (!procDead && cfg.arcCrux && wr > 0) this.addShared('crux', wr, t);
        if (!procDead && cfg.arcEncumber && cfg.arcEncumber.chance > 0) {
          const chance = S.encumberPerShot(P * pEff, 1, cfg.arcEncumber.chance);
          if (chance > 0) {
            const each = chance / S.RANDOM_STATUS.length;
            for (const k of S.RANDOM_STATUS) {
              if (this.applyProc(k, each, t, st0.critE, this.playerStats(t), { procScale })) {
                if (!this.respawn) return this.finishShot(t, true);
                break;
              }
            }
          }
        }
      }
    } else {
      const K = Math.floor(P + EPS) + (this.rand() < P - Math.floor(P + EPS) ? 1 : 0);
      const isWp = wr > 0 && this.rand() < wr;
      if (isWp) anyWeakThisShot = true;
      shotEnHit = true;
      const ccRaw = isWp ? st0.ccWpRaw : st0.ccBodyRaw;
      const tier = this.rollCritTier(ccRaw, t);
      const cmEff = st0.cm - 1 + st0.coldBonus;
      const critMult = 1 + tier * cmEff;
      if (tier >= 1) this.critHits += 1;
      this.hitCount += 1;
      if (tier >= 2) shotEnBig = true;
      const procScale = K * ramp;
      const pkt = this.directPacket(p0, t, st0, { weight: K * ramp, critMult, isWp, wp: cfg.wpMult, shotOut });
      this.recordDirectDamage(t, pkt, K * ramp, p0, st0);
      directDead = this.applyPacket(pkt, t, { weak: isWp, gated: true, source: 'direct' });
      if (directDead) {
        if (!this.respawn) return this.finishShot(t, true);
      } else {
        if (cfg.microwave) this.microwave = true;
        if (cfg.arcCrux && isWp) this.addShared('crux', 1, t);
        const pEff = pEffAt(p0);
        const nProcChance = K * pEff;
        let nProc = Math.floor(nProcChance + EPS) + (this.rand() < nProcChance - Math.floor(nProcChance + EPS) ? 1 : 0);
        const types = cfg._types || (cfg._types = TYPES.filter((k: string) => (cfg.w[k] || 0) > 0));
        const cum: number[] = []; let acc = 0;
        for (const k of types) { acc += cfg.w[k]; cum.push(acc); }
        const forcedTypes: Record<string, boolean> = {};
        for (let pi = 0; pi < nProc && types.length && !procDead; pi++) {
          const u = this.rand(); let k2 = 0; while (k2 < cum.length - 1 && u > cum[k2]) k2++;
          const ty = types[k2]; encShotProcs++;
          if (this.applyProc(ty, 1, t, critMult, p0, { procScale })) procDead = true;
          if (cfg.conv && ty === cfg.conv.from && this.rand() < cfg.conv.chance) forcedTypes[cfg.conv.to] = true;
        }
        if (!procDead) {
          if (cfg.forced) for (const fp of cfg.forced) {
            if (fp.on === 'crit' && tier >= 1 && this.rand() < fp.chance) forcedTypes[fp.type] = true;
          }
          for (const ft of Object.keys(forcedTypes)) {
            encShotProcs++;
            if (this.applyProc(ft, 1, t, critMult, p0, { procScale })) { procDead = true; break; }
          }
        }
        if (procDead) {
          if (!this.respawn) return this.finishShot(t, true);
        } else if (cfg.arcRandom && cfg.arcRandom.chance > 0) {
          if (this.rand() < cfg.arcRandom.chance) {
            for (let ri = 0; ri < cfg.arcRandom.statuses; ri++) {
              const rty = S.RANDOM_STATUS[Math.floor(this.rand() * S.RANDOM_STATUS.length)];
              encShotProcs++;
              if (this.applyProc(rty, 1, t, critMult, p0, { procScale })) break;
            }
          }
        }
        // Chipflip counts beams, not merged tick as one
        if (isWp) chipHeadsHits += K; else chipTailsHits += K;
        if (cfg.arcEncumber && cfg.arcEncumber.chance > 0 && encShotProcs > 0) {
          const chance = 1 - Math.pow(1 - cfg.arcEncumber.chance, encShotProcs);
          if (this.rand() < chance) {
            const rty = S.RANDOM_STATUS[Math.floor(this.rand() * S.RANDOM_STATUS.length)];
            if (this.applyProc(rty, 1, t, critMult, this.playerStats(t), { procScale })) {
              if (!this.respawn) return this.finishShot(t, true);
            }
          }
        }
      }
      if (directDead && isWp) chipHeadsHits += K; else if (directDead) chipTailsHits += K;
    }
    // Chipflip buffs (same timers as standard; expected uses the per-shot binomial with P/wr).
    if (cfg.arcChip) {
      if (!this.expected) {
        if (chipHeadsHits >= cfg.arcChip.pellets) this.chipHeadsUntil = t + cfg.arcChip.dur;
        if (chipTailsHits >= cfg.arcChip.pellets) this.chipTailsUntil = t + cfg.arcChip.dur;
      } else {
        const pShot = this.playerStats(t);
        const nBase = Math.floor(pShot.P + EPS), nFrac = pShot.P - nBase;
        const binom = (n: number, k: number) => { let v = 1; for (let i = 1; i <= k; i++) v = v * (n - k + i) / i; return v; };
        const ge3 = (n: number, p0: number) => { let s = 0; for (let x = 3; x <= n; x++) s += binom(n, x) * Math.pow(p0, x) * Math.pow(1 - p0, n - x); return s; };
        const trig = (p0: number) => (1 - nFrac) * ge3(nBase, p0) + nFrac * ge3(nBase + 1, p0);
        const pH = trig(wr), pT = trig(1 - wr);
        this.chipHistory.push({ t, pH, pT });
        if (this.chipHistory.length > 64) this.chipHistory.shift();
      }
    }
    // Enervate stochastic: one activation per tick (merged beam hit), 30/s cap.
    if (cfg.arcCrit && !this.expected && shotEnHit) {
      if (t - this.enervate.lastInc >= 1 / 30 - EPS) {
        this.enervate.lastInc = t;
        this.enervate.n++;
        if (shotEnBig) {
          this.enervate.big++;
          if (this.enervate.big >= cfg.arcCrit.reset) { this.enervate.n = 0; this.enervate.big = 0; }
        }
      }
    }
    if (cfg.arcNextShot) {
      const anyW = this.expected ? wr : (anyWeakThisShot ? 1 : 0);
      this.prevWeakProb = anyW; this.prevWeak = !!anyWeakThisShot;
    }
    this.shotsFired++;
    if (this.trace) this.trace.shot(t, pktSafe(this.lastPacket));
    return false;
  }
  private resolveStochasticProcs(t: number, pr: any, tier: number, critMult: number, _shotOut: number) {
    const cfg = this.cfg;
    const pEff = cfg.tauActive ? pr.p * (1 + 0.1 * Math.min(10, this.active(this.status, 'Tau', t))) : pr.p;
    const nf = Math.floor(pEff + EPS), fr = pEff - nf;
    const nProc = nf + (this.rand() < fr ? 1 : 0);
    const types = TYPES.filter((k: string) => (cfg.w[k] || 0) > 0);
    const cum: number[] = []; let acc = 0; for (const k of types) { acc += cfg.w[k]; cum.push(acc); }
    let enc = 0, procDead = false;
    const forcedTypes: Record<string, boolean> = {};
    for (let pi = 0; pi < nProc && types.length && !procDead; pi++) {
      const u = this.rand(); let k2 = 0; while (k2 < cum.length - 1 && u > cum[k2]) k2++;
      const ty = types[k2]; enc++;
      if (this.applyProc(ty, 1, t, critMult, pr)) procDead = true;
      if (cfg.conv && ty === cfg.conv.from && this.rand() < cfg.conv.chance) forcedTypes[cfg.conv.to] = true;
    }
    if (!procDead) {
      if (cfg.forced) for (const fp of cfg.forced) {
        if (fp.on === 'crit' && tier >= 1 && this.rand() < fp.chance) forcedTypes[fp.type] = true;
      }
      for (const ft of Object.keys(forcedTypes)) { enc++; if (this.applyProc(ft, 1, t, critMult, pr)) { procDead = true; break; } }
    }
    if (!procDead && cfg.arcRandom && cfg.arcRandom.chance > 0 && this.rand() < cfg.arcRandom.chance) {
      for (let ri = 0; ri < cfg.arcRandom.statuses; ri++) {
        enc++;
        if (this.applyProc(S.RANDOM_STATUS[Math.floor(this.rand() * S.RANDOM_STATUS.length)], 1, t, critMult, pr)) break;
      }
    }
    return enc;
  }
  private lastPacket: any = null;
  private recordDirectDamage(_t: number, pkt: any, _weight: number, _p: any, _st: any) {
    this.lastPacket = { o: pkt.o, s: pkt.s, hTox: pkt.hTox, hNon: pkt.hNon };
  }
  private rollCritTier(ccRaw: number, _t: number, noVig = false) {
    const cfg = this.cfg;
    const c = Math.max(0, ccRaw);
    let tier = Math.floor(c) + (this.rand() < c - Math.floor(c) ? 1 : 0);
    if (tier > 0 && !noVig && cfg.vigP && this.rand() < cfg.vigP) tier += 1;
    return tier;
  }
  private finishShot(_t: number, killed: boolean) {
    return killed;
  }

  /* ---------- run loop ---------- */
  run(): { killed: boolean; ttk: number | null; capped: boolean } {
    const T = this.T;
    let guard = 0;
    this.observeBuffStats(0);
    // State events happen at times; ordering: events <= nextShot before shot
    while (guard++ < 2_000_000) {
      if (this.endedAt != null) { return { killed: true, ttk: this.endedAt, capped: false }; }
      if (this.events.kills.length >= this.maxKills) break;
      const nextEv = this.heap.peek();
      const evT = nextEv ? nextEv.t : Infinity;
      const shotT = this.nextShot;
      const t = Math.min(evT, shotT, T + EPS);
      if (t > T - EPS) break;
      this.now = Math.max(this.now, t);
      this.cleanup(t);
      if (evT <= shotT + EPS && evT <= T - EPS) {
        const ev = this.heap.pop()!;
        if (ev.kind === 'sample') {
          this.cleanup(t);
          this.observeBuffStats(t);
          this.layerSnapshot(t);
          const nx = ev.t + (this.trace?.dt || 0.1);
          if (nx < T - EPS) this.heap.push({ t: nx, kind: 'sample', raw: 0, active: true, gen: -1 });
          continue;
        }
        if (!ev.active || ev.gen !== this.gen) continue;
        if (ev.kind === 'heat') {
          const killed = this.processHeatTick(ev, Math.max(t, ev.t));
          if (killed) { if (!this.respawn) return { killed: true, ttk: this.endedAt, capped: false }; }
        } else {
          const et = Math.max(t, ev.t);
          const killed = this.processDotEvent(ev, et);
          if (killed) { if (!this.respawn) return { killed: true, ttk: this.endedAt, capped: false }; }
        }
        this.cleanup(t);
        this.observeBuffStats(t);
        this.layerSnapshot(t);
        continue;
      }
      if (shotT > T - EPS) break;
      // Process reload ending? trace; shot at shotT
      this.now = shotT;
      this.cleanup(shotT);
      this.beforeShot(shotT);
      this.processShot(shotT);
      if (this.endedAt != null) return { killed: true, ttk: this.endedAt, capped: false };
      this.consumeAmmo(shotT);
      this.scheduleNextShot(shotT);
      this.cleanup(shotT);
      this.observeBuffStats(shotT);
      this.layerSnapshot(shotT);
      this.now = shotT;
      if (this.nextShot <= shotT + EPS) break;
    }
    return { killed: this.events.kills.length > 0, ttk: null, capped: true };
  }
  finishCapped() {
    const total = this.maxO + this.maxSh + this.maxH;
    const remaining = this.O + this.Sh + this.H;
    const progress = total > 0 ? clamp((total - remaining) / total, 1e-9, 1) : 1;
    const est = this.T / progress;
    return { ttk: est, rate: 1 / est, progress, capped: true, tOverguard: this.tO, tShield: this.tS };
  }
}

const TYPES_CAP: Record<string, number> = {
  Cold: 10, Viral: 10, Magnetic: 10, Corrosive: 10, Tau: 10, Puncture: 5, Radiation: 10, Impact: 5, Gas: 10, Blast: 10,
};
function pktSafe(p: any) { return p || { o: 0, s: 0, hTox: 0, hNon: 0 }; }

/* ---------------- exported adapters ---------------- */
export function discreteOnce(cfg: any, enemy: any, env: any = {}) {
  const T = env.maxT || 600;
  const total = enemy.overguard + enemy.shield + enemy.health;
  if (!(cfg.h > 0) || !(cfg.r > 0) || !(cfg.rate > 0) || !(cfg.P > 0) || total <= 0) return { ttk: Infinity, rate: 0, progress: 0 };
  const s = new Session(cfg, enemy, { expected: true, respawn: false, T, stack0: env.stack0 || 0, shieldMech: !!env.shieldMech });
  const r = s.run();
  if (r.ttk != null) {
    const ttk = Math.max(0, r.ttk);
    const rate = ttk > 0 ? 1 / ttk : 1e6;
    return { ttk, rate, progress: 1, tOverguard: s.tO, tShield: s.tS };
  }
  return s.finishCapped();
}

/* Deterministic expected-value ranking under the game's actual set-up: an endless sequence of
 * identical enemies that respawn immediately on death. ALL player stacks persist between kills
 * (Galvanized mods, kill-stack arcanes, Flare/Frostbite/Voltage/Crux/Chipflip/Plated Round, etc.),
 * while statuses and shield/health reset with the new target. We run up to 40 kills (or 600 s),
 * discard the first 5 kills as ramp-up when there are enough kills and return the mean interval
 * between kills, i.e. sustained time per enemy = 1 / kill rate. */
export function discreteSustained(cfg: any, enemy: any, env: any = {}) {
  const T = env.maxT || 600, maxKills = env.maxKills || 40;
  const total = enemy.overguard + enemy.shield + enemy.health;
  if (!(cfg.h > 0) || !(cfg.r > 0) || !(cfg.rate > 0) || !(cfg.P > 0) || total <= 0) {
    return { ttk: Infinity, rate: 0, progress: 0, kills: 0, firstTtk: null as number | null, capped: false, arcStart: 0, arcAvg: 0 };
  }
  const s = new Session(cfg, enemy, { expected: true, respawn: true, T, stack0: env.stack0 || 0, shieldMech: !!env.shieldMech, maxKills });
  s.run();
  const ks = s.events.kills;
  if (!ks.length) {
    const c = s.finishCapped();
    return Object.assign(c, { kills: 0, firstTtk: null as number | null, arcStart: 0, arcAvg: 0 });
  }
  const warmDefault = ks.length > 10 ? 5 : 0;
  const warmReq = env.warmupKills != null ? Math.max(0, Math.floor(env.warmupKills)) : warmDefault;
  const skip = Math.min(warmReq, Math.max(0, ks.length - 2));
  const intervals: number[] = [];
  for (let i = skip; i < ks.length; i++) intervals.push(i === 0 ? ks[0].t : ks[i].t - ks[i - 1].t);
  const use = intervals.slice(-20);
  let ttk = 0; for (const x of use) ttk += x; ttk /= Math.max(1, use.length);
  const arcDur = cfg.arc && cfg.arc.dur ? cfg.arc.dur : 1;
  let arcStart = 0, arcAvg = 0, n = 0;
  for (let i = Math.max(1, skip); i < ks.length; i++) {
    const s0 = ks[i].arcN || 0, iv = Math.max(1e-9, ks[i].t - ks[i - 1].t);
    arcStart += s0; n++;
    if (s0 > 0) {
      let area = 0;
      for (let j = 0; j < s0; j++) area += (s0 - j) * Math.max(0, Math.min(arcDur, iv - j * arcDur));
      arcAvg += area / iv;
    }
  }
  if (n) { arcStart /= n; arcAvg /= n; }
  return {
    ttk, rate: ttk > 0 ? 1 / ttk : (ttk === 0 ? 1e6 : 0), progress: 1, kills: ks.length,
    firstTtk: ks[0].t, capped: false, arcStart, arcAvg,
  };
}

export interface FightSimResult {
  runs: number; T: number; mean: number[]; p10: number[]; p90: number[];
  kills: number; killsP10: number; killsP90: number; ttk: number | null; firstTtk: number | null; killedRuns: number;
  /* Precision/steady-state fields: per-run mean interval after discarding env.warmupKills kills.
   * steadyPerRun is index-aligned with the run sequence (null when that run killed nobody), so paired
   * common-seed studies can compare the same runs without losing alignment. */
  steadyTtk: number | null; steadyRate: number; steadySamples: number[]; steadyPerRun: Array<number | null>;
  procs: Record<string, number>; reloadEvents: Array<{ start: number; end: number }>; dmgPerSec: number[];
  /* Observed min/max raw value of every tracked dynamic buff across ALL runs (stack counts; 0/1 for Chipflip; bonus for Plated Round). */
  buffStats: Record<string, { min: number; max: number }>;
  /* Legacy convenience view: buffStats keys that actually changed (max > min). */
  changedStats: Record<string, { min: number; max: number }>; trace: any;
}

export function runFightSim(cfg: any, enemy: any, env: any, runs: number, seed = 1): FightSimResult {
  const T = env.T || 60;
  const bins = Math.ceil(T);
  const warmup = Math.max(0, Math.floor(env.warmupKills || 0));
  const steadySamples: number[] = [];
  const steadyPerRun: Array<number | null> = [];
  const killsAt: number[][] = [], totalKills: number[] = [], ttks: number[] = [], firsts: number[] = [];
  let traceOut: any = null;
  const procAgg: Record<string, number> = {};
  // Track every run by default (the UI asks for it); the optimizer passes trace:false and skips this extra bookkeeping.
  const trackStats = env.trackStats === true || (env.trackStats !== false && env.trace !== false);
  const buffMin: Record<string, number> = {};
  const buffMax: Record<string, number> = {};
  const statKeys = ['enS', 'gsN', 'gcN', 'gdN', 'gsDurN', 'galvCdN', 'arcN', 'flareStacks', 'frostSet', 'voltage', 'crux', 'plated', 'chipHeads', 'chipTails'];
  let totalShots = 0, totalCrit = 0, totalHits = 0, totalReloadTime = 0, totalDirect = 0, totalDot = 0, totalArcane = 0, totalMagnetic = 0, totalBlast = 0;
  for (let run = 0; run < runs; run++) {
    const rand = S.rng((seed + run * 7919) >>> 0);
    const makeTrace = run === 0 && env.trace !== false ? makeTraceFor(T) : null;
    const s = new Session(cfg, enemy, { expected: false, respawn: true, T, rand, trace: makeTrace, shieldMech: !!env.shieldMech, trackStats });
    const r = s.run();
    const killedAt = s.events.kills.map((k) => k.t);
    const kills = killedAt;
    const cumulative = new Array(bins + 1).fill(0);
    kills.forEach((kt) => { for (let sec = Math.ceil(kt); sec <= bins; sec++) cumulative[sec]++; });
    killsAt.push(cumulative); totalKills.push(kills.length);
    for (let i = 0; i < kills.length; i++) {
      const prev = i === 0 ? 0 : kills[i - 1];
      ttks.push(kills[i] - prev);
      if (i === 0) firsts.push(kills[i]);
    }
    let runSteady: number | null = null;
    if (kills.length) {
      const w = Math.min(warmup, Math.max(0, kills.length - 2));
      let sum = 0, n = 0;
      for (let i = w; i < kills.length; i++) { sum += kills[i] - (i === 0 ? 0 : kills[i - 1]); n++; }
      if (n > 0) { runSteady = sum / n; steadySamples.push(runSteady); }
    }
    steadyPerRun.push(runSteady);
    for (const k of Object.keys(s.procTotals)) procAgg[k] = (procAgg[k] || 0) + s.procTotals[k];
    totalShots += s.shotsFired; totalCrit += s.critHits; totalHits += s.hitCount; totalReloadTime += s.events.reloads.reduce((a, e) => a + (Math.min(T, e.end) - Math.min(T, e.start)), 0);
    totalDirect += s.damageTotals.direct || 0; totalDot += s.damageTotals.dot || 0; totalArcane += s.damageTotals.arcane || 0;
    totalMagnetic += s.damageTotals.magnetic || 0; totalBlast += s.damageTotals.blast || 0;
    // Dynamic buff extremes across ALL runs (not just trace run #1). Every run starts at 0 stacks and is
    // observed after every shot/tick and cleanup, so the first/last stack and expiry are included.
    if (trackStats) {
      for (const key of statKeys) {
        const e = s.buffExt[key];
        if (!e) continue;
        if (buffMin[key] === undefined) { buffMin[key] = e.min; buffMax[key] = e.max; }
        else { if (e.min < buffMin[key]) buffMin[key] = e.min; if (e.max > buffMax[key]) buffMax[key] = e.max; }
      }
    }
    if (makeTrace) {
      makeTrace.finalize();
      traceOut = makeTrace;
      if (!trackStats) {
        for (const key of statKeys) {
          const arr = makeTrace.buffSeries[key];
          if (arr) {
            let mn = Infinity, mx = -Infinity;
            for (const v of arr) { if (v < mn) mn = v; if (v > mx) mx = v; }
            buffMin[key] = mn; buffMax[key] = mx;
          }
        }
      }
    }
    if (r.capped) { /* nothing */ }
  }
  const mean: number[] = [], p10: number[] = [], p90: number[] = [];
  const pctl = (arr: number[], q: number) => { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(q * a.length))]; };
  for (let s3 = 0; s3 <= bins; s3++) {
    const col = killsAt.map((row) => row[s3]);
    mean.push(col.reduce((a, b) => a + b, 0) / runs); p10.push(pctl(col, 0.1)); p90.push(pctl(col, 0.9));
  }
  const avgKills = totalKills.reduce((a, b) => a + b, 0) / runs;
  const procs: Record<string, number> = {};
  for (const k of Object.keys(procAgg)) procs[k] = procAgg[k] / runs / Math.max(1, T);
  const buffStats: Record<string, { min: number; max: number }> = {};
  const changedStats: Record<string, { min: number; max: number }> = {};
  for (const k of statKeys) {
    if (buffMin[k] === undefined) continue;
    buffStats[k] = { min: buffMin[k], max: buffMax[k] };
    if (buffMax[k] > buffMin[k]) changedStats[k] = { min: buffMin[k], max: buffMax[k] };
  }
  if (traceOut) traceOut.summary = {
    shots: totalShots / runs, critRate: totalHits > 0 ? totalCrit / totalHits : 0, reloadTime: totalReloadTime / runs,
    damage: { direct: totalDirect / runs, dot: totalDot / runs, arcane: totalArcane / runs, magnetic: totalMagnetic / runs, blast: totalBlast / runs },
    procs: procs, kills: avgKills, ttk: ttks.length ? ttks.reduce((a, b) => a + b, 0) / ttks.length : null,
    firstTtk: firsts.length ? firsts.reduce((a, b) => a + b, 0) / firsts.length : null,
    killedRuns: firsts.length / runs,
  };
  const steadyTtk = steadySamples.length ? steadySamples.reduce((a, b) => a + b, 0) / steadySamples.length : null;
  return {
    runs, T, mean, p10, p90, kills: avgKills, killsP10: pctl(totalKills, 0.1), killsP90: pctl(totalKills, 0.9),
    ttk: ttks.length ? ttks.reduce((a, b) => a + b, 0) / ttks.length : null,
    firstTtk: firsts.length ? firsts.reduce((a, b) => a + b, 0) / firsts.length : null,
    killedRuns: firsts.length / runs, procs,
    steadyTtk, steadyRate: steadyTtk != null && steadyTtk > 0 ? 1 / steadyTtk : 0, steadySamples, steadyPerRun,
    reloadEvents: traceOut ? traceOut.reloads : [],
    dmgPerSec: traceOut ? traceOut.dmgPerSec() : new Array(bins).fill(0),
    buffStats, changedStats, trace: traceOut,
  };
}

/* ---------------- trace builder ---------------- */
function makeTraceFor(T: number) {
  const dt = T <= 30 ? 0.05 : T <= 120 ? 0.1 : 0.25;
  const N = Math.floor(T / dt) + 1;
  const zeros = () => new Array(N).fill(0);
  const states: Record<string, number[]> = { overguard: zeros(), shield: zeros(), health: zeros(), total: zeros(), reloading: zeros(), kills: zeros() };
  const last = { overguard: 0, shield: 0, health: 0, total: 0, reloading: 0, kills: 0 };
  let killsCount = 0;
  let lastIdx = -1;
  const dmg: Record<string, number[]> = { direct: zeros(), dot: zeros(), other: zeros() };
  const shots = zeros(), procs = zeros();
  const status: Record<string, number[]> = {};
  const buffSeries: Record<string, number[]> = {};
  const reloads: Array<{ start: number; end: number }> = [];
  const killEvents: Array<{ t: number }> = [];
  function idx(t: number) { return Math.max(0, Math.min(N - 1, Math.floor((t + 1e-9) / dt))); }
  function fillTo(i: number) {
    if (i <= lastIdx) return;
    for (let j = lastIdx + 1; j <= i; j++) {
      for (const k of Object.keys(states)) states[k][j] = last[k as keyof typeof last];
    }
    lastIdx = i;
  }
  function setState(t: number, O: number, Sh: number, H: number, s: Session) {
    const i = idx(t); fillTo(i);
    last.overguard = O; last.shield = Sh; last.health = H; last.total = O + Sh + H; last.reloading = s.reloading ? 1 : 0; last.kills = killsCount;
    states.overguard[i] = O; states.shield[i] = Sh; states.health[i] = H; states.total[i] = O + Sh + H; states.reloading[i] = s.reloading ? 1 : 0; states.kills[i] = killsCount;
    const ssnap = s.statusSnapshot(t);
    for (const k of Object.keys(status)) status[k][i] = ssnap[k] || 0;
    for (const k of Object.keys(ssnap)) {
      if (!status[k]) status[k] = zeros();
      status[k][i] = ssnap[k];
    }
    const bvals = s.buffSnapshot(t);
    for (const k of Object.keys(bvals)) {
      if (!buffSeries[k]) buffSeries[k] = zeros();
      buffSeries[k][i] = (bvals as any)[k];
    }
  }
  return {
    dt, N, T, states, dmg, shots, procs, status, buffSeries, reloads, killEvents,
    get reloadsList() { return reloads; },
    state(t: number, O: number, Sh: number, H: number, s: Session) { setState(t, O, Sh, H, s); },
    damage(t: number, kind: string, amount: number) { const i = idx(t); if (!dmg[kind]) dmg[kind] = zeros(); dmg[kind][i] += amount; },
    shot(t: number) { shots[idx(t)]++; },
    procBin(t: number, _kind: string, amt: number) { procs[idx(t)] += amt; },
    kill(t: number) {
      killsCount++; killEvents.push({ t });
      const i = idx(t);
      states.kills[i] = killsCount; last.kills = killsCount;
    },
    reload(_t: number, start: number, end: number) { reloads.push({ start, end }); },
    finalize() {
      // fill last state to end
      fillTo(N - 1);
      // forward-fill sparse status, buff and state traces so charts show the held value in every bin
      for (const group of [status, buffSeries, states]) {
        for (const k of Object.keys(group)) {
          const a = group[k]; let cur = 0;
          for (let i = 0; i < N; i++) { if (a[i] !== 0) cur = a[i]; else a[i] = cur; }
        }
      }
      // damage per second (sum of all damage source categories) for backward compatible chart/API
      const perSec = new Array(Math.ceil(T)).fill(0);
      for (let i = 0; i < N; i++) {
        const sec = Math.min(perSec.length - 1, Math.floor(i * dt));
        for (const k of Object.keys(dmg)) perSec[sec] += dmg[k][i] || 0;
      }
      this.dmgPerSec = () => perSec;
    },
    dmgPerSec: () => new Array(Math.ceil(T)).fill(0),
  };
}
