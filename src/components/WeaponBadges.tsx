import type { Weapon } from '../lib/catalog';

export function WeaponBadges({ weapon }: { weapon: Pick<Weapon, 'slot' | 'incarnon'> }) {
  return (
    <>
      <span className={`badge badge-${weapon.slot} first`}>{weapon.slot}</span>
      {weapon.incarnon ? <span className="badge badge-incarnon">Incarnon</span> : null}
    </>
  );
}
