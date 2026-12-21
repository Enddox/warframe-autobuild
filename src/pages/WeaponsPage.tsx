import type { ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SLOTS, bySlot, missingData, weaponUrl, type Weapon } from '../lib/catalog';
import { fmt, pct } from '../lib/format';
import { useTitle } from '../lib/useTitle';
import { ComboSelect } from '../components/ComboSelect';
import { Switch } from '../components/Switch';
import { SearchIcon } from '../components/ui/Icons';

type Slot = Weapon['slot'];
type ColType = 'text' | 'num';

interface Column {
  id: string;
  label: string;
  type: ColType;
  val: (w: Weapon) => string | number | null;
  f?: (v: number) => string;
  tip: string;
  adv?: boolean;
  ranged?: boolean;
  html?: (w: Weapon) => ReactNode;
}

const n = (id: string, label: string, val: (w: Weapon) => number | null, f: (v: number) => string, tip: string, extra: Partial<Column> = {}): Column => ({
  id, label, type: 'num', val, f, tip, ...extra,
});

const COLS: Column[] = [
  { id: 'name', label: 'Name', type: 'text', val: (w) => w.name, tip: 'Weapon name. Select to open its detail page.',
    html: (w) => <><Link className="wname" to={weaponUrl(w)}>{w.name}</Link>{w.incarnon ? <span className="badge badge-incarnon">Incarnon</span> : null}</> },
  { id: 'class', label: 'Class', type: 'text', val: (w) => w.cls || null, tip: 'Weapon class, such as Rifle, Shotgun or Sword.' },
  { id: 'trigger', label: 'Trigger', type: 'text', ranged: true, val: (w) => w.main.Trigger || null, tip: 'How the weapon fires: Auto, Semi, Burst, Charge, Held…' },
  n('damage', 'Damage', (w) => w.m.total, (v) => fmt(v, 1), 'Total base damage of the main attack, before critical hits.'),
  n('crit', 'Crit', (w) => w.m.cc, (v) => pct(v, 1), 'Critical chance.'),
  n('critmult', 'Crit mult.', (w) => w.m.cm, (v) => fmt(v, 2) + '×', 'Critical multiplier.'),
  n('status', 'Status', (w) => w.m.sc, (v) => pct(v, 1), 'Status chance.'),
  n('rate', 'Fire rate', (w) => w.m.rate, (v) => fmt(v, 2), 'Shots per second (attack speed for melee).'),
  n('reload', 'Reload', (w) => w.m.reload, (v) => fmt(v, 2) + 's', 'Reload time in seconds.', { ranged: true }),
  n('mastery', 'MR', (w) => (w.main.Mastery === undefined ? null : parseFloat(w.main.Mastery) || 0), (v) => fmt(v), 'Mastery Rank required.'),
  n('critEff', 'Crit effectiveness', (w) => w.m.critEff, (v) => pct(v, 0), '1 + crit chance × (crit multiplier − 1): average damage multiplier from criticals.', { adv: true }),
  n('expDmg', 'Expected dmg', (w) => w.m.expDmg, (v) => fmt(v, 0), 'Average damage per shot including multishot and criticals.', { adv: true }),
  n('baseDps', 'Base DPS', (w) => w.m.baseDps, (v) => fmt(v, 0), 'Damage per second ignoring criticals.', { adv: true }),
  n('expDps', 'Expected DPS', (w) => w.m.expDps, (v) => fmt(v, 0), 'Average damage per second including criticals.', { adv: true }),
  n('critBonus', 'Crit DPS bonus', (w) => w.m.critBonus, (v) => fmt(v, 0), 'Extra damage per second gained from criticals.', { adv: true }),
  n('procs', 'Procs / s', (w) => w.m.procs, (v) => fmt(v, 2), 'Average status procs per second.', { adv: true }),
  n('crits', 'Crits / s', (w) => w.m.crits, (v) => fmt(v, 2), 'Average critical hits per second.', { adv: true }),
  n('burst', 'Burst DPS', (w) => w.m.burst, (v) => fmt(v, 0), 'Damage per second while firing, without reloads.', { adv: true, ranged: true }),
  n('sustained', 'Sustained DPS', (w) => w.m.sustained, (v) => fmt(v, 0), 'Damage per second including reload time.', { adv: true, ranged: true }),
  n('magDmg', 'Magazine dmg', (w) => w.m.magDmg, (v) => fmt(v, 0), 'Expected damage from one full magazine.', { adv: true, ranged: true }),
  n('lifetime', 'Lifetime dmg', (w) => w.m.lifetime, (v) => fmt(v, 0), 'Expected damage from all ammunition.', { adv: true, ranged: true }),
];

function validSlot(v: string | null): Slot {
  return SLOTS.includes(v as Slot) ? (v as Slot) : 'Primary';
}

function compare(a: Weapon, b: Weapon, col: Column, dir: 'asc' | 'desc') {
  const va = col.val(a), vb = col.val(b);
  const aNull = va === null || va === undefined, bNull = vb === null || vb === undefined;
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  const r = col.type === 'num' ? Number(va) - Number(vb) : String(va).localeCompare(String(vb), 'en', { numeric: true, sensitivity: 'base' });
  return dir === 'asc' ? r : -r;
}

export function WeaponsPage() {
  useTitle('Weapon table · Warframe Autobuild');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  if (missingData()) {
    return (
      <div className="wrap">
        <div className="empty" role="alert">
          <h2>Weapon data not found</h2>
          <p>Make sure the dataset sits next to the app.</p>
        </div>
      </div>
    );
  }

  const slot = validSlot(params.get('slot'));
  const q = params.get('q') || '';
  const classes = Array.from(new Set(bySlot[slot].map((w) => w.cls).filter(Boolean))).sort();
  const rawCls = params.get('class') || '';
  const cls = classes.includes(rawCls) ? rawCls : '';
  const inc = params.get('incarnon') === '1';
  const adv = params.get('advanced') === '1';
  let sort = params.get('sort') || 'name';
  let dir: 'asc' | 'desc' = params.get('dir') === 'desc' ? 'desc' : 'asc';
  const melee = slot === 'Melee';

  const cols = COLS.filter((c) => (!c.adv || adv) && (!c.ranged || !melee)).map((c) => c.id === 'rate' ? { ...c, label: melee ? 'Attack speed' : 'Fire rate' } : c);
  const sortCol = cols.find((c) => c.id === sort);
  if (!sortCol) { sort = 'name'; dir = 'asc'; }
  const effectiveCol = cols.find((c) => c.id === sort) || cols[0];

  const rows = bySlot[slot]
    .filter((w) => (!inc || w.incarnon) && (!cls || w.cls === cls) && (!q.trim() || w.name.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => compare(a, b, effectiveCol, dir));

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    });
    setParams(next, { replace: true });
  }

  function setSlot(next: Slot) {
    if (next === slot) return;
    const p = new URLSearchParams(params);
    p.set('slot', next);
    p.delete('class');
    setParams(p, { replace: true });
  }

  function sortBy(col: Column) {
    if (sort === col.id) update({ sort: col.id, dir: dir === 'asc' ? 'desc' : 'asc' });
    else update({ sort: col.id, dir: 'desc' });
  }

  function resetFilters() {
    const next = new URLSearchParams(params);
    ['q', 'class', 'incarnon'].forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  }

  return (
    <div className="wrap">
      <section className="page-head">
        <p className="eyebrow">Weapons</p>
        <h1>Weapon table</h1>
        <p className="lede">Every weapon at a glance. Select a column to sort, or open a weapon for the full breakdown.</p>
      </section>

      <div className="toolbar">
        <div className="toolbar-row">
          <div className="segmented" id="slotSeg" role="group" aria-label="Weapon slot">
            {SLOTS.map((s) => (
              <button key={s} type="button" className="seg" data-slot={s} aria-pressed={s === slot} onClick={() => setSlot(s)}>
                {s} <span className="count">{bySlot[s].length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="toolbar-row">
          <div className="field search-field" style={{ flex: '1 1 280px', maxWidth: 460 }}>
            <SearchIcon width={20} height={20} />
            <label className="sr-only" htmlFor="q">Search weapons by name</label>
            <input
              className="input"
              id="q"
              type="search"
              placeholder="Search by name…"
              autoComplete="off"
              value={q}
              onChange={(ev) => update({ q: ev.target.value })}
            />
            {q ? (
              <button type="button" className="clear-btn" aria-label="Clear search" onClick={() => { update({ q: null }); document.getElementById('q')?.focus(); }}>×</button>
            ) : null}
          </div>
          <ComboSelect
            id="classSel"
            label="Weapon class"
            value={cls}
            options={[{ value: '', label: 'All classes' }, ...classes.map((c) => ({ value: c, label: c }))]}
            itemNoun="classes"
            clearable={false}
            className="combo-class"
            onChange={(v) => update({ class: v || null })}
          />
          <Switch id="incSwitch" checked={inc} onChange={(checked) => update({ incarnon: checked ? '1' : null })}>Incarnon only</Switch>
          <Switch id="advSwitch" checked={adv} onChange={(checked) => update({ advanced: checked ? '1' : null })}>Advanced stats</Switch>
        </div>
      </div>

      <p className="summary" id="summary" role="status" aria-live="polite">
        Showing {rows.length} of {bySlot[slot].length} {slot.toLowerCase()} weapons{inc ? ' (Incarnon only)' : ''}.
      </p>

      {rows.length > 0 ? (
        <div className="table-card" id="tableCard">
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Weapon table, scrollable">
            <table className="data">
              <thead>
                <tr>
                  {cols.map((c) => {
                    const sorted = c.id === sort ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
                    return (
                      <th key={c.id} scope="col" className={c.type === 'num' ? 'num' : ''} data-id={c.id} aria-sort={sorted} title={c.tip}>
                        <button type="button" className="th-btn" onClick={() => sortBy(c)}>
                          {c.label}<span className="sort-ind" aria-hidden="true" />
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => (
                  <tr key={w.key} data-key={w.key} onClick={(ev) => {
                    if ((ev.target as HTMLElement).closest('a')) return;
                    navigate(weaponUrl(w));
                  }}>
                    {cols.map((c) => {
                      const v = c.val(w);
                      const cell = c.html ? c.html(w) : v === null || v === undefined ? <span className="muted">—</span> : c.type === 'num' ? c.f!(Number(v)) : String(v);
                      return <td key={c.id} className={c.type === 'num' ? 'num' : ''}>{cell}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="empty" id="empty">
          <h2>No weapons match your filters</h2>
          <p>Try a different name or clear the filters.</p>
          <button className="btn btn-sm" id="resetFilters" type="button" onClick={resetFilters}>Reset filters</button>
        </div>
      )}
    </div>
  );
}
