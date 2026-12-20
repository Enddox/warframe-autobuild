export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

export function fmt(n: number | null | undefined, d?: number): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { maximumFractionDigits: d === undefined ? 0 : d });
}

export function pct(n: number | null | undefined, d?: number): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return fmt(n * 100, d === undefined ? 0 : d) + '%';
}

export function clean(v: unknown): string | null {
  if (v === null || v === undefined || v === '' || v === 'nil') return null;
  if (v === 'inf') return '∞';
  return String(v);
}

export function fmtBig(v: number): string {
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k';
  return Math.round(v).toString();
}

export function fmtTime(s: number | null | undefined, capped?: boolean): string {
  if (s === null || s === undefined || !Number.isFinite(s)) return '—';
  if (s >= 600 && capped) return '> 10 min';
  if (s >= 60) return (s / 60).toFixed(2) + ' min';
  return s.toFixed(2) + ' s';
}
