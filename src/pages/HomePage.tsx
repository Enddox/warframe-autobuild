import { Link } from 'react-router-dom';
import { all, bySlot, missingData } from '../lib/catalog';
import { useTitle } from '../lib/useTitle';

const LAW_CARDS = [
  ['Hick’s Law', 'hicks-law', 'Basic columns first; 11 extra stats sit behind one “Advanced” switch.'],
  ['Doherty Threshold', 'doherty-threshold', 'Search and filters update as you type, with no waiting or page reloads.'],
  ['Chunking', 'chunking', 'Weapon stats are split into small, labelled cards instead of one long list.'],
  ['Von Restorff Effect', 'von-restorff-effect', 'Incarnon weapons carry the only purple badge, so they stand out at a glance.'],
  ['Jakob’s Law', 'jakobs-law', 'Familiar patterns: sortable tables, a search box, a top navigation bar.'],
  ['Fitts’s Law', 'fittss-law', 'Buttons and options are at least 44px tall, so they are easy to hit on touch screens.'],
];

function ToolArt({ kind }: { kind: 'table' | 'detail' | 'build' }) {
  if (kind === 'table') {
    return (
      <svg viewBox="0 0 320 180" aria-hidden="true">
        <rect x="40" y="36" width="240" height="108" rx="12" fill="var(--surface)" stroke="var(--border)" />
        <rect x="40" y="36" width="240" height="26" rx="12" fill="var(--accent-strong)" opacity=".9" />
        <g fill="var(--muted)" opacity=".55">
          <rect x="56" y="76" width="70" height="8" rx="4" /><rect x="150" y="76" width="40" height="8" rx="4" /><rect x="212" y="76" width="48" height="8" rx="4" />
          <rect x="56" y="96" width="60" height="8" rx="4" /><rect x="150" y="96" width="52" height="8" rx="4" /><rect x="212" y="96" width="34" height="8" rx="4" />
          <rect x="56" y="116" width="76" height="8" rx="4" /><rect x="150" y="116" width="30" height="8" rx="4" /><rect x="212" y="116" width="52" height="8" rx="4" />
        </g>
        <circle cx="270" cy="150" r="14" fill="var(--pink)" />
      </svg>
    );
  }
  if (kind === 'detail') {
    return (
      <svg viewBox="0 0 320 180" aria-hidden="true">
        <circle cx="110" cy="90" r="52" fill="none" stroke="var(--border)" strokeWidth="14" />
        <path d="M110 38a52 52 0 0 1 49 70" fill="none" stroke="var(--teal)" strokeWidth="14" strokeLinecap="round" />
        <path d="M110 38a52 52 0 0 0-47 72" fill="none" stroke="var(--accent-strong)" strokeWidth="14" strokeLinecap="round" />
        <g fill="var(--muted)" opacity=".55">
          <rect x="190" y="58" width="92" height="9" rx="4.5" /><rect x="190" y="82" width="70" height="9" rx="4.5" /><rect x="190" y="106" width="84" height="9" rx="4.5" />
        </g>
        <path d="M170 150 190 128 210 150Z" fill="var(--yellow)" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 320 180" aria-hidden="true">
      <g fill="var(--surface)" stroke="var(--border)">
        <rect x="48" y="32" width="56" height="56" rx="12" /><rect x="132" y="32" width="56" height="56" rx="12" /><rect x="216" y="32" width="56" height="56" rx="12" />
        <rect x="48" y="104" width="56" height="44" rx="12" /><rect x="132" y="104" width="56" height="44" rx="12" />
      </g>
      <rect x="48" y="32" width="56" height="56" rx="12" fill="var(--accent-strong)" />
      <rect x="132" y="32" width="56" height="56" rx="12" fill="var(--teal)" opacity=".85" />
      <rect x="216" y="32" width="56" height="56" rx="12" fill="var(--pink)" opacity=".85" />
      <rect x="216" y="104" width="56" height="44" rx="12" fill="none" stroke="var(--muted)" strokeDasharray="5 5" />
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
  return (
    <div className="wrap">
      <section className="hero">
        <p className="eyebrow">Warframe weapon analysis</p>
        <h1>Find the best <span>weapon</span> for your build.</h1>
        <p className="lede">Compare every primary, secondary and melee weapon, dig into the full stats of any attack, and generate a recommended mod setup in seconds.</p>
        <div className="cta-row">
          <Link className="btn" to="/weapons">Browse weapons</Link>
          <Link className="btn btn-ghost" to="/build">Try the mod autobuild</Link>
        </div>
      </section>

      <section className="stats" aria-label="Dataset overview">
        <div className="stat"><strong>{bySlot.Primary.length.toLocaleString('en-US')}</strong><span>Primary weapons</span></div>
        <div className="stat"><strong>{bySlot.Secondary.length.toLocaleString('en-US')}</strong><span>Secondary weapons</span></div>
        <div className="stat"><strong>{bySlot.Melee.length.toLocaleString('en-US')}</strong><span>Melee weapons</span></div>
        <div className="stat incarnon"><strong>{incarnon.toLocaleString('en-US')}</strong><span>Incarnon weapons</span></div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Tools</h2><p>Three focused pages, one job each.</p></div>
        <div className="cards">
          <Link className="card" to="/weapons">
            <div className="art"><ToolArt kind="table" /></div>
            <div className="body">
              <h3>Weapon table</h3>
              <p>Sort and filter every weapon by damage, crit, status, fire rate and more.</p>
              <span className="more">Open the table →</span>
            </div>
          </Link>
          <Link className="card" to="/detail">
            <div className="art"><ToolArt kind="detail" /></div>
            <div className="body">
              <h3>Weapon detail</h3>
              <p>Damage types, attack modes, DPS formulas and how each weapon ranks in its slot.</p>
              <span className="more">Look up a weapon →</span>
            </div>
          </Link>
          <Link className="card" to="/build">
            <div className="art"><ToolArt kind="build" /></div>
            <div className="body">
              <h3>Mod autobuild</h3>
              <p>Pick a weapon and a goal. Get an 8-mod recommendation with a before/after comparison.</p>
              <span className="more">Generate a build →</span>
            </div>
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Designed with the Laws of UX</h2>
          <p>The interface follows well-known usability principles from <a href="https://lawsofux.com/" target="_blank" rel="noopener noreferrer">lawsofux.com</a>.</p>
        </div>
        <div className="cards">
          {LAW_CARDS.map(([title, slug, text]) => (
            <a key={slug} className="card law" href={`https://lawsofux.com/${slug}/`} target="_blank" rel="noopener noreferrer">
              <div className="body">
                <h3>{title}</h3>
                <p>{text}</p>
                <span className="more">Read the law ↗</span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
