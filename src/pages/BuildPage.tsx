import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ENEMIES_DATA, INCARNON_DATA, WIKI_DATA } from '../data';
import type { EvolutionPerk } from '../types/warframe';
import { BuildResultView, type BuildSnapshot } from '../components/build/BuildResultView';
import { ComboSelect, type ComboOption } from '../components/ComboSelect';
import { ModSelect } from '../components/ModSelect';
import { Switch } from '../components/Switch';
import { WeaponSearch } from '../components/WeaponSearch';
import { arcaneOptions, autoArcConditionState, BUDGETS, cacheKey, context, currentEnemy, disabled, finish, forcedModChoices, forcedModOptions, isAdversaryWeapon, normalizeEnemyConfig, optimize, rvNum, RV_FIELDS, saveDisabled, SLOT_COUNT, startExhaustive } from '../lib/build/model';
import { buildParams, parseBuildState, setWeapon } from '../lib/build/state';
import type { BuildResult, BuildState, ExhaustiveHandle, ExhaustiveProgress, BudgetKey } from '../lib/build/types';
import { fmt } from '../lib/format';
import { useTitle } from '../lib/useTitle';
import type { Weapon } from '../lib/catalog';
import { all } from '../lib/catalog';

const MIN_LOADING_MS = 800;
const MIN_LOADING_TAIL_MS = 350;
const LEVEL_CHIPS = [30, 60, 100, 150, 200, 300];
const BUDGET_TEXT: Record<BudgetKey, string> = {
  fast: 'Fast · ~300 thousand combinations · seconds',
  deep: 'Deep · ~3 million · a couple of minutes',
  max: 'Maximum · ~30 million · about 15 minutes',
  all: 'Complete · every combination · about an hour',
};
const RV_GROUPS: Array<Array<[string, string]>> = [
  [['dmg', 'Damage %'], ['cc', 'Crit chance %'], ['cd', 'Crit damage %'], ['sc', 'Status chance %'], ['ms', 'Multishot %'], ['fr', 'Fire rate / attack speed %']],
  [['rl', 'Reload speed %'], ['mag', 'Magazine %'], ['dur', 'Status duration %'], ['impact', 'Impact %'], ['puncture', 'Puncture %'], ['slash', 'Slash %']],
];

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

function IncarnonPanel({ w, inc, onChange }: { w: Weapon; inc: [number, number, number]; onChange: (next: [number, number, number]) => void }) {
  const data = INCARNON_DATA.weapons[w.name];
  if (!data) return null;
  function label(x: EvolutionPerk) {
    const parts: string[] = [];
    if (x.dmgPerPellet) parts.push('+' + x.dmgPerPellet + ' dmg/pellet');
    if (x.msPerStack && x.maxStacks) parts.push('+' + (x.msPerStack * x.maxStacks).toFixed(2) + ' multishot');
    if (x.reloadSpeed) parts.push('+' + Math.round(x.reloadSpeed * 100) + '% reload');
    if (x.baseStatus) parts.push('+' + (x.baseStatus * 100).toFixed(1).replace(/\.0$/, '') + '% base status');
    if (x.baseCrit) parts.push('+' + (x.baseCrit * 100).toFixed(1).replace(/\.0$/, '') + '% base crit');
    if (x.incarnonStatus) parts.push('+' + Math.round(x.incarnonStatus * 100) + '% Incarnon status');
    return x.name + (parts.length ? ' · ' + parts.join(', ') : '');
  }
  function select(tier: 0 | 1 | 2, id: string, arr: EvolutionPerk[]) {
    const opts: ComboOption[] = [
      { value: '-1', label: '— None —' },
      ...arr.map((x, i) => ({ value: String(i), label: label(x) })),
    ];
    return (
      <div className="levelbox">
        <span>EVO{tier + 2}</span>
        <ComboSelect
          id={id}
          label={`EVO${tier + 2} evolution`}
          value={String(inc[tier])}
          options={opts}
          itemNoun="evolutions"
          clearable={false}
          onChange={(v) => { const next = [...inc] as [number, number, number]; next[tier] = parseInt(v, 10); onChange(next); }}
        />
      </div>
    );
  }
  return (
    <section className="panel" style={{ marginBottom: 14 }}>
      <h3>Incarnon Genesis · {w.name}</h3>
      <p className="muted" style={{ margin: '0 0 12px', fontSize: '.9rem' }}>{data.genesis} installed. EVO1 (Incarnon Form) is always unlocked. Pick one perk per tier; leave a tier on None to ignore it. <a className="wiki-link" href={WIKI_DATA.sources['Incarnon Genesis']} target="_blank" rel="noopener noreferrer">Incarnon Genesis on the wiki ↗</a></p>
      <div className="scenario">
        {select(0, 'incEvo2', data.evo2 || [])}
        {select(1, 'incEvo3', data.evo3 || [])}
        {select(2, 'incEvo4', data.evo4 || [])}
      </div>
      <p className="muted" style={{ margin: '10px 0 0', fontSize: '.85rem' }}>
        EVO2 damage/multishot applies to Normal Attack and Incarnon Form (not the AoE); the flat damage is per pellet and raises the weapon’s base damage before mods. EVO3 reload applies to Normal Attack; EVO4 base critical chance applies to both forms, base status chance to Normal Attack and Incarnon status chance to Incarnon Form. Blazing Barrel is modeled at 5 stacks. Status above 100% is modeled as guaranteed procs plus a fractional extra proc. Not modeled: weakpoint charge, transformation and the separate Incarnon magazine.
      </p>
    </section>
  );
}

function ExhProgressPanel({ progress, onCancel }: { progress: ExhaustiveProgress; onCancel: () => void }) {
  return (
    <section className="panel">
      <h3>Exhaustive search</h3>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
        <i style={{ width: (progress.fraction * 100).toFixed(1) + '%' }} />
      </div>
      <p style={{ margin: '12px 0 0' }}><strong>{fmt(progress.tested, 0)}</strong> combinations tested · {fmt(progress.fraction * 100, 0)}% · {fmt(progress.elapsed, 0)} s{progress.eta !== null ? ` · about ${fmt(progress.eta, 0)} s left` : ''}</p>
      <p className="muted" style={{ margin: '6px 0 14px', fontSize: '.9rem' }}>Searching the best {progress.pool} of your {progress.lib} available mods ({progress.r} slots, up to {fmt(progress.upper, 0)} combinations before removing incompatible ones).</p>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Stop and use the best found</button>
    </section>
  );
}

export function BuildPage() {
  const location = useLocation();
  const [state, setState] = useState<BuildState>(() => parseBuildState(new URLSearchParams(location.search)));
  const [pending, setPending] = useState(true);
  const [snapshot, setSnapshot] = useState<BuildSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exhProgress, setExhProgress] = useState<ExhaustiveProgress | null>(null);
  const [, setDisabledRev] = useState(0);
  const loadingSince = useRef(0);
  const [clock, setClock] = useState(0);
  const runToken = useRef(0);
  const finishTimer = useRef<number | null>(null);
  const exhRef = useRef<ExhaustiveHandle | null>(null);
  const cacheRef = useRef(new Map<string, BuildSnapshot>());
  const stateRef = useRef(state);
  stateRef.current = state;

  useTitle(state.w ? `Autobuild · ${state.w.name} · Warframe Autobuild` : 'Mod autobuild · Warframe Autobuild');

  useEffect(() => {
    const q = state.w ? buildParams(state).toString() : '';
    window.history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
  }, [state, location.pathname]);

  useEffect(() => {
    if (!loading) return;
    const id = window.setInterval(() => setClock(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => () => {
    runToken.current++;
    if (finishTimer.current !== null) window.clearTimeout(finishTimer.current);
    exhRef.current?.cancel();
  }, []);

  function remember(key: string, snap: BuildSnapshot) {
    const cache = cacheRef.current;
    cache.set(key, snap);
    if (cache.size > 12) cache.delete(cache.keys().next().value as string);
  }

  function clearFinishTimer() {
    if (finishTimer.current !== null) {
      window.clearTimeout(finishTimer.current);
      finishTimer.current = null;
    }
  }

  function cancelJob() {
    if (exhRef.current) { exhRef.current.cancel(); exhRef.current = null; }
  }

  function runBuild(baseState: BuildState) {
    if (!baseState.w) { setPending(false); return; }
    cancelJob();
    clearFinishTimer();
    const token = ++runToken.current;
    const start = performance.now();
    loadingSince.current = start;
    setClock(start);
    setLoading(true);
    setPending(false);
    setError(null);
    setExhProgress(null);
    const baseKey = cacheKey(baseState);
    // Keep “Cargando...” visible long enough to read even when the calculation is instant.
    function completeRun(fn: () => void) {
      const wait = Math.max(MIN_LOADING_TAIL_MS, MIN_LOADING_MS - (performance.now() - start));
      const run = () => {
        finishTimer.current = null;
        if (token === runToken.current) fn();
      };
      if (wait > 0) finishTimer.current = window.setTimeout(run, wait);
      else run();
    }
    window.setTimeout(() => {
      if (token !== runToken.current) return;
      try {
        const cached = cacheRef.current.get(baseKey);
        if (cached) {
          completeRun(() => {
            setSnapshot(cached);
            setState(cached.state);
            setLoading(false);
          });
          return;
        }
        let working = baseState;
        let result: BuildResult | null = null;
        if (working.autoElem && working.w && isAdversaryWeapon(working.w.name)) {
          const opts = ['Impact', 'Heat', 'Cold', 'Electricity', 'Toxin', 'Magnetic', 'Radiation'];
          let best: { result: BuildResult; el: string } | null = null;
          let bestRate = -Infinity;
          for (const el of opts) {
            const trial = { ...working, elemBonus: el };
            const c = context(working.w!, working.idx, trial);
            const h = optimize(c, c.lib, {});
            const r = finish(c, h);
            if (r.built.ev.rate > bestRate) { bestRate = r.built.ev.rate; best = { result: r, el }; }
          }
          if (!best) throw new Error('No elemental bonus candidates');
          working = { ...working, elemBonus: best.el };
          result = best.result;
        } else if (working.autoArc) {
          const opts = [{ name: '' }, ...arcaneOptions(working.w!).filter((a) => a.modeled !== false && a.kind !== 'unmodeled').map((a) => ({ name: a.name }))];
          let best: { result: BuildResult; name: string } | null = null;
          let bestRate = -Infinity;
          for (const ao of opts) {
            const trial = { ...working, arc: ao.name, arcState: autoArcConditionState(working.arcState) };
            const c = context(working.w!, working.idx, trial);
            const h = optimize(c, c.lib, {});
            const r = finish(c, h);
            const rate = r && r.built && r.built.ev ? r.built.ev.rate : 0;
            if (rate > bestRate) { bestRate = rate; best = { result: r, name: ao.name }; }
          }
          if (!best) throw new Error('No arcane candidates');
          working = { ...working, arc: best.name };
          result = best.result;
        } else {
          const c = context(working.w!, working.idx, working);
          const heur = optimize(c, c.lib, {});
          if (!working.exh) {
            result = finish(c, heur);
          } else {
            completeRun(() => {
              setLoading(false);
              setSnapshot(null);
              const job = startExhaustive(c, heur, working.budget, {
                progress: (p) => { if (token === runToken.current) setExhProgress(p); },
                done: (mods, info) => {
                  if (token !== runToken.current) return;
                  const res = finish(c, mods, info);
                  const snap: BuildSnapshot = { state: working, result: res, loadMs: performance.now() - start };
                  if (!info.cancelled) remember(baseKey, snap);
                  exhRef.current = null;
                  setExhProgress(null);
                  setLoading(false);
                  setSnapshot(snap);
                  if (working !== baseState) setState(working);
                },
              });
              exhRef.current = job;
              setExhProgress({ tested: 0, fraction: 0, elapsed: 0, eta: null, pool: c.lib.length, lib: c.lib.length, r: Math.min(8 - c.fixed.length, c.lib.length), upper: job.upper });
              job.start();
            });
            return;
          }
        }
        const snap: BuildSnapshot = { state: working, result: result!, loadMs: performance.now() - start };
        completeRun(() => {
          remember(baseKey, snap);
          setSnapshot(snap);
          setLoading(false);
          if (working !== baseState) setState(working);
        });
      } catch (err) {
        if (token !== runToken.current) return;
        completeRun(() => {
          setLoading(false);
          setSnapshot(null);
          setError(err instanceof Error ? err.message : String(err));
        });
      }
    }, 30);
  }

  function cancelBuild() {
    runToken.current++;
    clearFinishTimer();
    cancelJob();
    setLoading(false);
    setExhProgress(null);
  }

  function update(patch: Partial<BuildState>, markPending = true) {
    setState((prev) => ({ ...prev, ...patch }));
    if (markPending) setPending(true);
  }

  function updateCustom<K extends keyof BuildState['custom']>(key: K, value: BuildState['custom'][K]) {
    setState((prev) => ({ ...prev, custom: normalizeEnemyConfig({ ...prev.custom, [key]: value }) }));
    setPending(true);
  }

  function chooseFaction(faction: string) {
    setState((prev) => ({ ...prev, custom: normalizeEnemyConfig({ ...prev.custom, faction }) }));
    setPending(true);
  }

  function updateArcState(patch: Partial<BuildState['arcState']>) {
    setState((prev) => ({ ...prev, arcState: { ...prev.arcState, ...patch } }));
    setPending(true);
  }

  function updateRvStat(key: string, value: string) {
    setState((prev) => ({ ...prev, rv: { ...prev.rv, stats: { ...prev.rv.stats, [key]: value } } }));
    setPending(true);
  }

  function updateRv(patch: Partial<BuildState['rv']>) {
    setState((prev) => {
      const rv = { ...prev.rv, ...patch };
      const forcedMods = rv.on ? prev.forcedMods.slice(0, SLOT_COUNT - 1) : prev.forcedMods.slice();
      while (forcedMods.length && !forcedMods[forcedMods.length - 1]) forcedMods.pop();
      return { ...prev, rv, forcedMods };
    });
    setPending(true);
  }

  function chooseWeapon(w: Weapon, idx = w.mainIdx) {
    cancelBuild();
    setState((prev) => {
      const changed = !prev.w || prev.w.name !== w.name;
      const next = setWeapon(prev, w, idx);
      const arc = changed && !arcaneOptions(w).some((a) => a.name === prev.arc) ? '' : prev.arc;
      return { ...next, arc, exilus: changed ? '' : prev.exilus, forcedMods: changed ? [] : prev.forcedMods };
    });
    setPending(true);
    setError(null);
    setSnapshot(null);
  }

  function chooseAttack(idx: number) {
    if (state.idx === idx) return;
    cancelBuild();
    setState({ ...state, idx });
    setPending(true);
    setError(null);
    setSnapshot(null);
  }

  function clearWeapon() {
    cancelBuild();
    setState((prev) => ({ ...prev, w: null }));
    setPending(true);
    setSnapshot(null);
    setError(null);
    document.getElementById('weaponSearch')?.focus();
  }

  function toggleOwned(name: string, owned: boolean) {
    if (owned) disabled.delete(name); else disabled.add(name);
    saveDisabled();
    setPending(true);
    setDisabledRev((v) => v + 1);
  }

  function enableAllOwned() {
    disabled.clear();
    saveDisabled();
    setPending(true);
    setDisabledRev((v) => v + 1);
  }

  function setForced(index: number, name: string) {
    setState((prev) => {
      const next = prev.forcedMods.slice();
      if (name) {
        for (let i = 0; i < next.length; i++) if (i !== index && next[i] === name) next[i] = '';
      }
      next[index] = name;
      while (next.length && !next[next.length - 1]) next.pop();
      const max = prev.rv.on ? SLOT_COUNT - 1 : SLOT_COUNT;
      return { ...prev, forcedMods: next.slice(0, max) };
    });
    setPending(true);
  }

  const custom = state.custom;
  const faction = ENEMIES_DATA.factions[custom.faction] || ENEMIES_DATA.factions.Grineer;
  const canShield = faction.shield !== false;
  const canArmor = faction.armor !== false;
  const weak: string[] = [], res: string[] = [];
  Object.keys(faction.mods || {}).forEach((k) => { ((faction.mods![k as keyof typeof faction.mods] || 0) > 0 ? weak : res).push(k); });
  const forcedOpts = state.w ? forcedModOptions(state.w) : [];
  const fmOn = state.forcedMods.length > 0;
  const maxForced = state.rv.on ? SLOT_COUNT - 1 : SLOT_COUNT;
  const forcedPicked = new Set(state.forcedMods.filter(Boolean));
  const rvEmpty = state.rv.on && !RV_FIELDS.some(([key]) => state.rv.stats[key] !== '' && rvNum(state.rv, key) !== 0);
  const loadingElapsed = loading ? Math.max(0, (clock - loadingSince.current) / 1000) : 0;
  const suggestions = ['Kuva Nukor', 'Lex Prime', 'Soma Prime', 'Braton', 'Skana Prime', 'Tigris Prime']
    .map((name) => all.find((x) => x.name === name)).filter((x): x is Weapon => !!x);

  return (
    <div className="wrap">
      <section className="page-head">
        <p className="eyebrow">Mods</p>
        <h1>Mod autobuild</h1>
        <p className="lede">Pick a weapon and define an enemy: its faction and base stats. The autobuild fights that enemy — Overguard, shield, health, armor, faction weaknesses and every status effect — and picks the eight mods that kill it fastest.</p>
      </section>

      <div className="build-controls">
        <div>
          <span className="label" id="wlabel">1 · Weapon</span>
          <WeaponSearch value={state.w?.name || ''} onSelect={(w) => chooseWeapon(w)} onClear={clearWeapon} inputId="weaponSearch" label="Search weapons" placeholder="Search a weapon, e.g. Kuva Nukor" />
          {state.w && state.w.entries.length > 1 ? (
            <div className="levelbox" style={{ marginTop: 10 }}>
              <span>Attack mode</span>
              <ComboSelect
                id="attackSel"
                label="Attack mode"
                value={String(state.idx)}
                options={state.w.entries.map((x, i) => ({ value: String(i), label: x.AttackName || 'Normal Attack' }))}
                itemNoun="attacks"
                clearable={false}
                onChange={(v) => chooseAttack(parseInt(v, 10))}
              />
            </div>
          ) : null}
        </div>

        <div>
          <span className="label" id="elabel">2 · Enemy</span>
          <div className="scenario">
            <div className="levelbox">
              <span>Faction</span>
              <ComboSelect
                id="cFaction"
                label="Faction"
                value={custom.faction}
                options={Object.keys(ENEMIES_DATA.factions).map((f) => ({ value: f, label: f }))}
                itemNoun="factions"
                clearable={false}
                className="combo-faction"
                onChange={chooseFaction}
              />
            </div>
            <NumberField id="cHealth" label="Base health" value={custom.health} min={1} max={1e9} onChange={(v) => updateCustom('health', v)} />
            <NumberField id="cShield" label="Base shield" value={canShield ? custom.shield : 0} min={0} max={1e9} disabled={!canShield} hint={`${custom.faction} units do not use shields.`} onChange={(v) => updateCustom('shield', v)} />
            <NumberField id="cArmor" label="Base armor" value={canArmor ? custom.armor : 0} min={0} max={1e9} disabled={!canArmor} hint={`${custom.faction} units do not use armor.`} onChange={(v) => updateCustom('armor', v)} />
            <NumberField id="cCap" label="Armor cap (optional)" value={canArmor ? custom.cap : 0} min={0} max={1e9} disabled={!canArmor} hint={`${custom.faction} units do not use armor.`} onChange={(v) => updateCustom('cap', v)} placeholder="none" optional />
            <NumberField id="cBase" label="Base level" value={custom.base} min={1} max={9999} onChange={(v) => updateCustom('base', v)} />
          </div>
          <div className="scenario" style={{ marginTop: 12 }}>
            <NumberField label="Enemy level" value={state.level} min={1} max={9999} onChange={(v) => update({ level: v })} />
            <Switch id="eximusSwitch" checked={state.eximus} onChange={(v) => update({ eximus: v })}>Eximus</Switch>
            <Switch id="spSwitch" checked={state.sp} onChange={(v) => update({ sp: v })}>Steel Path (+100 levels, ×2.5 health and shields)</Switch>
            <Switch id="shieldMechSwitch" checked={state.shieldMech} onChange={(v) => update({ shieldMech: v })}>Enemy shield gate &amp; recharge (approx.)</Switch>
          </div>
          <div className="chips" id="levelChips" style={{ marginTop: 12 }}>
            {LEVEL_CHIPS.map((l) => <button key={l} type="button" className="chip" data-level={l} aria-pressed={state.level === l} onClick={() => update({ level: l })}>Level {l}</button>)}
          </div>
          <p className="muted" style={{ marginTop: 10, fontSize: '.92rem' }} id="enemyHint">
            {custom.faction}
            {faction.wiki ? <> · <a className="wiki-link" href={faction.wiki} target="_blank" rel="noopener noreferrer" title={`${custom.faction} on WARFRAME Wiki`}>Faction wiki ↗</a></> : null}
            {faction.wikiDamage ? <> · <a className="wiki-link" href={faction.wikiDamage} target="_blank" rel="noopener noreferrer" title={`${custom.faction} damage modifiers on WARFRAME Wiki`}>Damage table ↗</a></> : null}
            {' '}· weak to {weak.join(', ') || 'nothing in particular'} · resists {res.join(', ') || 'nothing in particular'}. {faction.statNote ? faction.statNote + ' ' : ''}Enter the BASE stats from the enemy’s wiki page (for example the Butcher: health 50, armor 5, base level 1), not the values shown at a high level: they scale with the level you choose, and armor is capped at 2700. If the unit has its own lower armor cap (the Butcher: 360), enter it in “Armor cap”.
          </p>
        </div>

        <div>
          <span className="label" id="slabel">4 · Scenario</span>
          <div className="scenario">
            <div className="segmented" id="timeSeg" role="group" aria-label="Fight length">
              {[30, 60, 120, 300].map((t) => <button key={t} type="button" className="seg" data-time={t} aria-pressed={state.T === t} onClick={() => update({ T: t })}>{t >= 120 ? `${t / 60} min` : `${t} s`}</button>)}
            </div>
            <Switch id="reloadSwitch" checked={state.reload} onChange={(v) => update({ reload: v })}>Include reload time</Switch>
            <Switch id="condSwitch" checked={state.cond} onChange={(v) => update({ cond: v })}>Count conditional mods</Switch>
            <div className="levelbox">
              <span>Weak point hits</span>
              <ComboSelect
                id="weakSel"
                label="Weak point hits"
                value={String(state.weak)}
                options={[{ value: '0', label: '0% (body shots)' }, { value: '25', label: '25%' }, { value: '50', label: '50%' }, { value: '100', label: '100% (headshots)' }]}
                itemNoun="values"
                clearable={false}
                onChange={(v) => update({ weak: parseInt(v, 10) })}
              />
            </div>
          </div>
          <p className="muted" style={{ marginTop: 10, fontSize: '.92rem' }}>“Conditional mods” (Galvanized, on-kill, while-aiming, Leaded Gas) are counted as always active at full stacks; turn this off to leave them out. Vesper 77’s aiming bonus also follows this switch. Arcane conditions are separate switches inside the arcane slot. Weak point hits matter for mods like Pistol Acuity and Vesper 77’s Leaded Gas, which needs more than 0%.</p>
          <p className="muted" style={{ marginTop: 10, fontSize: '.92rem' }}>The simulated fight runs for this long and, when the enemy dies, another identical enemy appears at once. All player stacks (Galvanized mods, kill-stack arcanes, Flare…) carry over between enemies; target statuses reset. <strong>Enemy shield gate &amp; recharge</strong> is off by default: when on, enemy shields get the wiki&apos;s 0.1 s gate (5% direct damage leaks to health, weak-point hits and Toxin bypass it, DoTs ignore it) and shield regeneration (up to 3 s delay, level-scaled accelerating recharge, blocked by Magnetic). The enemy damage-reduction floor/maximum (2700 armor) and the optional per-unit armor cap above apply either way.</p>
          <div className="scenario" style={{ marginTop: 14 }}>
            <Switch id="exhSwitch" checked={state.exh} onChange={(v) => update({ exh: v })}>Exhaustive search</Switch>
            <div className="levelbox" hidden={!state.exh}>
              <span>Exhaustive search budget</span>
              <ComboSelect
                id="exhBudget"
                label="Exhaustive search budget"
                value={state.budget}
                options={(Object.keys(BUDGETS) as BudgetKey[]).map((b) => ({ value: b, label: BUDGET_TEXT[b] }))}
                itemNoun="budgets"
                clearable={false}
                onChange={(v) => update({ budget: v as BudgetKey })}
              />
            </div>
          </div>
          <p className="muted" style={{ marginTop: 10, fontSize: '.92rem' }}>Off: a fast search that tries every set of elemental mods and slot order. On: tests mod combinations one by one. Rifles, shotguns and melee finish instantly; secondaries have too many mods to test them all quickly, so a budget picks how many to try.</p>
        </div>

        <div>
          <span className="label" id="rlabel">5 · Riven (optional)</span>
          <div className="scenario">
            <Switch id="rvSwitch" checked={state.rv.on} onChange={(v) => updateRv({ on: v })}>Apply my Riven</Switch>
          </div>
          <div hidden={!state.rv.on}>
            {RV_GROUPS.map((group, gi) => (
              <div key={gi} className="scenario" style={{ marginTop: 12 }}>
                {group.map(([key, label]) => (
                  <label key={key} className="levelbox">
                    <span>{label}</span>
                    <input className="input rvin" type="number" step="any" placeholder="0" value={state.rv.stats[key] ?? ''} onChange={(ev) => updateRvStat(key, ev.target.value)} />
                  </label>
                ))}
              </div>
            ))}
            <div className="scenario" style={{ marginTop: 12 }}>
              <div className="levelbox">
                <span>Element</span>
                <ComboSelect
                  id="rvEl"
                  label="Riven element"
                  value={state.rv.el}
                  options={[{ value: '', label: 'None' }, { value: 'Heat', label: 'Heat' }, { value: 'Cold', label: 'Cold' }, { value: 'Electricity', label: 'Electricity' }, { value: 'Toxin', label: 'Toxin' }]}
                  itemNoun="elements"
                  clearable={false}
                  onChange={(v) => updateRv({ el: v })}
                />
              </div>
              <label className="levelbox">
                <span>Element %</span>
                <input className="input rvin" type="number" step="any" placeholder="0" value={state.rv.stats.elv ?? ''} onChange={(ev) => updateRvStat('elv', ev.target.value)} />
              </label>
              <div className="levelbox">
                <span>Damage vs faction</span>
                <ComboSelect
                  id="rvFac"
                  label="Riven faction"
                  value={state.rv.fac}
                  options={[{ value: '', label: 'None' }, { value: 'Grineer', label: 'Grineer' }, { value: 'Corpus', label: 'Corpus' }, { value: 'Infested', label: 'Infested' }]}
                  itemNoun="factions"
                  clearable={false}
                  onChange={(v) => updateRv({ fac: v })}
                />
              </div>
              <label className="levelbox">
                <span>Faction %</span>
                <input className="input rvin" type="number" step="any" placeholder="0" value={state.rv.stats.facv ?? ''} onChange={(ev) => updateRvStat('facv', ev.target.value)} />
              </label>
            </div>
          </div>
          <p className="muted" id="rvHint" style={{ marginTop: 10, fontSize: '.92rem', color: rvEmpty ? 'var(--red)' : undefined }}>
            {rvEmpty ? 'Your Riven has no stats yet, so it only takes up a slot. Type its numbers above.' : 'Make your Riven here, outside the slots. When applied, it always takes one of the 8 slots and the autobuild finds the best 7 other mods around it, choosing where it goes. Type the numbers exactly as the game shows them (negative values are fine, blank counts as 0). Since Hotfix 44.1.3 every Riven uses the same stat range (the old 1.2 disposition), so no weapon-specific multiplier is involved. Since Update 45, IPS stats on Rivens are ×1.5 (the game already shows the increased numbers) and Tau cannot appear on a Riven.'}
          </p>
        </div>

        <div>
          <span className="label" id="flabel">6 · Forced mods (optional)</span>
          <div className="scenario">
            <Switch id="fmSwitch" checked={fmOn} onChange={(v) => update({ forcedMods: v ? (state.forcedMods.length ? state.forcedMods : (forcedOpts.length ? [forcedOpts[0]] : [])) : [] })}>Force mods</Switch>
            <span className="muted" style={{ marginLeft: 8, fontSize: '.85rem' }}>Pick 1–{maxForced} mods from this weapon’s list; the autobuild includes them and picks the rest, choosing slot order. Each box searches by name (try “Primed” or “Acuity”).</span>
          </div>
          <div hidden={!fmOn}>
            <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
              {Array.from({ length: maxForced }, (_, i) => {
                const current = state.forcedMods[i] || '';
                const opts: ComboOption[] = state.w
                  ? forcedModChoices(state.w).filter((c) => c.name === current || !forcedPicked.has(c.name)).map((c) => ({ value: c.name, label: c.name, disabled: c.disabled, reason: c.reason }))
                  : [];
                return (
                  <div key={i} className="levelbox mod-pick">
                    <span>Forced mod #{i + 1}</span>
                    <ModSelect
                      id={`forcedMod${i}`}
                      label={`Forced mod #${i + 1}`}
                      value={current}
                      options={opts}
                      onChange={(name) => setForced(i, name)}
                    />
                  </div>
                );
              })}
            </div>
            <p className="muted" style={{ marginTop: 8, fontSize: '.85rem' }}>
              {state.forcedMods.filter(Boolean).length} / {maxForced} forced mods{state.rv.on ? ' · Your Riven takes one of the 8 slots.' : ''}
            </p>
          </div>
        </div>
      </div>

      {state.w ? <IncarnonPanel w={state.w} inc={state.inc} onChange={(inc) => update({ inc })} /> : null}

      <div id="result" aria-live="polite">
        {loading ? (
          <div className="empty">
            <h2>Fighting {currentEnemy(state).name}…</h2>
            <p><span className="loading">⟳ Calculating build…</span> <span style={{ fontSize: '.9rem' }}>{loadingElapsed.toFixed(0)} s</span><br /><span className="muted">Testing mod combinations against the enemy.</span></p>
          </div>
        ) : null}

        {exhProgress ? <ExhProgressPanel progress={exhProgress} onCancel={() => exhRef.current?.cancel()} /> : null}

        {error ? (
          <div className="empty" role="alert">
            <h2>Could not calculate this build</h2>
            <p>{error}</p>
            <button type="button" className="btn btn-sm" onClick={() => runBuild(state)}>Try again</button>
          </div>
        ) : null}

        {!loading && !exhProgress && !error && !snapshot ? (
          state.w ? (
            <div className="empty">
              <h2>Ready to build</h2>
              <p>Click Simular to calculate the recommended mods for {state.w.name}.</p>
              <button type="button" className="btn btn-sm" onClick={() => runBuild(state)}>Simular</button>
            </div>
          ) : (
            <div className="empty">
              <h2>Choose a weapon to generate a build</h2>
              <p>Search above, or try one of these:</p>
              <div className="chips" style={{ justifyContent: 'center' }}>
                {suggestions.map((w) => <button key={w.key} type="button" className="chip" onClick={() => chooseWeapon(w)}>{w.name}</button>)}
              </div>
            </div>
          )
        ) : null}

        {snapshot && !loading && !exhProgress && !error ? (
          <BuildResultView
            snapshot={snapshot}
            liveState={state}
            onArcChange={(v) => update({ arc: v })}
            onArcStateChange={updateArcState}
            onAutoArcChange={(v) => update({ autoArc: v })}
            onElemChange={(v) => update({ elemBonus: v })}
            onAutoElemChange={(v) => update({ autoElem: v })}
            onExilusChange={(v) => update({ exilus: v }, false)}
            onToggleOwned={toggleOwned}
            onEnableAll={enableAllOwned}
          />
        ) : null}
      </div>

      <button
        type="button"
        id="simBtn"
        className={`sim-float${loading ? ' sim-loading' : pending ? ' pending' : ''}`}
        title={loading ? 'Calculating build' : 'Calculate build'}
        disabled={loading}
        aria-busy={loading}
        onClick={() => runBuild(stateRef.current)}
      >
        {loading ? 'Cargando...' : 'Simular'}
      </button>
    </div>
  );
}
