export const mean = (a: ArrayLike<number>): number => {
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i++) { const v = a[i]; if (Number.isFinite(v)) { s += v; n++; } }
  return n ? s / n : NaN;
};
export const std = (a: ArrayLike<number>): number => {
  const m = mean(a); let s = 0, n = 0;
  for (let i = 0; i < a.length; i++) { const v = a[i]; if (Number.isFinite(v)) { s += (v - m) ** 2; n++; } }
  return n > 1 ? Math.sqrt(s / (n - 1)) : NaN;
};
export const median = (a: ArrayLike<number>): number => {
  const b = Array.from(a).filter(Number.isFinite).sort((x, y) => x - y);
  if (!b.length) return NaN; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
};
export const percentile = (a: ArrayLike<number>, p: number): number => {
  const b = Array.from(a).filter(Number.isFinite).sort((x, y) => x - y);
  if (!b.length) return NaN; const k = (b.length - 1) * p / 100, f = Math.floor(k), c = Math.min(f + 1, b.length - 1);
  return b[f] + (b[c] - b[f]) * (k - f);
};
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
export const rmssd = (rr: number[]): number => {
  if (rr.length < 3) return NaN; let s = 0; for (let i = 1; i < rr.length; i++) s += (rr[i] - rr[i - 1]) ** 2; return Math.sqrt(s / (rr.length - 1));
};
export const pnn50 = (rr: number[]): number => {
  if (rr.length < 3) return NaN; let c = 0; for (let i = 1; i < rr.length; i++) if (Math.abs(rr[i] - rr[i - 1]) > 50) c++; return (c / (rr.length - 1)) * 100;
};
