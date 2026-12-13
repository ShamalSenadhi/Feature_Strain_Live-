import { CFG, WINDOW_COLUMNS } from "./config";
import { headPoseFromMatrix } from "./head";
import { clamp, mean, median, pnn50, percentile, rmssd, std } from "./math";
import { StrainModel, STRAIN_FEATURES } from "./strain";
import type { BlinkEvent, FaceFrame, HeadPose, Live, Row } from "./types";

const LEFT_EYE = [362, 385, 387, 263, 373, 380];   // MediaPipe face mesh, EAR order p1..p6
const RIGHT_EYE = [33, 160, 158, 133, 153, 144];

function eyeEar(f: FaceFrame, idx: number[]): number {
  const p = idx.map(i => ({ x: f.landmarks[i].x * f.width, y: f.landmarks[i].y * f.height }));
  const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  return (d(p[1], p[5]) + d(p[2], p[4])) / (2 * d(p[0], p[3]) + 1e-9);
}
const lowerBound = (a: number[], x: number) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; };
export function cleanRR(rr: number[]): number[] {
  const out: number[] = [];
  for (const v of rr) { if (v < 300 || v > 1500) continue; if (out.length && Math.abs(v - out[out.length - 1]) / out[out.length - 1] > 0.3) continue; out.push(v); }
  return out;
}
const emptyLive = (): Live => ({
  phase: "idle", faceDetected: false, tSec: 0, ear: NaN, earRef: NaN, blinkRate: NaN, blinkDur: NaN, perclos: NaN, blinkTotal: 0, longClosures: 0, yawnTotal: 0,
  pitch: NaN, yaw: NaN, roll: NaN, distCm: NaN, headDrift: NaN, headDev: NaN, distDev: NaN, hr: NaN, rmssd: NaN, sdnn: NaN,
  strain: NaN, eqScores: {}, zTerms: {}, calibLeftS: CFG.calibS, alerts: [], lastBlinkMs: NaN,
});

export interface SessionData { features1hz: Row[]; windows: Row[]; blinks: Row[]; hr: Row[]; kss: Row[]; meta: Row[] }

export class FeatureEngine {
  strain = new StrainModel();
  live: Live = emptyLive();
  recording = false; startMs = 0;
  // per-frame record (used for the 60 s analysis windows)
  fT: number[] = []; fEar: number[] = []; fPitch: number[] = []; fYaw: number[] = []; fRoll: number[] = []; fDist: number[] = []; fJaw: number[] = []; fValid: number[] = [];
  blinks: BlinkEvent[] = []; closures: { tStart: number; durMs: number; minEar: number }[] = [];
  snaps: Row[] = []; hrS: { t: number; hr: number }[] = []; rrS: { t: number; rr: number }[] = []; kssLog: { t: number; kss: number }[] = [];
  // live traces for the charts
  earTrace: number[] = []; trace10 = { pitch: [] as number[], yaw: [] as number[], roll: [] as number[], dist: [] as number[] };
  hist = { t: [] as number[], blinkRate: [] as number[], perclos: [] as number[], strain: [] as number[], hr: [] as number[], rmssd: [] as number[], headDrift: [] as number[], headDev: [] as number[], dist: [] as number[], ear: [] as number[] };
  // internal state
  private eT: number[] = []; private eV: number[] = []; private winBuf: { t: number; ear: number; low: number; dt: number }[] = [];
  private lastT = 0; private nextSnap = 1; private next10 = 0; private earRef = NaN; private baseRef = NaN;
  private closed = false; private closeT = 0; private minEar = 1; private lastBlinkStart = NaN;
  private jawStart = NaN; private yawnCounted = false; private yawnTotal = 0; private lastJaw = 0;
  private framesSec = 0; private faceSec = 0; private lastFaceT = 0;
  private baseHead: HeadPose | null = null; private calibHead = { pitch: [] as number[], yaw: [] as number[], roll: [] as number[], dist: [] as number[] };
  private frozen = false; private lowBlinkRuns = 0; private lastHrT = -1e9; private lastHr = NaN; private kss: number | null = null;
  private sm = { pitch: NaN, yaw: NaN, roll: NaN, dist: NaN };

  start(nowMs: number) {
    this.strain.reset(); this.live = emptyLive(); this.live.phase = "calibrating";
    Object.assign(this, { recording: true, startMs: nowMs, fT: [], fEar: [], fPitch: [], fYaw: [], fRoll: [], fDist: [], fJaw: [], fValid: [], blinks: [], closures: [], snaps: [], hrS: [], rrS: [], kssLog: [],
      earTrace: [], eT: [], eV: [], winBuf: [], lastT: 0, nextSnap: 1, next10: 0, earRef: NaN, baseRef: NaN, closed: false, lastBlinkStart: NaN, jawStart: NaN, yawnCounted: false, yawnTotal: 0, lastJaw: 0,
      framesSec: 0, faceSec: 0, lastFaceT: 0, baseHead: null, calibHead: { pitch: [], yaw: [], roll: [], dist: [] }, frozen: false, lowBlinkRuns: 0, kss: null, sm: { pitch: NaN, yaw: NaN, roll: NaN, dist: NaN } });
    this.trace10 = { pitch: [], yaw: [], roll: [], dist: [] };
    this.hist = { t: [], blinkRate: [], perclos: [], strain: [], hr: [], rmssd: [], headDrift: [], headDev: [], dist: [], ear: [] };
  }
  stop() { this.recording = false; this.live.phase = "idle"; }

  /** Call once per video frame. face = null when no face was detected. */
  processFrame(nowMs: number, face: FaceFrame | null) {
    if (!this.recording) return;
    const t = (nowMs - this.startMs) / 1000; const dt = clamp(t - this.lastT, 0, 0.2); this.lastT = t;
    let ear = NaN, pose: HeadPose | null = null, jaw = 0;
    if (face && face.landmarks.length >= 468) { ear = (eyeEar(face, LEFT_EYE) + eyeEar(face, RIGHT_EYE)) / 2; if (face.matrix && face.matrix.length >= 16) pose = headPoseFromMatrix(face.matrix); jaw = face.jawOpen; }
    const valid = Number.isFinite(ear) ? 1 : 0;
    this.fT.push(t); this.fEar.push(ear); this.fPitch.push(pose ? pose.pitch : NaN); this.fYaw.push(pose ? pose.yaw : NaN); this.fRoll.push(pose ? pose.roll : NaN); this.fDist.push(pose ? pose.distCm : NaN); this.fJaw.push(valid ? jaw : NaN); this.fValid.push(valid);
    this.framesSec++; this.live.faceDetected = !!valid; this.live.tSec = t;
    if (valid) {
      this.faceSec++; this.lastFaceT = t; this.live.ear = ear; this.lastJaw = jaw;
      this.earTrace.push(ear); if (this.earTrace.length > CFG.earTraceLen) this.earTrace.shift();
      this.eT.push(t); this.eV.push(ear); while (this.eT.length && this.eT[0] < t - CFG.earRefWinS) { this.eT.shift(); this.eV.shift(); }
      if (!Number.isFinite(this.earRef) && t > 3) this.updateRef();
      this.updateBlink(t, ear);
      this.winBuf.push({ t, ear, low: Number.isFinite(this.perclosRef()) && ear < CFG.perclosRel * this.perclosRef() ? 1 : 0, dt }); while (this.winBuf.length && this.winBuf[0].t < t - CFG.winS) this.winBuf.shift();
      this.updateYawn(t, jaw);
    } else { this.closed = false; this.jawStart = NaN; }
    if (pose) {
      const a = 0.25; for (const k of ["pitch", "yaw", "roll"] as const) this.sm[k] = Number.isFinite(this.sm[k]) ? this.sm[k] + a * (pose[k] - this.sm[k]) : pose[k];
      this.sm.dist = Number.isFinite(this.sm.dist) ? this.sm.dist + a * (pose.distCm - this.sm.dist) : pose.distCm;
      Object.assign(this.live, { pitch: this.sm.pitch, yaw: this.sm.yaw, roll: this.sm.roll, distCm: this.sm.dist });
      if (t >= this.next10) {
        this.next10 = t + 0.1; const tr = this.trace10; tr.pitch.push(pose.pitch); tr.yaw.push(pose.yaw); tr.roll.push(pose.roll); tr.dist.push(pose.distCm);
        if (tr.pitch.length > CFG.trace10Len) for (const k of ["pitch", "yaw", "roll", "dist"] as const) tr[k].shift();
        if (!this.frozen) { const c = this.calibHead; c.pitch.push(pose.pitch); c.yaw.push(pose.yaw); c.roll.push(pose.roll); c.dist.push(pose.distCm); }
      }
    }
    while (t >= this.nextSnap) { this.snapshot(this.nextSnap); this.nextSnap += 1; }
  }

  // PERCLOS is measured against the user's calibrated open-eye level (after calibration), so slow narrowing of the eyes is not hidden by the adaptive reference.
  private perclosRef() { return Number.isFinite(this.baseRef) ? this.baseRef : this.earRef; }

  private updateRef() { const r = percentile(this.eV, 80); if (Number.isFinite(r) && r > 0.05) this.earRef = r; this.live.earRef = this.earRef; }

  private updateBlink(t: number, ear: number) {
    if (!Number.isFinite(this.earRef)) return;
    if (!this.closed) { if (ear < CFG.closedRel * this.earRef) { this.closed = true; this.closeT = t; this.minEar = ear; } return; }
    this.minEar = Math.min(this.minEar, ear);
    if (ear > CFG.reopenRel * this.earRef) {
      this.closed = false; const durMs = (t - this.closeT) * 1000;
      if (durMs >= CFG.minBlinkMs && durMs <= CFG.maxBlinkMs) {
        const ibi = Number.isFinite(this.lastBlinkStart) ? this.closeT - this.lastBlinkStart : null; this.lastBlinkStart = this.closeT;
        this.blinks.push({ tStart: this.closeT, durMs, minEar: this.minEar, ibiS: ibi }); this.live.lastBlinkMs = durMs;
      } else if (durMs > CFG.maxBlinkMs) this.closures.push({ tStart: this.closeT, durMs, minEar: this.minEar });
    }
  }

  private updateYawn(t: number, jaw: number) {
    if (jaw > CFG.yawnJaw) {
      if (!Number.isFinite(this.jawStart)) { this.jawStart = t; this.yawnCounted = false; }
      else if (!this.yawnCounted && (t - this.jawStart) * 1000 >= CFG.yawnMinMs) { this.yawnCounted = true; this.yawnTotal++; }
    } else { this.jawStart = NaN; this.yawnCounted = false; }
  }

  private snapshot(t: number) {
    this.updateRef();
    const w = Math.min(CFG.winS, Math.max(5, t)); const L = this.live;
    const bl: BlinkEvent[] = []; for (let i = this.blinks.length - 1; i >= 0 && this.blinks[i].tStart >= t - w; i--) bl.push(this.blinks[i]);
    const blinkRate = Number.isFinite(this.earRef) ? bl.length * 60 / w : NaN;
    const blinkDur = bl.length ? mean(bl.map(b => b.durMs)) : NaN;
    let sDt = 0, sLow = 0; for (const x of this.winBuf) { sDt += x.dt; sLow += x.low * x.dt; }
    const perclos = sDt > 2 && Number.isFinite(this.perclosRef()) ? sLow / sDt : NaN; const earMean = mean(this.winBuf.map(x => x.ear));
    const n = Math.min(this.trace10.pitch.length, w * 10); const tail = (a: number[]) => a.slice(a.length - n);
    const hp = tail(this.trace10.pitch), hy = tail(this.trace10.yaw), hr_ = tail(this.trace10.roll), hd = tail(this.trace10.dist);
    const headDrift = n > 20 ? std(hp) + std(hy) + std(hr_) : NaN;
    const b = this.baseHead; const headDev = b && n > 20 ? Math.abs(mean(hp) - b.pitch) + Math.abs(mean(hy) - b.yaw) + Math.abs(mean(hr_) - b.roll) : NaN;
    const distDev = b && n > 20 ? Math.abs(mean(hd) - b.distCm) : NaN;
    const hrNow = t - this.lastHrT < 10 ? this.lastHr : NaN;
    const rr = cleanRR(this.rrS.filter(x => x.t >= t - 60).map(x => x.rr)); const rm = rr.length >= 20 ? rmssd(rr) : NaN; const sd = rr.length >= 20 ? std(rr) : NaN;
    const feats = { blink_rate: blinkRate, perclos, head_drift: headDrift, head_dev: headDev, dist_dev: distDev, rmssd: rm } as Record<string, number>;
    let strain = NaN; let eq: Record<string, number | null> = {}; let z: Record<string, number | null> = {};
    if (t < CFG.calibS) { L.phase = "calibrating"; L.calibLeftS = Math.max(0, CFG.calibS - t); if (t >= 15) this.strain.addCalib(feats); }
    else {
      if (!this.frozen) {
        const c = this.calibHead; if (c.pitch.length > 30) this.baseHead = { pitch: median(c.pitch), yaw: median(c.yaw), roll: median(c.roll), distCm: median(c.dist) };
        this.strain.freeze(); this.frozen = true; this.baseRef = this.earRef;
      }
      L.phase = "live"; L.calibLeftS = 0; const r = this.strain.score(feats); strain = r.strain; eq = r.eq; z = r.z;
    }
    const alerts: string[] = [];
    if (t - this.lastFaceT > 5 && t > 5) alerts.push("No face detected: check the camera and lighting.");
    this.lowBlinkRuns = L.phase === "live" && Number.isFinite(blinkRate) && blinkRate < CFG.lowBlinkRate ? this.lowBlinkRuns + 1 : 0;
    if (this.lowBlinkRuns >= 3) alerts.push("Low blink rate: look away and blink (20-20-20 rule).");
    if (Number.isFinite(strain) && strain > CFG.highStrain) alerts.push("High strain level: take a short break.");
    Object.assign(L, { blinkRate, blinkDur, perclos, blinkTotal: this.blinks.length, longClosures: this.closures.length, yawnTotal: this.yawnTotal, headDrift, headDev, distDev,
      hr: hrNow, rmssd: rm, sdnn: sd, strain, eqScores: eq, zTerms: z, alerts, earRef: this.earRef });
    const h = this.hist; h.t.push(t); h.blinkRate.push(blinkRate); h.perclos.push(perclos); h.strain.push(strain); h.hr.push(hrNow); h.rmssd.push(rm); h.headDrift.push(headDrift); h.headDev.push(headDev); h.dist.push(L.distCm); h.ear.push(earMean);
    if (h.t.length > 1800) for (const k of Object.keys(h) as (keyof typeof h)[]) h[k].shift();
    const row: Row = {
      t_s: t, face_pct: this.framesSec ? (this.faceSec / this.framesSec) * 100 : 0, ear: L.ear, ear_ref: this.earRef, ear_mean_30s: earMean, blink_count: this.blinks.length, blink_rate_30s: blinkRate, blink_dur_ms_30s: blinkDur,
      perclos_30s: perclos, long_closures: this.closures.length, yawn_count: this.yawnTotal, jaw_open: this.lastJaw, pitch: L.pitch, yaw: L.yaw, roll: L.roll, face_dist_cm: L.distCm,
      head_drift_30s: headDrift, head_dev: headDev, dist_dev: distDev, hr_bpm: hrNow, rmssd_60s: rm, sdnn_60s: sd, strain_level: strain, phase: L.phase, kss: this.kss,
    };
    for (const k of STRAIN_FEATURES) row["z_" + k] = z[k] ?? null;
    for (const [k, v] of Object.entries(eq)) row["eq_" + k.split(" ")[0]] = v;
    this.snaps.push(row); this.framesSec = 0; this.faceSec = 0;
  }

  addHeart(nowMs: number, hr: number, rrMs: number[]) {
    const t = (nowMs - this.startMs) / 1000; this.lastHr = hr; this.lastHrT = t; this.live.hr = hr;
    if (!this.recording) return; this.hrS.push({ t, hr }); for (const r of rrMs) this.rrS.push({ t, rr: r });
  }
  setKss(nowMs: number, kss: number) { this.kss = kss; if (this.recording) this.kssLog.push({ t: (nowMs - this.startMs) / 1000, kss }); }
  getKss() { return this.kss; }

  /** Builds the 60 s windows (same columns as the research notebook) and all CSV tables. */
  finalize(meta: Record<string, string | number>): SessionData {
    const dur = this.fT.length ? this.fT[this.fT.length - 1] : 0; const windows = this.buildWindows(dur);
    const blinks: Row[] = [
      ...this.blinks.map(b => ({ type: "blink", t_start_s: b.tStart, dur_ms: b.durMs, min_ear: b.minEar, ibi_s: b.ibiS })),
      ...this.closures.map(c => ({ type: "long_closure", t_start_s: c.tStart, dur_ms: c.durMs, min_ear: c.minEar, ibi_s: null })),
    ].sort((a, b) => (a.t_start_s as number) - (b.t_start_s as number));
    const hr: Row[] = this.hrS.map(x => ({ t_s: x.t, hr_bpm: x.hr, rr_ms: null }));
    for (const r of this.rrS) hr.push({ t_s: r.t, hr_bpm: null, rr_ms: r.rr }); hr.sort((a, b) => (a.t_s as number) - (b.t_s as number));
    return { features1hz: this.snaps, windows, blinks, hr, kss: this.kssLog.map(k => ({ t_s: k.t, kss: k.kss })),
      meta: [...Object.entries(meta).map(([key, value]) => ({ key, value })), { key: "duration_s", value: dur }, { key: "calibration_s", value: CFG.calibS }, { key: "baseline_note", value: "z-scores use the first calibration seconds of this session" }] };
  }

  private buildWindows(dur: number): Row[] {
    const rows: Row[] = []; const baseEnd = Math.min(CFG.baseS, Math.max(20, dur * 0.3));
    const bi = lowerBound(this.fT, baseEnd); const sel = (a: number[]) => a.slice(0, bi).filter(Number.isFinite);
    const base = { p: median(sel(this.fPitch)), y: median(sel(this.fYaw)), r: median(sel(this.fRoll)) };
    const rrAll = this.rrS;
    for (let t0 = 0; t0 + CFG.recordWinS <= dur + 1; t0 += CFG.recordStepS) {
      const a = lowerBound(this.fT, t0), b = lowerBound(this.fT, t0 + CFG.recordWinS); const row: Row = { t0 };
      const tot = b - a; let vc = 0; for (let i = a; i < b; i++) vc += this.fValid[i];
      const cov = tot ? vc / tot : 0; row.coverage = cov;
      if (cov < 0.6) { rows.push(row); continue; }
      const ref = this.earRef; const bl = this.blinks.filter(x => x.tStart >= t0 && x.tStart < t0 + CFG.recordWinS);
      row.blink_rate = Number.isFinite(ref) ? bl.length * 60 / (CFG.recordWinS * cov) : null; row.blink_dur = bl.length ? mean(bl.map(x => x.durMs)) : null;
      const ear = this.fEar.slice(a, b).filter(Number.isFinite); row.ear_mean = mean(ear);
      const pref = this.perclosRef(); row.perclos = Number.isFinite(pref) ? ear.filter(e => e < CFG.perclosRel * pref).length / ear.length : null;
      const ibi = bl.map(x => x.ibiS).filter((x): x is number => x != null); row.blink_ibi_cv = ibi.length >= 3 && mean(ibi) > 0 ? std(ibi) / mean(ibi) : null;
      row.yawn_frac = this.fJaw.slice(a, b).filter(Number.isFinite).filter(j => j > CFG.yawnJaw).length / ear.length;
      const P = this.fPitch.slice(a, b).filter(Number.isFinite), Y = this.fYaw.slice(a, b).filter(Number.isFinite), R = this.fRoll.slice(a, b).filter(Number.isFinite), D = this.fDist.slice(a, b).filter(Number.isFinite);
      if (P.length > 10) { row.hpfl_drift = std(P) + std(Y) + std(R); row.hpfl_dev = Math.abs(mean(P) - base.p) + Math.abs(mean(Y) - base.y) + Math.abs(mean(R) - base.r); row.hpfl_dist = mean(D); }
      const hrw = this.hrS.filter(x => x.t >= t0 && x.t < t0 + CFG.recordWinS).map(x => x.hr);
      if (hrw.length >= 5) { row.hr_mean = mean(hrw); row.hr_std = std(hrw); }
      const rr = cleanRR(rrAll.filter(x => x.t >= t0 && x.t < t0 + CFG.recordWinS).map(x => x.rr));
      if (rr.length >= 20) { row.rmssd = rmssd(rr); row.sdnn = std(rr); row.pnn50 = pnn50(rr); row.ibi_mean = mean(rr); }
      const k = this.kssLog.filter(x => x.t <= t0 + CFG.recordWinS); row.kss = k.length ? k[k.length - 1].kss : null;
      rows.push(row);
    }
    return rows;
  }
}
export { WINDOW_COLUMNS };
