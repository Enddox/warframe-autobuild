import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ENEMIES_DATA } from '../data';
import { all, type Weapon } from '../lib/catalog';
import {
  arcaneOptions, currentEnemy, factionSupportsArmor, factionSupportsShield, finish, fxText, normalizeEnemyConfig,
  optimize, context, RV_FIELDS,
} from '../lib/build/model';
import { setWeapon } from '../lib/build/state';
import { compareParams, parseCompareState, rivenHasStats, verdictOf, type CompareState } from '../lib/build/compare';
import type { BuildResult } from '../lib/build/types';
import type { BuildState, RivenState } from '../lib/build/types';
import * as F from '../engines/fight';
import { horizonForRate } from '../engines/precision';
import { runMarginalStudy, steadySummary, type MarginalEstimate, type SteadySummary } from '../engines/marginal';
import { fmt } from '../lib/format';
import { useTitle } from '../lib/useTitle';
import type { Mod } from '../types/warframe';
import { ArcaneSlot } from '../components/ArcaneSlot';
import { ComboSelect } from '../components/ComboSelect';
import { IncarnonPanel } from '../components/IncarnonPanel';
import { Switch } from '../components/Switch';
import { WeaponSearch } from '../components/WeaponSearch';
import { MarginalPct, fmtGainCi, fmtGainValue } from '../components/MarginalPct';

const RV_GROUPS: Array<Array<[string, string]>> = [
  [['dmg', 'Damage %'], ['cc', 'Crit chance %'], ['cd', 'Crit damage %'], ['sc', 'Status chance %'], ['ms', 'Multishot %'], ['fr', 'Fire rate / attack speed %']],
  [['rl', 'Reload speed %'], ['mag', 'Magazine %'], ['dur', 'Status duration %'], ['impact', 'Impact %'], ['puncture', 'Puncture %'], ['slash', 'Slash %']],
];
const RV_PARAM: Record<string, string> = Object.fromEntries(RV_FIELDS.map(([key, param]) => [key, param]));
const SUGGESTIONS = ['Kuva Nukor', 'Lex Prime', 'Soma Prime', 'Braton', 'Strun Wraith', 'Skana Prime'];

function NumberField({ label, value, min = 0, max = 1e9, step = 1, onChange, placeholder, optional = false, id, disabled = false, hint }: {
  label: string; value: number; min?: number; max?: number; step?: number | 'any'; onChange: (v: number) => void; placeholder?: string; optional?: boolean; id?: string; disabled?: boolean; hint?: string;
}) {
  const [text, setText] = useState(value === 0 && placeholder ? '' : String(value));
  useEffect(() => { setText(value === 0 && placeholder ? '' : String(value)); }, [value, placeholder]);
  function parse(raw: string) {
    return step === 'any' ? parseFloat(raw) : parseInt(raw, 10);
  }
  function commit(raw: string) {
    if (disabled || raw.trim() === '') {
      if (!disabled && optional) onChange(0);
      return;
    }
    const v = parse(raw);
    if (!isFinite(v)) return;
    onChange(Math.min(max, Math.max(min, v)));
  }
  return (
    <label className={'levelbox' + (disabled ? ' field-disabled' : '')} title={disabled ? hint : undefined}>
      <span>{label}</span>
      <input
        id={id}
        className="input"
        type="number"
        min={min}
        max={isFinite(max) ? max : undefined}
        step={step}
        placeholder={disabled ? undefined : placeholder}
        value={disabled ? '0' : text}
        disabled={disabled}
        onChange={(ev) => { if (disabled) return; const raw = ev.target.value; setText(raw); commit(raw); }}
        onBlur={() => {
          if (disabled) return;
          const raw = text.trim();
          if (raw === '') { setText(optional ? '' : String(value)); return; }
          const v = parse(raw);
          if (isFinite(v)) { const c = Math.min(max, Math.max(min, v)); setText(String(c)); commit(String(c)); }
          else setText(String(value));
        }}
        onKeyDown={(ev) => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); }}
      />
    </label>
  );
}

function RivenForm({ side, rv, onChange }: { side: 'A' | 'B'; rv: RivenState; onChange: (patch: Partial<RivenState>) => void }) {
  const prefix = side === 'A' ? 'a' : 'b';
  const label = side === 'A' ? 'Riven A' : 'Riven B';
  const empty = !rivenHasStats(rv);
  function setStat(key: string, value: string) {
    onChange({ stats: { ...rv.stats, [key]: value } });
  }
  return (
    <section className="panel compare-riven" aria-labelledby={`riven-${prefix}-title`}>
      <div className="compare-riven-head">
        <div>
          <p className="eyebrow">Option {side}</p>
          <h2 id={`riven-${prefix}-title`}>{label}</h2>
        </div>
        <span className={`compare-state${empty ? ' is-empty' : ''}`}>{empty ? 'No stats yet' : 'Ready'}</span>
      </div>
      {RV_GROUPS.map((group, gi) => (
        <div key={gi} className="scenario compare-fieldgroup">
          {group.map(([key, text]) => (
            <label key={key} className="levelbox">
              <span>{text}</span>
              <input
                id={`${prefix}${RV_PARAM[key] || key}`}
                className="input rvin"
                type="number"
                step="any"
                placeholder="0"
                value={rv.stats[key] ?? ''}
                onChange={(ev) => setStat(key, ev.target.value)}
              />
            </label>
          ))}
        </div>
      ))}
      <div className="scenario compare-fieldgroup">
        <div className="levelbox">
          <span>Element</span>
          <ComboSelect
            id={`${prefix}rvel`}
            label={`${label} element`}
            value={rv.el}
            options={[{ value: '', label: 'None' }, { value: 'Heat', label: 'Heat' }, { value: 'Cold', label: 'Cold' }, { value: 'Electricity', label: 'Electricity' }, { value: 'Toxin', label: 'Toxin' }]}
            itemNoun="elements"
            clearable={false}
            onChange={(v) => onChange({ el: v })}
          />
        </div>
        <label className="levelbox">
          <span>Element %</span>
          <input id={`${prefix}rvelv`} className="input rvin" type="number" step="any" placeholder="0" value={rv.stats.elv ?? ''} onChange={(ev) => setStat('elv', ev.target.value)} />
        </label>
        <div className="levelbox">
          <span>Damage vs faction</span>
          <ComboSelect
            id={`${prefix}rvfac`}
            label={`${label} faction`}
            value={rv.fac}
            options={[{ value: '', label: 'None' }, { value: 'Grineer', label: 'Grineer' }, { value: 'Corpus', label: 'Corpus' }, { value: 'Infested', label: 'Infested' }]}
            itemNoun="factions"
            clearable={false}
            onChange={(v) => onChange({ fac: v })}
          />
        </div>
        <label className="levelbox">
          <span>Faction %</span>
          <input id={`${prefix}rvfacv`} className="input rvin" type="number" step="any" placeholder="0" value={rv.stats.facv ?? ''} onChange={(ev) => setStat('facv', ev.target.value)} />
        </label>
      </div>
      <p className="muted compare-hint">
        Type the numbers exactly as the game shows them (percent values; negative values are fine, blank counts as 0). Element uses the element % field; faction damage uses Faction %.
      </p>
    </section>
  );
}

interface ComparedRiven {
  rv: RivenState;
  chosen: Mod[];
  result: BuildResult;
  summary: SteadySummary;
  marginal: MarginalEstimate | null;
}
interface CompareDone {
  state: CompareState;
  w: Weapon;
  idx: number;
  horizon: number;
  enemyName: string;
  pool: number;
  a: ComparedRiven;
  b: ComparedRiven;
  aOverB: MarginalEstimate | null;
  bOverA: MarginalEstimate | null;
}

function enemySummary(base: BuildState) {
  const c = normalizeEnemyConfig(base.custom);
  const flags = [base.eximus ? 'Eximus' : '', base.sp ? 'Steel Path' : ''].filter(Boolean).join(' · ');
  return `${c.faction} · level ${base.level}${flags ? ' · ' + flags : ''} · ${fmt(c.health, 0)} HP · ${fmt(c.shield, 0)} shield · ${fmt(c.armor, 0)} armor`;
}

function RivenCard({ side, data, horizon, winner }: { side: 'A' | 'B'; data: ComparedRiven; horizon: number; winner: 'a' | 'b' | 'tie' | 'none' }) {
  const label = side === 'A' ? 'Riven A' : 'Riven B';
  const w = data.result.w;
  const melee = w.slot === 'Melee';
  const chosen = data.chosen;
  const rivenMod = chosen.find((m) => m.isRiven) || null;
  const rivenFx = rivenMod ? fxText(rivenMod, melee, false, false) : '';
  const kinboundActive = chosen.filter((m) => m.set === 'Kinbound').length >= 2;
  const sacrificialActive = chosen.filter((m) => m.set === 'Sacrificial').length >= 2;
  const elems = data.result.built.cfg.elemResult.map((r: any) => r.parts.length > 1 ? `${r.type} (${r.parts.join(' + ')})` : r.type);
  const isWinner = winner === (side === 'A' ? 'a' : 'b');
  return (
    <section className={`panel compare-card${isWinner ? ' is-winner' : ''}`} data-riven={side.toLowerCase()} aria-labelledby={`cmp-${side.toLowerCase()}-title`}>
      <div className="compare-card-head">
        <div>
          <p className="eyebrow">Option {side}</p>
          <h2 id={`cmp-${side.toLowerCase()}-title`}>{label}</h2>
        </div>
        {isWinner ? <span className="compare-badge">Winner</span> : null}
      </div>
      <p className="compare-riven-stats">{rivenFx || 'No stats'}</p>
      <div className="compare-metrics">
        <div className="compare-metric">
          <span>Effective DPS vs this enemy <em>(simulated)</em></span>
          <strong>{data.summary.dps != null ? fmt(data.summary.dps, 0) : '—'}</strong>
          <small>{data.summary.ttk != null ? `steady TTK ${fmt(data.summary.ttk, 2)} s · ${data.summary.valid}/${data.summary.runs} runs` : 'did not kill in the horizon'}</small>
        </div>
        <div className="compare-metric">
          <span>Riven DPS gain in its build</span>
          <strong>{data.marginal ? <MarginalPct est={data.marginal} horizon={horizon} running={false} noun="Riven" /> : '—'}</strong>
          <small>vs the same build without this Riven</small>
        </div>
      </div>
      <h3>Best 7 mods around {label}</h3>
      <div className="compare-build">
        {chosen.map((m, i) => (
          <div key={i} className={`compare-mod${m.isRiven ? ' is-riven' : ''}`} title={`Slot ${i + 1} · ${fxText(m, melee, kinboundActive, sacrificialActive)}`}>
            <span className="compare-mod-slot">{i + 1}</span>
            <span>{m.isRiven ? 'Your Riven' : m.name}</span>
          </div>
        ))}
      </div>
      {elems.length ? <p className="muted compare-elements">Elements: <strong>{elems.join(' · ')}</strong></p> : null}
    </section>
  );
}

function CompareResultView({ result }: { result: CompareDone }) {
  const verdict = verdictOf(result.aOverB, result.bOverA);
  const signed = verdict.signed;
  const adv = verdict.advantage || (verdict.winner === 'a' ? result.aOverB : verdict.winner === 'b' ? result.bOverA : null);
  let verdictTitle = 'No clear winner';
  let verdictText: ReactNode = 'The paired simulation could not separate these Rivens.';
  if (verdict.winner === 'a' || verdict.winner === 'b') {
    const label = verdict.winner === 'a' ? 'Riven A' : 'Riven B';
    const other = verdict.winner === 'a' ? 'Riven B' : 'Riven A';
    verdictTitle = `${label} wins`;
    if (adv && adv.gain != null) {
      verdictText = (
        <>
          {label} is better: <strong>+{fmtGainValue(adv.gain)}% DPS</strong> ±{fmtGainCi(adv.ci) || '?'} pp over {other} in the paired simulation ({adv.runs} paired runs, horizon {result.horizon} s, 5-kill warm-up; 95% CI).
        </>
      );
    } else {
      const loser = signed && signed.missingVariant > 0 ? `Riven ${verdict.winner === 'a' ? 'B' : 'A'} never killed within the ${result.horizon} s horizon` : `${other} could not be compared in paired runs`;
      verdictText = <>{label} is better: {loser}.</>;
    }
  } else if (verdict.winner === 'tie' && signed && signed.gain != null) {
    verdictTitle = 'No clear winner';
    verdictText = (
      <>The paired difference is <strong>{signed.gain >= 0 ? '+' : ''}{fmtGainValue(signed.gain)}%</strong> ±{fmtGainCi(signed.ci) || '?'} pp, and the 95% CI includes 0. The Rivens are too close to call on this target.</>
    );
  } else if (verdict.winner === 'none') {
    verdictText = 'Neither build produced enough paired kills to compare. Check the target stats, the selected attack mode or the Riven numbers.';
  }
  return (
    <>
      <section className={`panel compare-verdict is-${verdict.winner}`} aria-live="polite">
        <div>
          <p className="eyebrow">Verdict</p>
          <h2>{verdictTitle}</h2>
          <p>{verdictText}</p>
        </div>
        <span className="compare-target">{enemySummary(result.state.base)}</span>
      </section>
      <div className="compare-results-grid">
        <RivenCard side="A" data={result.a} horizon={result.horizon} winner={verdict.winner} />
        <RivenCard side="B" data={result.b} horizon={result.horizon} winner={verdict.winner} />
      </div>
      <p className="muted compare-method">
        Each Riven was fitted into <strong>{result.w.name}</strong> by the precision-first autobuild: the Riven takes one of the 8 slots and the optimizer chooses the best 7 other mods around it. {result.state.base.arc ? <>Both builds use the selected arcane <strong>{result.state.base.arc}</strong> with the arcane conditions active.</> : 'No arcane was selected.'} Effective DPS is the enemy's full layer pool ({fmt(result.pool, 0)} HP) divided by the mean steady simulated kill interval. The Riven DPS gain is its paired marginal against the same build without it; the head-to-head verdict compares the two optimized builds with the same seeds, horizon and warm-up. These are paired Monte Carlo estimates, not an exact guarantee: the ± is the 95% confidence interval (up to 192 runs per pair). Marginal contributions are not additive across slots.
      </p>
    </>
  );
}

export function RivenComparePage() {
  const location = useLocation();
  const [state, setState] = useState<CompareState>(() => parseCompareState(new URLSearchParams(location.search)));
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<'idle' | 'optimizing' | 'simulating' | 'done' | 'error'>('idle');
  const [stepText, setStepText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompareDone | null>(null);
  const [clock, setClock] = useState(0);
  const tokenRef = useRef(0);
  const startRef = useRef(0);

  useTitle(state.base.w ? `Riven compare · ${state.base.w.name} · Warframe Autobuild` : 'Riven compare · Warframe Autobuild');

  useEffect(() => {
    const q = compareParams(state).toString();
    window.history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
  }, [state, location.pathname]);

  useEffect(() => {
    if (!loading) return;
    const id = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => () => { tokenRef.current++; }, []);

  const w = state.base.w;
  const aReady = rivenHasStats(state.a);
  const bReady = rivenHasStats(state.b);
  const ready = !!w && aReady && bReady;
  const elapsed = loading ? Math.max(0, Math.round((clock - startRef.current) / 1000)) : 0;

  function invalidate() {
    tokenRef.current++;
    setLoading(false);
    setError(null);
    setResult(null);
    setStage('idle');
    setStepText('');
  }
  function patchBase(patch: Partial<BuildState>) {
    invalidate();
    setState((prev) => ({ ...prev, base: { ...prev.base, ...patch } }));
  }
  function updateCustom<K extends keyof BuildState['custom']>(key: K, value: BuildState['custom'][K]) {
    invalidate();
    setState((prev) => ({ ...prev, base: { ...prev.base, custom: normalizeEnemyConfig({ ...prev.base.custom, [key]: value }) } }));
  }
  function chooseFaction(faction: string) {
    updateCustom('faction', faction);
  }
  function updateRiven(side: 'a' | 'b', patch: Partial<RivenState>) {
    invalidate();
    setState((prev) => ({ ...prev, [side]: { ...prev[side], ...patch, on: true } }));
  }
  function updateArcState(patch: Partial<BuildState['arcState']>) {
    invalidate();
    setState((prev) => ({ ...prev, base: { ...prev.base, arcState: { ...prev.base.arcState, ...patch } } }));
  }
  function chooseWeapon(next: Weapon, idx = next.mainIdx) {
    invalidate();
    setState((prev) => {
      const changed = !prev.base.w || prev.base.w.name !== next.name;
      const nextBase = setWeapon(prev.base, next, idx);
      const arc = changed && !arcaneOptions(next).some((a) => a.name === prev.base.arc) ? '' : prev.base.arc;
      return { ...prev, base: { ...nextBase, arc } };
    });
  }
  function clearWeapon() {
    invalidate();
    setState((prev) => ({ ...prev, base: { ...prev.base, w: null, idx: 0 } }));
    window.setTimeout(() => document.getElementById('cmpWeaponSearch')?.focus(), 0);
  }

  function runCompare() {
    if (!ready || !w || loading) return;
    const my = ++tokenRef.current;
    const snap = state;
    const weapon = w;
    startRef.current = Date.now();
    setClock(Date.now());
    setLoading(true);
    setStage('optimizing');
    setError(null);
    setResult(null);
    setStepText('Optimizing the best 7 mods around Riven A…');
    window.setTimeout(() => {
      void (async () => {
        const yieldUI = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        try {
          const base = snap.base;
          const stateA: BuildState = { ...base, rv: { ...snap.a, on: true }, forcedMods: [] };
          const ctxA = context(weapon, base.idx, stateA);
          const chosenA = optimize(ctxA, ctxA.lib, {});
          const resA = finish(ctxA, chosenA);
          if (my !== tokenRef.current) return;
          setStepText('Optimizing the best 7 mods around Riven B…');
          await yieldUI();
          if (my !== tokenRef.current) return;
          const stateB: BuildState = { ...base, rv: { ...snap.b, on: true }, forcedMods: [] };
          const ctxB = context(weapon, base.idx, stateB);
          const chosenB = optimize(ctxB, ctxB.lib, {});
          const resB = finish(ctxB, chosenB);
          if (my !== tokenRef.current) return;
          const horizon = horizonForRate(Math.min(resA.built.ev.rate || 0, resB.built.ev.rate || 0), 30, 300);
          const evalEnv = { T: horizon, shieldMech: !!base.shieldMech };
          const wbA0 = F.evaluateBuild(resA.base, chosenA.filter((m) => !m.isRiven), resA.enemy, evalEnv, base.goal, resA.opts);
          const wbB0 = F.evaluateBuild(resB.base, chosenB.filter((m) => !m.isRiven), resB.enemy, evalEnv, base.goal, resB.opts);
          if (!wbA0 || !wbB0) throw new Error('Could not rebuild the variant without a Riven.');
          setStage('simulating');
          setStepText(`Simulating paired fights with common seeds (${horizon} s horizon, 5-kill warm-up, up to 192 runs per pair)…`);
          await yieldUI();
          if (my !== tokenRef.current) return;
          const common = {
            T: horizon, warmupKills: 5, initialRuns: 48, batchRuns: 24, maxRuns: 192, seed: 1,
            env: { shieldMech: !!base.shieldMech },
            isCancelled: () => my !== tokenRef.current,
          };
          let fullA: Array<number | null> = [];
          let fullB: Array<number | null> = [];
          const studyA = await runMarginalStudy({
            ...common, fullCfg: resA.built.cfg, enemy: resA.enemy,
            variants: [{ key: 'B', cfg: resB.built.cfg }, { key: 'A0', cfg: wbA0.cfg }],
            onFullSamples: (s) => { fullA = s; },
            onProgress: (_e, info) => { if (my === tokenRef.current) setStepText(`Simulating paired fights… ${info.fullRuns} paired runs (Riven A vs Riven B and Riven A vs no Riven)`); },
          });
          if (!studyA || my !== tokenRef.current) return;
          setStepText('Simulating Riven B vs no Riven with shared seeds…');
          await yieldUI();
          if (my !== tokenRef.current) return;
          const studyB = await runMarginalStudy({
            ...common, fullCfg: resB.built.cfg, enemy: resB.enemy,
            variants: [{ key: 'A', cfg: resA.built.cfg }, { key: 'B0', cfg: wbB0.cfg }],
            onFullSamples: (s) => { fullB = s; },
            onProgress: (_e, info) => { if (my === tokenRef.current) setStepText(`Simulating paired fights… ${info.fullRuns} paired runs (Riven B)`); },
          });
          if (!studyB || my !== tokenRef.current) return;
          const done: CompareDone = {
            state: snap, w: weapon, idx: base.idx, horizon, enemyName: currentEnemy(base).name, pool: resA.enemy.pool,
            a: { rv: snap.a, chosen: chosenA, result: resA, summary: steadySummary(fullA, resA.enemy.pool), marginal: studyA.A0 || null },
            b: { rv: snap.b, chosen: chosenB, result: resB, summary: steadySummary(fullB, resB.enemy.pool), marginal: studyB.B0 || null },
            aOverB: studyA.B || null,
            bOverA: studyB.A || null,
          };
          setResult(done);
          setStage('done');
          setLoading(false);
        } catch (err) {
          if (my === tokenRef.current) {
            setError(err instanceof Error ? err.message : String(err));
            setStage('error');
            setLoading(false);
          }
        }
      })();
    }, 30);
  }

  const attackMode = w && w.entries.length > 1 ? (w.entries[state.base.idx]?.AttackName || `Attack ${state.base.idx + 1}`) : null;
  const custom = normalizeEnemyConfig(state.base.custom);
  const faction = ENEMIES_DATA.factions[custom.faction];
  const canShield = factionSupportsShield(custom.faction);
  const canArmor = factionSupportsArmor(custom.faction);
  const suggestions = SUGGESTIONS.map((name) => all.find((x) => x.name === name)).filter((x): x is Weapon => !!x);

  return (
    <div className="wrap riven-compare-page">
      <section className="page-head">
        <p className="eyebrow">Riven lab</p>
        <h1>Compare two Rivens</h1>
        <p className="lede">Pick a weapon, enter two Rivens, and get a winner. Each Riven is fitted with the precision-first 8-mod autobuild around it, then both builds fight the same enemy with common seeds. The page reports which Riven gives more effective DPS and how much each one adds in its own build.</p>
      </section>

      <section className="panel compare-weapon-panel" aria-labelledby="cmp-weapon-title">
        <div className="compare-section-head">
          <div>
            <p className="eyebrow">1 · Weapon</p>
            <h2 id="cmp-weapon-title">Choose the weapon</h2>
          </div>
          {w ? <span className="compare-weapon-chosen">{w.name}{attackMode ? ` · ${attackMode}` : ''}</span> : null}
        </div>
        <WeaponSearch value={w?.name || ''} onSelect={(next) => chooseWeapon(next)} onClear={clearWeapon} inputId="cmpWeaponSearch" label="Search weapons for Riven comparison" placeholder="Search a weapon, e.g. Lex Prime" />
        {w && w.entries.length > 1 ? (
          <div className="levelbox" style={{ marginTop: 10, maxWidth: 360 }}>
            <span>Attack mode</span>
            <ComboSelect
              id="cmpAttackSel"
              label="Attack mode"
              value={String(state.base.idx)}
              options={w.entries.map((x, i) => ({ value: String(i), label: x.AttackName || 'Normal Attack' }))}
              itemNoun="attacks"
              clearable={false}
              onChange={(v) => patchBase({ idx: parseInt(v, 10) })}
            />
          </div>
        ) : null}
        {!w ? (
          <div className="chips" style={{ marginTop: 12 }}>
            {suggestions.map((x) => <button key={x.key} type="button" className="chip" onClick={() => chooseWeapon(x)}>{x.name}</button>)}
          </div>
        ) : null}
      </section>

      {w ? <IncarnonPanel w={w} inc={state.base.inc} onChange={(inc) => patchBase({ inc })} /> : null}

      {w ? (
        <ArcaneSlot
          className="compare-arcane-slot"
          w={w}
          arc={state.base.arc}
          arcState={state.base.arcState}
          onArcChange={(arc) => patchBase({ arc })}
          onArcStateChange={updateArcState}
          showAuto={false}
          note="Needs an Arcane Adapter. The selected arcane and its conditions apply to both Riven builds."
        />
      ) : null}

      <div className="compare-rivens">
        <RivenForm side="A" rv={state.a} onChange={(patch) => updateRiven('a', patch)} />
        <RivenForm side="B" rv={state.b} onChange={(patch) => updateRiven('b', patch)} />
      </div>

      <details className="panel compare-scenario">
        <summary>
          <span className="eyebrow">Target enemy &amp; scenario</span>
          <strong>{enemySummary(state.base)}</strong>
        </summary>
        <div className="compare-scenario-body">
          <div className="scenario">
            <div className="levelbox">
              <span>Faction</span>
              <ComboSelect
                id="cmpFaction"
                label="Faction"
                value={custom.faction}
                options={Object.keys(ENEMIES_DATA.factions).map((f) => ({ value: f, label: f }))}
                itemNoun="factions"
                clearable={false}
                onChange={chooseFaction}
              />
            </div>
            <NumberField id="cmpLevel" label="Enemy level" value={state.base.level} min={1} max={9999} onChange={(v) => patchBase({ level: v })} />
            <NumberField id="cmpHealth" label="Base health" value={custom.health} min={1} max={1e9} onChange={(v) => updateCustom('health', v)} />
            <NumberField id="cmpShield" label="Base shield" value={canShield ? custom.shield : 0} min={0} max={1e9} disabled={!canShield} hint={`${custom.faction} units do not use shields.`} onChange={(v) => updateCustom('shield', v)} />
            <NumberField id="cmpArmor" label="Base armor" value={canArmor ? custom.armor : 0} min={0} max={1e9} disabled={!canArmor} hint={`${custom.faction} units do not use armor.`} onChange={(v) => updateCustom('armor', v)} />
            <NumberField id="cmpCap" label="Armor cap (optional)" value={canArmor ? custom.cap : 0} min={0} max={1e9} disabled={!canArmor} placeholder="none" optional hint={`${custom.faction} units do not use armor.`} onChange={(v) => updateCustom('cap', v)} />
            <NumberField id="cmpBase" label="Base level" value={custom.base} min={1} max={9999} onChange={(v) => updateCustom('base', v)} />
            <div className="levelbox">
              <span>Weak point hits</span>
              <ComboSelect
                id="cmpWeak"
                label="Weak point hits"
                value={String(state.base.weak)}
                options={[{ value: '0', label: '0% (body shots)' }, { value: '25', label: '25%' }, { value: '50', label: '50%' }, { value: '100', label: '100% (headshots)' }]}
                itemNoun="values"
                clearable={false}
                onChange={(v) => patchBase({ weak: parseInt(v, 10) })}
              />
            </div>
          </div>
          <div className="scenario" style={{ marginTop: 12 }}>
            <Switch id="cmpReload" checked={state.base.reload} onChange={(v) => patchBase({ reload: v })}>Include reload time</Switch>
            <Switch id="cmpCond" checked={state.base.cond} onChange={(v) => patchBase({ cond: v })}>Count conditional mods</Switch>
            <Switch id="cmpEximus" checked={state.base.eximus} onChange={(v) => patchBase({ eximus: v })}>Eximus</Switch>
            <Switch id="cmpSP" checked={state.base.sp} onChange={(v) => patchBase({ sp: v })}>Steel Path (+100 levels, ×2.5 health and shields)</Switch>
            <Switch id="cmpShieldMech" checked={state.base.shieldMech} onChange={(v) => patchBase({ shieldMech: v })}>Enemy shield gate &amp; recharge (approx.)</Switch>
          </div>
          <p className="muted compare-hint">
            Defaults match the Mod autobuild: {custom.faction} at level {state.base.level}, base stats exactly as entered (they scale with level), {state.base.cond ? 'conditional mods counted at full stacks' : 'conditional mods left out'}, {state.base.reload ? 'reload time included' : 'reload time excluded'}, weak-point hits {state.base.weak}%. {faction.statNote || ''}
          </p>
        </div>
      </details>

      <div className="compare-actions">
        <button type="button" id="compareBtn" className="btn" disabled={!ready || loading} aria-busy={loading} onClick={runCompare}>
          {loading ? `Comparing…${elapsed ? ` ${elapsed} s` : ''}` : 'Compare Rivens'}
        </button>
        <span className="muted" id="compareHint">
          {!w
            ? 'Choose a weapon first.'
            : !aReady || !bReady
              ? `Enter at least one stat for ${!aReady && !bReady ? 'Riven A and Riven B' : !aReady ? 'Riven A' : 'Riven B'}.`
              : `Both Rivens will be optimized around ${w.name} and simulated against the selected target.`}
        </span>
      </div>

      <div aria-live="polite">
        {loading ? (
          <section className="panel compare-progress">
            <h2>{stage === 'optimizing' ? 'Optimizing both Riven builds' : 'Running paired fight simulations'}</h2>
            <p>{stepText}</p>
            <p className="muted">This uses the precision-first autobuild around each Riven and the real shot-by-shot fightSim engine with common seeds. {elapsed ? `${elapsed} s elapsed.` : ''}</p>
          </section>
        ) : null}
        {error ? (
          <section className="panel compare-error" role="alert">
            <h2>Could not compare these Rivens</h2>
            <p>{error}</p>
            <button type="button" className="btn btn-sm" onClick={runCompare}>Try again</button>
          </section>
        ) : null}
        {result && !loading && !error ? <CompareResultView result={result} /> : null}
        {!loading && !error && !result && stage === 'idle' ? (
          <section className="panel compare-empty">
            <h2>Ready to compare</h2>
            <p>{w ? 'Fill in Riven A and Riven B above, then press Compare Rivens. Each one takes a slot in the same weapon; the autobuild finds the best 7 other mods around it.' : 'Search for a weapon above to begin. Riven stats are typed in the same way as in the Mod autobuild: percent values as shown in the game.'}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
