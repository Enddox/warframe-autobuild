import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { all, calc, findFromParams, missingData, rank, type AttackCalc, type Weapon } from '../lib/catalog';
import { clean, fmt, num, pct } from '../lib/format';
import { useTitle } from '../lib/useTitle';
import { ComboSelect } from '../components/ComboSelect';
import { WeaponBadges } from '../components/WeaponBadges';
import { WeaponSearch } from '../components/WeaponSearch';
import type { WeaponEntry } from '../types/warframe';

const TYPE_COLORS: Array<[string, string]> = [
  ['Impact', '#8c93a8'], ['Puncture', '#a7adc0'], ['Slash', '#c7ccdb'],
  ['Heat', '#ff8a4c'], ['Cold', '#6ad4ff'], ['Electricity', '#b78cff'], ['Toxin', '#6fdc7d'],
  ['Blast', '#ffb84d'], ['Radiation', '#ffe46b'], ['Gas', '#7fe0b0'], ['Magnetic', '#6a8cff'],
  ['Viral', '#e6e6e6'], ['Corrosive', '#b5d85a'], ['Void', '#d36bff'],
  ['Tau', '#f0c36d'], ['Bind', '#ff9d6c'], ['Marrow', '#9ad9ff'], ['Rend', '#ff7e93'],
];

const PERF: Array<[string, keyof AttackCalc, (v: number) => string, string?, boolean?]> = [
  ['Crit effectiveness', 'critEff', (v) => pct(v, 0), 'Average damage multiplier from criticals'],
  ['Expected damage per shot', 'expDmg', (v) => fmt(v, 0)],
  ['Base DPS (no crits)', 'baseDps', (v) => fmt(v, 0)],
  ['Expected DPS', 'expDps', (v) => fmt(v, 0)],
  ['Crit DPS bonus', 'critBonus', (v) => fmt(v, 0)],
  ['Status procs per second', 'procs', (v) => fmt(v, 2)],
  ['Critical hits per second', 'crits', (v) => fmt(v, 2)],
  ['Burst DPS', 'burst', (v) => fmt(v, 0), '', true],
  ['Sustained DPS', 'sustained', (v) => fmt(v, 0), '', true],
  ['Magazine damage', 'magDmg', (v) => fmt(v, 0), '', true],
  ['Lifetime damage', 'lifetime', (v) => fmt(v, 0), '', true],
];

const SUGGESTIONS = ['Soma Prime', 'Braton', 'Lex Prime', 'Kunai', 'Skana Prime', 'Tenet Tetra', 'Paris Prime'];

function Row({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return <div className="row"><dt>{label}</dt><dd className={className}>{value}</dd></div>;
}

function Panel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <section className={`panel ${className || ''}`}><h3>{title}</h3><dl className="rows" style={{ margin: 0 }}>{children}</dl></section>;
}

function text(v: unknown) {
  const c = clean(v);
  if (c === null) return <span className="muted">—</span>;
  return c.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() || '—';
}
function numText(v: unknown, d?: number, suffix = '') {
  const n = num(v);
  return n === null ? <span className="muted">—</span> : fmt(n, d) + suffix;
}
function stripTags(v: unknown) {
  const c = clean(v);
  return c === null ? '' : c.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function suggestionChips(onPick: (w: Weapon) => void) {
  const picks = SUGGESTIONS.map((name) => all.find((w) => w.name === name)).filter((w): w is Weapon => !!w);
  return (
    <div className="chips" style={{ justifyContent: 'center' }}>
      {picks.map((w) => <button key={w.key} type="button" className="chip" onClick={() => onPick(w)}>{w.name}</button>)}
    </div>
  );
}

export function WeaponDetailPage() {
  const [params, setParams] = useSearchParams();
  const w = findFromParams(params);
  const requested = params.get('weapon') || params.get('name');
  useTitle(w ? `${w.name} · Warframe Autobuild` : 'Weapon Detail · Warframe Autobuild');

  if (missingData()) {
    return (
      <div className="wrap">
        <div className="empty" role="alert"><h2>Weapon data not found</h2><p>Make sure the dataset sits next to the app.</p></div>
      </div>
    );
  }

  function pick(next: Weapon, idx = next.mainIdx) {
    const p = new URLSearchParams({ weapon: next.name, slot: next.slot });
    if (idx !== next.mainIdx) p.set('attack', String(idx));
    setParams(p, { replace: true });
  }

  function clear() {
    setParams(new URLSearchParams(), { replace: true });
  }

  const attackIdx = w ? Math.min(Math.max(parseInt(params.get('attack') || '', 10) || w.mainIdx, 0), w.entries.length - 1) : 0;

  if (!w) {
    return (
      <div className="wrap">
        <section className="page-head">
          <p className="eyebrow">Weapons</p>
          <h1>Weapon detail</h1>
          <p className="lede">Search any weapon to see its damage types, attack modes and how it ranks against others in its slot.</p>
        </section>
        <WeaponSearch value={requested || ''} onSelect={pick} onClear={clear} inputId="weaponSearch" label="Search weapons" placeholder="Search a weapon, e.g. Soma Prime" autoFocus />
        {requested ? (
          <div className="empty">
            <h2>Weapon not found</h2>
            <p>We couldn’t find “{requested}”. Try searching again.</p>
            {suggestionChips(pick)}
          </div>
        ) : (
          <div className="empty">
            <h2>Pick a weapon to see its stats</h2>
            <p>Type a name above, or start with one of these:</p>
            {suggestionChips(pick)}
          </div>
        )}
      </div>
    );
  }

  const e: WeaponEntry = w.entries[attackIdx];
  const m = calc(e, w.slot);
  const melee = w.slot === 'Melee';
  const total = TYPE_COLORS.reduce((sum, [k]) => sum + (num(e[k]) || 0), 0);
  const types = TYPE_COLORS.map(([k, color]) => [k, color, num(e[k]) || 0] as const).filter((t) => t[2] > 0);

  return (
    <div className="wrap">
      <section className="page-head">
        <p className="eyebrow">Weapons</p>
        <h1>Weapon detail</h1>
        <p className="lede">Search any weapon to see its damage types, attack modes and how it ranks against others in its slot.</p>
      </section>
      <WeaponSearch value={w.name} onSelect={(nw) => pick(nw)} onClear={clear} inputId="weaponSearch" label="Search weapons" placeholder="Search a weapon, e.g. Soma Prime" />

      <div className="weapon-head">
        <div>
          <h2>{w.name}</h2>
          <div className="meta">
            <WeaponBadges weapon={w} />
            <span>{w.cls || 'Unknown class'}</span>
            <span>Mastery rank {numText(e.Mastery)}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link className="btn" to={`/build?weapon=${encodeURIComponent(w.name)}&slot=${w.slot}`}>Build mods →</Link>
          {w.wiki ? <a className="btn btn-ghost" href={w.wiki} target="_blank" rel="noopener noreferrer" title={`${w.name} on WARFRAME Wiki`}>Wiki ↗</a> : null}
          <Link className="btn btn-ghost" to={`/weapons?slot=${w.slot}&q=${encodeURIComponent(w.name)}`}>Find in table</Link>
        </div>
      </div>

      {w.entries.length > 1 ? (
        <div className="attack-picker">
          <span className="label" id="attackLabel">Attack mode</span>
          <ComboSelect
            id="attackSel"
            label="Attack mode"
            value={String(attackIdx)}
            options={w.entries.map((x, i) => ({ value: String(i), label: x.AttackName || 'Normal Attack' }))}
            itemNoun="attacks"
            clearable={false}
            className="combo-attack"
            onChange={(v) => pick(w, parseInt(v, 10))}
          />
          <span className="muted" style={{ fontSize: '.88rem' }}>{w.entries.length} modes</span>
        </div>
      ) : null}

      <div className="grid-cards">
        <Panel title="Damage & critical">
          <Row label="Total damage" value={numText(e.TotalDamage, 1)} />
          <Row label="Critical chance" value={m.cc ? pct(m.cc, 1) : '0%'} />
          <Row label="Critical multiplier" value={fmt(m.cm, 2) + '×'} />
          <Row label="Status chance" value={pct(m.sc, 1)} />
          {melee ? null : <Row label="Multishot" value={fmt(m.ms, 2)} />}
          <Row label={`Avg. damage per ${melee ? 'hit' : 'shot'}`} value={fmt(m.expDmg, 1)} />
        </Panel>

        <section className="panel">
          <h3>Damage types</h3>
          {types.length ? types.map(([k, color, v]) => (
            <div className="dtype" key={k}>
              <span>{k}</span>
              <span className="bar-bg"><i style={{ width: `${(v / total * 100).toFixed(1)}%`, background: color }} /></span>
              <b>{fmt(v, 1)}</b>
            </div>
          )) : <p className="muted" style={{ paddingTop: 12 }}>No damage breakdown available for this attack.</p>}
        </section>

        {melee ? (
          <Panel title="Melee">
            <Row label="Attack speed" value={fmt(m.rate, 2)} />
            <Row label="Range" value={numText(e.MeleeRange, 2, ' m')} />
            <Row label="Sweep radius" value={numText(e.SweepRadius, 2, ' m')} />
            <Row label="Combo duration" value={numText(e.ComboDur, 1, ' s')} />
            <Row label="Forced procs" value={stripTags(e.ForcedProcs) || <span className="muted">—</span>} />
          </Panel>
        ) : (
          <Panel title="Fire & ammo">
            <Row label="Trigger" value={text(e.Trigger)} />
            <Row label="Fire rate" value={fmt(num(e.FireRate), 2)} />
            <Row label="Effective fire rate" value={fmt(m.rate, 2)} />
            <Row label="Magazine" value={m.mag ? fmt(m.mag) : <span className="muted">—</span>} />
            <Row label="Reload" value={m.reload !== null ? fmt(m.reload, 2) + ' s' : <span className="muted">—</span>} />
            <Row label="Max ammo" value={numText(e.AmmoMax)} />
            <Row label="Ammo per shot" value={numText(e.AmmoCost, 2)} />
            <Row label="Shot type" value={text(e.ShotType)} />
            <Row label="Projectile speed" value={numText(e.ShotSpeed, 1)} />
            <Row label="Accuracy" value={numText(e.Accuracy, 1)} />
          </Panel>
        )}

        <Panel title="Performance & rankings" className="wide">
          {PERF.filter((p) => !p[4] || !melee).map(([label, key, f]) => {
            const v = m[key] as number | null;
            const r = rank(w.slot, key, v);
            const rk = r ? (
              <>
                <span className="pbar" aria-hidden="true"><i style={{ width: Math.max(3, (1 - (r.pos - 1) / r.of) * 100).toFixed(0) + '%' }} /></span>
                <span className="rank" title={`Ranked among ${r.of} ${w.slot.toLowerCase()} weapons`}>#{r.pos} <small>/ {r.of}</small></span>
              </>
            ) : null;
            return <Row key={key} label={label} value={<><span>{v === null ? '—' : f(v)}</span>{rk}</>} />;
          })}
        </Panel>

        <Panel title="General information">
          <Row label="Slot" value={w.slot} />
          <Row label="Class" value={text(e.Class)} />
          <Row label="Family" value={text(e.Family)} />
          <Row label="Riven" value={/exalted/i.test(w.cls) ? <span className="muted">Not available</span> : 'Fixed range (like the old 1.2 disposition)'} />
          <Row label="Mastery rank" value={numText(e.Mastery)} />
          {melee ? null : <Row label="Silent" value={e.IsSilent === 'true' ? 'Yes' : 'No'} />}
          <Row label="Introduced" value={<>{text(e.Introduced)}{clean(e.IntroducedDate) ? <span className="muted"> ({e.IntroducedDate})</span> : null}</>} />
          <Row label="Internal name" value={text(e.InternalName)} className="mono" />
          <Row label="Wiki" value={w.wiki ? <a className="wiki-link" href={w.wiki} target="_blank" rel="noopener noreferrer">{w.name} on WARFRAME Wiki ↗</a> : <span className="muted">—</span>} />
        </Panel>
      </div>

      <details className="how">
        <summary>How are these numbers calculated?</summary>
        <ul>
          <li><code>Crit effectiveness = 1 + crit chance × (crit multiplier − 1)</code></li>
          <li><code>Expected damage</code> uses the wiki’s average-per-shot value, which already includes multishot and crits.</li>
          <li><code>Expected DPS = expected damage × fire rate</code>; <code>Base DPS</code> removes the crit bonus.</li>
          <li><code>Sustained DPS</code> adds reload time between magazines; <code>Burst DPS</code> ignores it.</li>
          <li>Rankings compare this attack with the main attack of every {w.slot.toLowerCase()} weapon. Ties share a position.</li>
        </ul>
      </details>
    </div>
  );
}
