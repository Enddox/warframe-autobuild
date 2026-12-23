import { useMemo, useState, type ReactNode } from 'react';
import type { fightSim } from '../../engines/fight';
import { fmtBig } from '../../lib/format';

type SimResult = ReturnType<typeof fightSim>;

const VIEWS = [
  { id: 'fight', label: 'Fight' },
  { id: 'statuses', label: 'Statuses' },
  { id: 'buffs', label: 'Buffs' },
] as const;

const STATUS_COLORS: Record<string, string> = {
  Slash: '#e05a5a', Heat: '#ff9b47', Toxin: '#7bd36b', Electricity: '#67c7ff', Gas: '#9adf8f',
  Viral: '#b996ff', Corrosive: '#d6d06a', Cold: '#8fc7e8', Magnetic: '#b58bff', Blast: '#ffb06b',
  Puncture: '#c9a66b', Impact: '#b9b9c4', Tau: '#8ee6df', Radiation: '#d7c56d',
  Gas_cloud: '#8fcf85', Blast_stack: '#ffb06b',
};
const BUFF_LABELS: Record<string, string> = {
  enS: 'Secondary Enervate', gsN: 'Galvanized Shot/Aptitude/Savvy', gdN: 'Galvanized Chamber/Hell/Diffusion',
  gcN: 'Galvanized Crosshairs/Scope', galvCdN: 'Galvanized Steel', gsDurN: 'Galvanized Elementalist',
  arcN: 'Merciless / Deadhead', flareStacks: 'Cascadia Flare', frostSet: 'Primary Frostbite/Blight',
  voltage: 'Conjunction Voltage', crux: 'Primary Crux', chipHeads: 'Chipflip Heads', chipTails: 'Chipflip Tails',
  plated: 'Plated Round',
};
const BUFF_COLORS = ['#ddc57d', '#ff7a59', '#67c7ff', '#9be37a', '#b996ff', '#ffb06b', '#8ee6df', '#e78fb3', '#c9a66b', '#a8d1ff', '#d6d06a', '#d0d0dc', '#ff6b6b'];
const SOURCE_COLORS: Record<string, string> = { direct: '#ddc57d', dot: '#ff6b6b', blast: '#ff9f43', arcane: '#67c7ff', magnetic: '#b996ff' };

function escape(v: number) { return Number.isFinite(v) ? v : 0; }

export function FightChart({ sim }: { sim: SimResult }) {
  const [view, setView] = useState<'fight' | 'statuses' | 'buffs'>('fight');
  const tr = sim.trace;
  const Wd = 720, Ht = view === 'fight' ? 340 : 280, L = 58, R = 14, Tp = 18, B = 30;
  const T = sim.T;

  const plot: any = useMemo(() => {
    if (!tr) return null;
    const { dt, N, states, dmg, status, buffSeries, reloads, killEvents } = tr;
    const X = (t: number) => L + (t / T) * (Wd - L - R);
    const markerLines = (y1: number, y2: number): ReactNode[] => [
      ...(reloads || []).map((re: any, i: number) => (
        <rect key={`r${i}`} x={Math.min(X(re.start), X(Math.min(re.end, T)))} y={y1} width={Math.max(1, Math.abs(X(Math.min(re.end, T)) - X(re.start)))} height={y2 - y1} fill="var(--gold)" opacity="0.13" />
      )),
      ...(killEvents || []).map((k: any, i: number) => (
        <g key={`k${i}`}>
          <line x1={X(k.t)} x2={X(k.t)} y1={y1} y2={y2} stroke="#ff6b6b" strokeWidth="1" strokeDasharray="3 3" opacity="0.78" />
          {i < 40 ? <text x={Math.min(Wd - R - 12, X(k.t) + 4)} y={y1 + 11} fill="#ff8c8c" fontSize="9">{i + 1}</text> : null}
        </g>
      )),
    ];
    const xTicks = (y: number): ReactNode[] => {
      const step = T <= 10 ? 1 : T <= 30 ? 5 : T <= 120 ? 15 : 60;
      const out: ReactNode[] = [];
      for (let s = 0; s <= T + 1e-9; s += step) out.push(<text key={`x${s}`} x={X(s)} y={y} textAnchor="middle" className="ax">{s}s</text>);
      return out;
    };
    const grid = (yTop: number, yBot: number, yMax: number, count = 4): ReactNode[] => {
      const out: ReactNode[] = [];
      for (let i = 0; i <= count; i++) {
        const v = yMax * i / count, y = yBot - (v / yMax) * (yBot - yTop);
        out.push(<line key={`g${i}`} x1={L} x2={Wd - R} y1={y} y2={y} className="gl" />);
        out.push(<text key={`gt${i}`} x={L - 7} y={y + 4} textAnchor="end" className="ax">{fmtBig(v)}</text>);
      }
      return out;
    };
    if (view === 'fight') {
      const yTopHp = Tp, yBotHp = 146, yTopDps = 178, yBotDps = Ht - B;
      const maxHp = Math.max(1, ...states.total || [1]);
      const Yhp = (v: number) => yBotHp - (Math.max(0, Math.min(maxHp, v)) / maxHp) * (yBotHp - yTopHp);
      // stacked layer areas: health (bottom), shield, overguard
      const area = (lower: number[], upper: number[]) => {
        const pts: string[] = [];
        for (let i = 0; i < N; i++) pts.push(`${X(i * dt).toFixed(1)},${Yhp(lower[i]).toFixed(1)}`);
        for (let i = N - 1; i >= 0; i--) pts.push(`${X(i * dt).toFixed(1)},${Yhp(upper[i]).toFixed(1)}`);
        return pts.join(' ');
      };
      const zeros = new Array(N).fill(0);
      const healthLow = zeros;
      const healthUp = states.health.map((h: number) => escape(h));
      const shieldUp = states.health.map((h: number, i: number) => h + escape(states.shield[i]));
      const totalUp = states.health.map((h: number, i: number) => h + escape(states.shield[i]) + escape(states.overguard[i]));
      // damage/s stacked buckets (adaptive)
      const bucket = Math.max(dt, T / 120);
      const nB = Math.max(1, Math.ceil(T / bucket));
      const sources = ['direct', 'dot', 'blast', 'arcane', 'magnetic'].filter((k) => (dmg[k] || []).some((v: number) => v > 0));
      const buckets = Array.from({ length: nB }, () => Object.fromEntries(sources.map((k) => [k, 0])) as Record<string, number>);
      for (const k of sources) {
        const arr = dmg[k] || zeros;
        for (let i = 0; i < N; i++) {
          const bi = Math.min(nB - 1, Math.floor((i * dt) / bucket));
          buckets[bi][k] += escape(arr[i]);
        }
      }
      const bucketDps = buckets.map((b) => Object.fromEntries(sources.map((k) => [k, b[k] / bucket])) as Record<string, number>);
      const maxDps = Math.max(1, ...bucketDps.map((b) => sources.reduce((s, k) => s + b[k], 0)));
      const Ydps = (v: number) => yBotDps - (v / maxDps) * (yBotDps - yTopDps);
      const bars: ReactNode[] = [];
      const bw = Math.max(1, (Wd - L - R) / nB);
      for (let bi = 0; bi < nB; bi++) {
        let acc = 0;
        const x = L + bi * ((Wd - L - R) / nB);
        for (const k of sources) {
          const v = bucketDps[bi][k], h = (v / maxDps) * (yBotDps - yTopDps);
          if (h > 0.2) bars.push(<rect key={`b${bi}-${k}`} x={x} y={Ydps(acc + v)} width={Math.max(1, bw - 0.5)} height={h} fill={SOURCE_COLORS[k] || '#aaa'} opacity="0.9" />);
          acc += v;
        }
      }
      return { maxHp, maxDps, sources, Yhp, Ydps, yTopHp, yBotHp, yTopDps, yBotDps, X, markerLines, xTicks, grid, area, healthLow, healthUp, shieldUp, totalUp, bars };
    }
    if (view === 'statuses') {
      const keys = Object.keys(status || {}).filter((k) => (status[k] || []).some((v: number) => v > 0));
      const yTop = Tp, yBot = Ht - B;
      const max = Math.max(1, ...keys.flatMap((k) => status[k]));
      const Y = (v: number) => yBot - (Math.max(0, v) / max) * (yBot - yTop);
      const lines = keys.map((k, idx) => {
        const arr = status[k];
        const pts: string[] = [];
        for (let i = 0; i < N; i++) { const x = X(i * dt); const y = Y(arr[i]); pts.push(`${x.toFixed(1)},${y.toFixed(1)}`); if (i < N - 1) pts.push(`${X((i + 1) * dt).toFixed(1)},${y.toFixed(1)}`); }
        return <polyline key={k} points={pts.join(' ')} fill="none" stroke={STATUS_COLORS[k] || BUFF_COLORS[idx % BUFF_COLORS.length]} strokeWidth="2" />;
      });
      return { keys, max, Y, yTop, yBot, X, markerLines, xTicks, grid, lines };
    }
    const keys = Object.keys(buffSeries || {}).filter((k) => k !== 'plated' && (buffSeries[k] || []).some((v: number) => v > 0));
    const yTop = Tp, yBot = Ht - B;
    const max = Math.max(1, ...keys.flatMap((k) => buffSeries[k]));
    const Y = (v: number) => yBot - (Math.max(0, v) / max) * (yBot - yTop);
    const lines = keys.map((k, idx) => {
      const arr = buffSeries[k];
      const pts: string[] = [];
      for (let i = 0; i < N; i++) { const x = X(i * dt); const y = Y(arr[i]); pts.push(`${x.toFixed(1)},${y.toFixed(1)}`); if (i < N - 1) pts.push(`${X((i + 1) * dt).toFixed(1)},${y.toFixed(1)}`); }
      return <polyline key={k} points={pts.join(' ')} fill="none" stroke={BUFF_COLORS[idx % BUFF_COLORS.length]} strokeWidth="2" />;
    });
    return { keys, max, Y, yTop, yBot, X, markerLines, xTicks, grid, lines };
  }, [tr, view, T]);

  if (!tr || !plot) return <p className="muted">No timeline available.</p>;
  const legend = view === 'fight'
    ? [
        { c: '#c94c4c', t: 'Health' }, { c: '#65c4ed', t: 'Shield' }, { c: '#8f8fb3', t: 'Overguard' },
        ...(plot.sources || []).map((k: string) => ({ c: SOURCE_COLORS[k] || '#aaa', t: k === 'dot' ? 'DoT ticks' : k === 'direct' ? 'Direct hits' : k === 'blast' ? 'Blast' : k === 'arcane' ? 'Empowered' : 'Magnetic break' })),
        { c: 'var(--gold)', t: 'Reload' }, { c: '#ff6b6b', t: 'Kill' },
      ]
    : (view === 'statuses' ? plot.keys.map((k: string, i: number) => ({ c: STATUS_COLORS[k] || BUFF_COLORS[i % BUFF_COLORS.length], t: k })) :
      plot.keys.map((k: string, i: number) => ({ c: BUFF_COLORS[i % BUFF_COLORS.length], t: BUFF_LABELS[k] || k })));

  return (
    <div className="fight-chart-wrap">
      <div className="chart-tabs" role="tablist" aria-label="Simulation chart view">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="tab" aria-selected={view === v.id} className={'seg' + (view === v.id ? ' active' : '')} onClick={() => setView(v.id)}>{v.label}</button>
        ))}
        <span className="muted chart-runlabel">Representative run #1 · kill markers red, reload bands gold</span>
      </div>
      <svg viewBox={`0 0 ${Wd} ${Ht}`} className="chart" role="img" aria-label={view === 'fight' ? `Enemy layers and effective damage per second over ${T} seconds` : view === 'statuses' ? `Status stacks over ${T} seconds` : `Buff stacks over ${T} seconds`}>
        {view === 'fight' ? (
          <>
            <text x={L} y={12} className="ax" fill="var(--gold)">ENEMY LAYERS (remaining HP / shield / Overguard)</text>
            {plot.grid(plot.yTopHp, plot.yBotHp, plot.maxHp)}
            <polygon points={plot.area(plot.healthLow, plot.healthUp)} fill="#c94c4c" opacity="0.78" />
            <polygon points={plot.area(plot.healthUp, plot.shieldUp)} fill="#65c4ed" opacity="0.72" />
            <polygon points={plot.area(plot.shieldUp, plot.totalUp)} fill="#8f8fb3" opacity="0.75" />
            {plot.markerLines(plot.yTopHp, Ht - B)}
            {plot.bars}
            <line x1={L} x2={Wd - R} y1={plot.yTopDps} y2={plot.yTopDps} className="gl" />
            <text x={L} y={plot.yTopDps - 6} className="ax" fill="var(--gold)">EFFECTIVE DAMAGE / SECOND</text>
            {plot.grid(plot.yTopDps, plot.yBotDps, plot.maxDps, 3)}
            {plot.xTicks(Ht - 8)}
          </>
        ) : (
          <>
            <text x={L} y={12} className="ax" fill="var(--gold)">{view === 'statuses' ? 'STATUS STACKS ON TARGET' : 'DYNAMIC BUFF STACKS ON PLAYER'}</text>
            {plot.grid(plot.yTop, plot.yBot, plot.max)}
            {plot.markerLines(plot.yTop, plot.yBot)}
            {plot.lines}
            {plot.xTicks(Ht - 8)}
          </>
        )}
      </svg>
      <p className="legend">
        {legend.map((x: { c: string; t: string }) => <span key={x.t}><i style={{ background: x.c }} />{x.t}</span>)}
      </p>
      {view !== 'fight' && !plot.keys.length ? <p className="muted" style={{ fontSize: '.88rem' }}>{view === 'statuses' ? 'No status effects were applied in this run.' : 'No stackable buffs changed in this run.'}</p> : null}
    </div>
  );
}
