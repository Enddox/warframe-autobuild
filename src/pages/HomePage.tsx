import { Link } from 'react-router-dom';
import { all, bySlot, missingData } from '../lib/catalog';
import { useTitle } from '../lib/useTitle';

const LAW_CARDS = [
  ['Hick’s Law', 'hicks-law', 'Basic columns first; 11 extra stats sit behind one “Advanced” switch.', 'DECISION'],
  ['Doherty Threshold', 'doherty-threshold', 'Search and filters update as you type, with no waiting or page reloads.', 'FEEDBACK'],
  ['Chunking', 'chunking', 'Weapon stats are split into small, labelled cards instead of one long list.', 'STRUCTURE'],
  ['Von Restorff Effect', 'von-restorff-effect', 'Incarnon weapons carry the only red accent badge, so they stand out at a glance.', 'EMPHASIS'],
  ['Jakob’s Law', 'jakobs-law', 'Familiar patterns: sortable tables, a search box, a top navigation bar.', 'FAMILIARITY'],
  ['Fitts’s Law', 'fittss-law', 'Buttons and options stay at least 40–44px tall, so they are easy to hit on touch screens.', 'TARGETS'],
];

const GUIDE_TONES = [
  'linear-gradient(135deg, #2a1012 0%, #0d0d10 66%)',
  'linear-gradient(135deg, #0e2631 0%, #0d0d10 66%)',
  'linear-gradient(135deg, #2a2413 0%, #0d0d10 66%)',
  'linear-gradient(135deg, #2a1012 0%, #1a1626 52%, #0d0d10 100%)',
  'linear-gradient(135deg, #101d2b 0%, #0d0d10 66%)',
  'linear-gradient(135deg, #221a31 0%, #0d0d10 66%)',
];

function ToolArt({ kind }: { kind: 'table' | 'detail' | 'build' }) {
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
            <h2 id="tools-title">Tools &amp; guides</h2>
            <p>Three focused views, one job each. Open the arsenal, inspect an attack, then forge the build.</p>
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
                <p>Pick a weapon and a goal. Get an 8-mod recommendation with a before/after comparison.</p>
                <span className="btn btn-sm">Generate a build →</span>
              </div>
            </Link>
          </div>
        </div>
      </section>

      <section className="wf-section-alt" aria-labelledby="laws-title">
        <div className="wrap">
          <div className="section-head">
            <p className="eyebrow">Field notes</p>
            <h2 id="laws-title">Designed with the Laws of UX</h2>
            <p>The interface follows well-known usability principles from <a href="https://lawsofux.com/" target="_blank" rel="noopener noreferrer">lawsofux.com</a>.</p>
          </div>
          <div className="wf-guide-grid">
            {LAW_CARDS.map(([title, slug, text, tag], i) => (
              <a key={slug} className="wf-guide-card" href={`https://lawsofux.com/${slug}/`} target="_blank" rel="noopener noreferrer">
                <div className="wf-guide-media" style={{ background: GUIDE_TONES[i % GUIDE_TONES.length] }}>
                  <span className="wf-guide-num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="wf-guide-tag">{tag}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                <span className="btn btn-sm">Read the law ↗</span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
