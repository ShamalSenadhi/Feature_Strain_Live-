import { clamp, mean, median, sigmoid, std } from "./math";

// Unique-parameter strain equations (same idea as the research notebook): each equation uses parameters that do not
// appear in the other equation, every parameter is a z-score against the user's OWN baseline, and the sign says whether
// the parameter rises (+1) or falls (-1) with strain. Replace the terms with the equations exported by the research notebook
// (unique_parameter_strain_equations.json) once they are validated on desk data.
export interface Term { f: string; s: 1 | -1; label: string }
export interface Equation { name: string; terms: Term[] }

export const EQUATIONS: Equation[] = [
  { name: "E1 ocular + cardiac", terms: [
    { f: "blink_rate", s: -1, label: "low blink rate" },
    { f: "head_drift", s: +1, label: "head movement" },
    { f: "rmssd", s: -1, label: "low HRV (RMSSD)" } ] },
  { name: "E2 closure + posture", terms: [
    { f: "perclos", s: +1, label: "eyelid closure (PERCLOS)" },
    { f: "head_dev", s: +1, label: "head offset from baseline" },
    { f: "dist_dev", s: +1, label: "distance change to screen" } ] },
];
export const STRAIN_FEATURES = Array.from(new Set(EQUATIONS.flatMap(e => e.terms.map(t => t.f))));
// minimum standard deviations so that a very calm baseline does not explode the z-scores
export const FLOORS: Record<string, number> = { blink_rate: 3, perclos: 0.03, head_drift: 0.8, head_dev: 1.5, dist_dev: 0.8, rmssd: 6 };
export const MAP = { slope: 1.1, offset: 1.2 };   // level = 100 * sigmoid(slope * raw - offset): raw 0 -> ~23, raw 1 -> ~48, raw 2 -> ~73

export interface StrainResult { strain: number; eq: Record<string, number | null>; z: Record<string, number | null> }

export class StrainModel {
  private samples: Record<string, number[]> = {};
  base: Record<string, { mean: number; std: number }> | null = null;
  reset() { this.samples = {}; this.base = null; }
  addCalib(f: Record<string, number>) { for (const k of STRAIN_FEATURES) if (Number.isFinite(f[k])) (this.samples[k] ??= []).push(f[k]); }
  freeze() {
    const b: Record<string, { mean: number; std: number }> = {};
    for (const k of STRAIN_FEATURES) { const s = this.samples[k] ?? []; if (s.length >= 5) b[k] = { mean: median(s), std: Math.max(std(s) || 0, FLOORS[k] ?? 1e-3) }; }
    this.base = b;
  }
  score(f: Record<string, number>): StrainResult {
    const z: Record<string, number | null> = {}, eq: Record<string, number | null> = {};
    for (const k of STRAIN_FEATURES) { const b = this.base?.[k]; z[k] = b && Number.isFinite(f[k]) ? clamp((f[k] - b.mean) / b.std, -4, 4) : null; }
    const scores: number[] = [];
    for (const e of EQUATIONS) {
      const v = e.terms.map(t => (z[t.f] == null ? NaN : (z[t.f] as number) * t.s)).filter(Number.isFinite);
      eq[e.name] = v.length >= 2 ? mean(v) : null; if (eq[e.name] != null) scores.push(eq[e.name] as number);
    }
    const raw = scores.length ? mean(scores) : NaN;
    return { strain: Number.isFinite(raw) ? 100 * sigmoid(MAP.slope * raw - MAP.offset) : NaN, eq, z };
  }
}
