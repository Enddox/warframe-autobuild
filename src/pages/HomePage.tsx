import { Link } from 'react-router-dom';
import { all, bySlot, missingData } from '../lib/catalog';
import { useTitle } from '../lib/useTitle';

function ToolArt({ kind }: { kind: 'table' | 'detail' | 'build' | 'compare' }) {
  if (kind === 'compare') {
    return (
      <svg viewBox="0 0 320 180" aria-hidden="true">
        <rect x="30" y="34" width="116" height="112" rx="0" fill="var(--surface)" stroke="var(--border)" />
        <rect x="174" y="34" width="116" height="112" rx="0" fill="var(--surface)" stroke="var(--border)" />
        <rect x="30" y="34" width="116" height="9" rx="0" fill="var(--red)" />
        <rect x="174" y="34" width="116" height="9" rx="0" fill="var(--cyan)" />
        <g fill="var(--gold)" opacity=".58">
          <rect x="46" y="60" width="80" height="8" rx="0" /><rect x="46" y="78" width="60" height="8" rx="0" /><rect x="46" y="96" width="72" height="8" rx="0" />
          <rect x="190" y="60" width="80" height="8" rx="0" /><rect x="190" y="78" width="54" height="8" rx="0" /><rect x="190" y="96" width="70" height="8" rx="0" />
        </g>
        <circle cx="160" cy="90" r="19" fill="var(--red)" />
        <path d="M151 84h18M151 96h18" stroke="#09090b" strokeWidth="3" />
        <rect x="46" y="120" width="52" height="14" rx="0" fill="var(--red)" opacity=".85" />
        <rect x="190" y="120" width="52" height="14" rx="0" fill="var(--cyan)" opacity=".75" />
      </svg>
    );
  }
  if (kind === 'table') {
    return (
      <svg viewBox="0 0 320 180" aria-hidden="true">
        <rect x="40" y="36" width="240" height="108" rx="0" fill="var(--surface)" stroke="var(--border)" />
        <rect x="40" y="36" width="240" height="26" rx="0" fill="var(--red)" opacity=".92" />
        <g fill="var(--gold)" opacity=".55">
          <rect x="56" y="76" width="70" height="8" rx="0" /><rect x="150" y="76" width="40" height="8" rx="0" /><rect x="212" y="76" width="48" height="8" rx="0" />
          <rect x="56" y="96" width="60" height="8" rx="0" /><rect x="150" y="96" width="52" height="8" rx="0" /><rect x="212" y="96" width="34" height="8" rx="0" />
          <rect x="56" y="116" width="76" height="8" rx="0" /><rect x="150" y="116" width="30" height="8" rx="0" /><rect x="212" y="116" width="52" height="8" rx="0" />
        </g>
        <circle cx="270" cy="150" r="14" fill="var(--cyan)" />
      </svg>
    );
  }
  if (kind === 'detail') {
    return (
      <svg viewBox="0 0 320 180" aria-hidden="true">
        <circle cx="110" cy="90" r="52" fill="none" stroke="var(--border)" strokeWidth="14" />
        <path d="M110 38a52 52 0 0 1 49 70" fill="none" stroke="var(--cyan)" strokeWidth="14" strokeLinecap="butt" />
        <path d="M110 38a52 52 0 0 0-47 72" fill="none" stroke="var(--red)" strokeWidth="14" strokeLinecap="butt" />
        <g fill="var(--gold)" opacity=".6">
          <rect x="190" y="58" width="92" height="9" rx="0" /><rect x="190" y="82" width="70" height="9" rx="0" /><rect x="190" y="106" width="84" height="9" rx="0" />
        </g>
        <path d="M170 150 190 128 210 150Z" fill="var(--gold)" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 320 180" aria-hidden="true">
      <g fill="var(--surface)" stroke="var(--border)">
        <rect x="48" y="32" width="56" height="56" rx="0" /><rect x="132" y="32" width="56" height="56" rx="0" /><rect x="216" y="32" width="56" height="56" rx="0" />
        <rect x="48" y="104" width="56" height="44" rx="0" /><rect x="132" y="104" width="56" height="44" rx="0" />
      </g>
      <rect x="48" y="32" width="56" height="56" rx="0" fill="var(--red)" />
      <rect x="132" y="32" width="56" height="56" rx="0" fill="var(--cyan)" opacity=".85" />
      <rect x="216" y="32" width="56" height="56" rx="0" fill="var(--gold)" opacity=".85" />
      <rect x="216" y="104" width="56" height="44" rx="0" fill="none" stroke="var(--gold)" strokeDasharray="5 5" />
    </svg>
  );
}

export function HomePage() {
  useTitle('Warframe Autobuild · Weapon stats and mod builds');
  if (missingData()) {
    return (
      <div className="wrap">
        <div className="empty" role="alert">
          <h2>Weapon data not found</h2>
          <p>The dataset could not be loaded.</p>
        </div>
      </div>
    );
  }
  const incarnon = all.filter((w) => w.incarnon).length;
  const total = bySlot.Primary.length + bySlot.Secondary.length + bySlot.Melee.length;

  return (
    <div className="home">
      <section className="wf-hero" aria-labelledby="home-title">
        <div className="wf-hero-bg" aria-hidden="true" />
        <div className="wf-hero-inner">
          <h1 className="wf-hero-lockup" id="home-title" aria-label="Warframe Autobuild">
            <img className="wf-hero-logo" src="/images/logo-nav.png" width={449} height={68} alt="Warframe" />
            <span className="wf-hero-submark">Autobuild</span>
          </h1>
          <div className="wf-masthead-subtitle">Weapon analysis · Mod autobuild · Live wiki data</div>
          <div className="wf-hero-buttons">
            <Link className="btn" to="/weapons">Browse weapons</Link>
            <Link className="btn btn-ghost" to="/build">Try the autobuild</Link>
          </div>
          <p className="wf-hero-meta">{total} weapons · {incarnon} Incarnon · Loadout intelligence for every Tenno</p>
        </div>
      </section>

      <section className="wf-section" aria-labelledby="dataset-title">
        <div className="wrap">
          <div className="section-head">
            <p className="eyebrow">Arsenal database</p>
            <h2 id="dataset-title">Weapon dataset</h2>
            <p>Every primary, secondary and melee weapon from the WARFRAME Wiki, ready for comparison and mod optimisation.</p>
          </div>
          <div className="stats">
            <div className="stat"><strong>{bySlot.Primary.length.toLocaleString('en-US')}</strong><span>Primary weapons</span></div>
            <div className="stat"><strong>{bySlot.Secondary.length.toLocaleString('en-US')}</strong><span>Secondary weapons</span></div>
            <div className="stat"><strong>{bySlot.Melee.length.toLocaleString('en-US')}</strong><span>Melee weapons</span></div>
            <div className="stat incarnon"><strong>{incarnon.toLocaleString('en-US')}</strong><span>Incarnon weapons</span></div>
          </div>
        </div>
      </section>

      <section className="wf-section" aria-labelledby="tools-title">
        <div className="wrap">
          <div className="section-head">
            <p className="eyebrow">Field toolkit</p>
            <h2 id="tools-title">Arsenal tools</h2>
            <p>Four focused views, one job each. Open the arsenal, inspect an attack, forge the build, or settle which of two Rivens is stronger.</p>
          </div>
          <div className="wf-card-grid">
            <Link className="wf-card" to="/weapons">
              <div className="wf-card-media"><ToolArt kind="table" /></div>
              <div className="wf-card-body">
                <h3>Weapon Table</h3>
                <p>Sort and filter every weapon by damage, crit, status, fire rate and more.</p>
                <span className="btn btn-sm">Open the table →</span>
              </div>
            </Link>
            <Link className="wf-card" to="/detail">
              <div className="wf-card-media"><ToolArt kind="detail" /></div>
              <div className="wf-card-body">
                <h3>Weapon Detail</h3>
                <p>Damage types, attack modes, DPS formulas and how each weapon ranks in its slot.</p>
                <span className="btn btn-sm">Look up a weapon →</span>
              </div>
            </Link>
            <Link className="wf-card" to="/build">
              <div className="wf-card-media"><ToolArt kind="build" /></div>
              <div className="wf-card-body">
                <h3>Mod Autobuild</h3>
                <p>Pick a weapon. Get an 8-mod recommendation with a before/after comparison.</p>
                <span className="btn btn-sm">Generate a build →</span>
              </div>
            </Link>
            <Link className="wf-card" to="/riven-compare">
              <div className="wf-card-media"><ToolArt kind="compare" /></div>
              <div className="wf-card-body">
                <h3>Riven Compare</h3>
                <p>Enter two Rivens for one weapon and see which one raises effective DPS more.</p>
                <span className="btn btn-sm">Compare Rivens →</span>
              </div>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
