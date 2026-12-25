import { INCARNON_DATA, WIKI_DATA } from '../data';
import type { Weapon } from '../lib/catalog';
import type { EvolutionPerk } from '../types/warframe';
import { ComboSelect, type ComboOption } from './ComboSelect';

/* Shared Incarnon Genesis evolution picker (EVO2–EVO4) used by the Mod autobuild and the Riven compare page. */
export function IncarnonPanel({ w, inc, onChange }: { w: Weapon; inc: [number, number, number]; onChange: (next: [number, number, number]) => void }) {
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
