import type { MarginalEstimate } from '../engines/marginal';

export function fmtGainValue(gain: number) {
  return Math.abs(gain) >= 1000 ? (gain / 1000).toFixed(1) + 'k' : gain.toFixed(1);
}
export function fmtGainCi(ci: number | null) {
  if (ci == null || !Number.isFinite(ci)) return '';
  if (ci < 0.05) return '<0.1';
  return ci >= 1000 ? (ci / 1000).toFixed(1) + 'k' : ci.toFixed(1);
}

/* Simulated paired marginal label shared by the build slots and the Riven compare page. */
export function MarginalPct({ est, horizon, running, noun = 'slot' }: { est?: MarginalEstimate; horizon: number; running: boolean; noun?: string }) {
  if (!est) return null;
  const ciText = fmtGainCi(est.ci);
  const ciTitle = ciText ? `±${ciText}` : 'not estimable yet';
  const title = est.gain == null
    ? `Simulated paired marginal could not be estimated: no paired run killed on both sides (${est.valid}/${est.runs} valid) at a ${horizon} s horizon with 5 warm-up kills.`
    : `Simulated paired marginal with the same shot-by-shot fightSim engine that chooses the build. This ${noun} changes kill-speed (effective DPS vs the same enemy) by ${est.gain >= 0 ? '+' : ''}${fmtGainValue(est.gain)}% relative to the same build without it (kill-speed ratio ${(1 + est.gain / 100).toFixed(2)}x). Computed run by run as T_without / T_with - 1 over ${est.runs} common-seed paired runs (${est.valid} valid; horizon ${horizon} s, 5 warm-up kills, trace off), 95% CI ${ciTitle} percentage points${est.atMax ? '; reached the 192-run cap' : est.converged ? '; confidence target reached' : ''}${running ? '; still refining' : ''}. Marginal contributions are not additive across slots and are not normalized to the unmodded weapon.`;
  const text = est.gain == null
    ? '(n/a % DPS)'
    : `(${est.gain >= 0 ? '+' : ''}${fmtGainValue(est.gain)}% DPS${ciText ? ` ±${ciText}` : ''})`;
  return <span className={`muted slot-pct${running ? ' refining' : ''}`} title={title}>{text}</span>;
}
