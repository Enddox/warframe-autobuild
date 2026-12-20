import type { ReactNode } from 'react';
import type { fightSim } from '../../engines/fight';
import { fmtBig } from '../../lib/format';

type SimResult = ReturnType<typeof fightSim>;

export function FightChart({ sim }: { sim: SimResult }) {
  const Wd = 640, Ht = 240, L = 54, R = 12, Tp = 14, B = 30;
  const T = sim.T;
  const raw = sim.dmgPerSec || [];
  const values = Array.from({ length: T }, (_, i) => (Number.isFinite(raw[i]) ? raw[i] : 0));
  let ymax = Math.max(...values, 1) * 1.08;
  if (!Number.isFinite(ymax) || ymax <= 0) ymax = 1;
  const X = (t: number) => L + (t / T) * (Wd - L - R);
  const Y = (v: number) => Tp + (1 - v / ymax) * (Ht - Tp - B);
  const points = values.map((v, i) => `${X(i)},${Y(v)}`);
  if (values.length) points.push(`${X(T)},${Y(values[values.length - 1])}`);

  const grid: ReactNode[] = [];
  for (let g = 0; g <= 4; g++) {
    const v = ymax * g / 4;
    grid.push(
      <g key={`g${g}`}>
        <line x1={L} x2={Wd - R} y1={Y(v)} y2={Y(v)} className="gl" />
        <text x={L - 8} y={Y(v) + 4} textAnchor="end" className="ax">{fmtBig(v)}</text>
      </g>,
    );
  }
  const step = T <= 40 ? 10 : T <= 130 ? 20 : 60;
  const xTicks: ReactNode[] = [];
  for (let s = 0; s <= T; s += step) {
    xTicks.push(<text key={`x${s}`} x={X(s)} y={Ht - 8} textAnchor="middle" className="ax">{s} s</text>);
  }
  return (
    <>
      <svg viewBox={`0 0 ${Wd} ${Ht}`} className="chart" role="img" aria-label={`Effective DPS over ${T} seconds`}>
        {grid}
        {xTicks}
        {(sim.reloadEvents || []).map((re, i) => {
          const x1 = X(re.start), x2 = X(Math.min(re.end, T));
          return <rect key={`r${i}`} x={Math.min(x1, x2)} y={Tp} width={Math.abs(x2 - x1)} height={Ht - Tp - B} className="rlb" />;
        })}
        <polyline points={points.join(' ')} className="avg" />
      </svg>
      <p className="legend">
        <span><i className="k-avg" />Effective DPS (damage/s)</span>
        <span><i className="k-rl" />Reload</span>
      </p>
    </>
  );
}
