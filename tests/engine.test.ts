import assert from "node:assert/strict";
import { FeatureEngine } from "../src/lib/engine";
import { headPoseFromMatrix, matrixFromPose } from "../src/lib/head";
import { parseHeartRate } from "../src/lib/ble";
import { toCsv } from "../src/lib/csv";
import { CFG, WINDOW_COLUMNS } from "../src/lib/config";
import type { FaceFrame } from "../src/lib/types";

// ---- 1. head pose round trip and semantics
for (const [p, y, r] of [[0, 0, 0], [15, 0, 0], [-10, 20, 0], [5, -25, 8], [20, 30, -12]]) {
  const h = headPoseFromMatrix(matrixFromPose(p, y, r, -55));
  assert.ok(Math.abs(h.pitch - p) < 1e-6 && Math.abs(h.yaw - y) < 1e-6 && Math.abs(h.roll - r) < 1e-6, `pose ${p},${y},${r} -> ${h.pitch},${h.yaw},${h.roll}`);
  assert.ok(Math.abs(h.distCm - 55) < 1e-6);
}
{ // semantics: face forward vector for +yaw points to image right (+x), for +pitch points down (-y)
  const m = matrixFromPose(0, 30, 0); assert.ok(m[8] > 0.4, "yaw+ -> forward.x > 0");
  const m2 = matrixFromPose(30, 0, 0); assert.ok(m2[9] < -0.4, "pitch+ (down) -> forward.y < 0");
  const m3 = matrixFromPose(0, 0, 20); assert.ok(m3[4] > 0.2, "roll+ (clockwise in image) -> up.x > 0");
}
console.log("head pose OK");

// ---- 2. BLE parser
{
  const dv = new DataView(new ArrayBuffer(6)); dv.setUint8(0, 0x10); dv.setUint8(1, 72); dv.setUint16(2, 820, true); dv.setUint16(4, 1024, true);
  const s = parseHeartRate(dv); assert.equal(s.hr, 72); assert.ok(Math.abs(s.rr[0] - 800.78) < 0.1 && Math.abs(s.rr[1] - 1000) < 0.1);
  const d2 = new DataView(new ArrayBuffer(3)); d2.setUint8(0, 0x01); d2.setUint16(1, 301, true); assert.equal(parseHeartRate(d2).hr, 301);
}
console.log("BLE parser OK");

// ---- 3. engine simulation (synthetic landmarks)
const W = 640, H = 480;
function face(open: number, jaw: number, pose: [number, number, number], dist: number): FaceFrame {
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const eye = (idx: number[], cx: number) => { // p1..p6 around centre cx; width 0.06*W, openness scaled
    const w = 0.03, v = 0.012 * open; lm[idx[0]] = { x: cx - w, y: 0.4 }; lm[idx[3]] = { x: cx + w, y: 0.4 };
    lm[idx[1]] = { x: cx - w / 2, y: 0.4 - v / (H / W) }; lm[idx[2]] = { x: cx + w / 2, y: 0.4 - v / (H / W) }; lm[idx[5]] = { x: cx - w / 2, y: 0.4 + v / (H / W) }; lm[idx[4]] = { x: cx + w / 2, y: 0.4 + v / (H / W) };
  };
  eye([362, 385, 387, 263, 373, 380], 0.58); eye([33, 160, 158, 133, 153, 144], 0.42);
  return { landmarks: lm, width: W, height: H, jawOpen: jaw, matrix: matrixFromPose(pose[0], pose[1], pose[2], -dist) };
}
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const eng = new FeatureEngine(); const t0 = 1000; eng.start(t0);
const FPS = 30, TOTAL = 240;
let nextBlink = 2, blinkEnd = 0, nextBeat = 0, kssSet = false;
for (let i = 0; i < TOTAL * FPS; i++) {
  const t = i / FPS; const strained = t >= CFG.calibS + 30;
  const period = strained ? 11 : 4, durS = strained ? 0.3 : 0.15;
  if (t >= nextBlink) { blinkEnd = t + durS; nextBlink = t + period + (rnd() - 0.5) * 0.4; }
  const open = t < blinkEnd ? 0.12 : (strained ? 0.5 + 0.1 * (rnd() - 0.5) : 1.0 + 0.03 * (rnd() - 0.5));
  const drift = strained ? 6 * Math.sin(t / 3) + 2 * rnd() : 0.5 * rnd(); const dist = strained ? 44 : 60;
  const noFace = t > 100 && t < 102;                                 // 2 s without a face
  eng.processFrame(t0 + t * 1000, noFace ? null : face(open, t > 150 && t < 153 ? 0.8 : 0.05, [drift * 0.5, drift, 0], dist + rnd()));
  if (t >= nextBeat) { const rr = strained ? 700 + 8 * (rnd() - 0.5) : 820 + 80 * (rnd() - 0.5); eng.addHeart(t0 + t * 1000, 60000 / rr, [rr]); nextBeat = t + rr / 1000; }
  if (!kssSet && t > 20) { eng.setKss(t0 + t * 1000, 3); kssSet = true; }
  if (Math.abs(t - 200) < 1 / FPS) eng.setKss(t0 + t * 1000, 8);
}
const snaps = eng.snaps; const calib = snaps.filter(s => (s.t_s as number) >= 40 && (s.t_s as number) < 60), strained = snaps.filter(s => (s.t_s as number) >= 150);
const m = (rows: typeof snaps, k: string) => { const v = rows.map(r => r[k] as number).filter(Number.isFinite); return v.reduce((a, b) => a + b, 0) / v.length; };
console.log(`blink rate  calm ${m(calib, "blink_rate_30s").toFixed(1)}/min vs strained ${m(strained, "blink_rate_30s").toFixed(1)}/min | PERCLOS ${m(calib, "perclos_30s").toFixed(3)} -> ${m(strained, "perclos_30s").toFixed(3)} | strain ${m(snaps.filter(s => (s.t_s as number) > 62 && (s.t_s as number) < 85), "strain_level").toFixed(0)} -> ${m(strained, "strain_level").toFixed(0)} | blinks ${eng.blinks.length}, long closures ${eng.closures.length}, yawns ${eng.live.yawnTotal}`);
assert.ok(Math.abs(m(calib, "blink_rate_30s") - 15) < 3.5, "calm blink rate near 15/min");
assert.ok(m(strained, "blink_rate_30s") < 9, "strained blink rate lower");
assert.ok(m(strained, "strain_level") > m(snaps.filter(s => (s.t_s as number) > 62 && (s.t_s as number) < 85), "strain_level") + 20, "strain rises");
assert.ok(eng.live.yawnTotal >= 1, "yawn detected");
assert.ok(m(strained, "perclos_30s") > m(calib, "perclos_30s") + 0.2, "PERCLOS rises when the eyes narrow");
assert.ok(snaps.some(s => s.phase === "calibrating") && snaps.some(s => s.phase === "live"), "phases");
assert.ok(eng.live.alerts.length >= 1, "alerts present at the end");
assert.ok(Math.abs(m(calib, "hr_bpm") - 73) < 8, "hr from BLE");

// ---- 4. CSV outputs
const data = eng.finalize({ started: "test", user_agent: "node" });
assert.equal(data.windows.length, Math.floor((TOTAL - CFG.recordWinS) / CFG.recordStepS) + 1);
const win = toCsv(data.windows, WINDOW_COLUMNS); const header = win.split("\n")[0].split(",");
assert.deepEqual(header, [...WINDOW_COLUMNS]);
const w60 = data.windows.find(w => w.t0 === 60)!, w180 = data.windows.find(w => w.t0 === 180)!;
console.log("window t0=60:", { br: w60.blink_rate, perclos: w60.perclos, drift: w60.hpfl_drift, rmssd: w60.rmssd }, "| window t0=180:", { br: w180.blink_rate, perclos: w180.perclos, drift: w180.hpfl_drift, rmssd: w180.rmssd, kss: w180.kss });
assert.ok((w180.blink_rate as number) < (w60.blink_rate as number), "window blink rate");
assert.ok((w180.hpfl_drift as number) > (w60.hpfl_drift as number), "window head drift");
assert.ok((w180.rmssd as number) < (w60.rmssd as number), "window rmssd");
assert.equal(w180.kss, 8); assert.equal(data.windows.find(w => w.t0 === 30)!.kss, 3);
const f1 = toCsv(data.features1hz); console.log("features_1hz columns:", f1.split("\n")[0]);
assert.ok(data.features1hz.length >= TOTAL - 1 && data.blinks.length > 20 && data.hr.length > 100 && data.kss.length >= 2);
console.log("rows: 1hz", data.features1hz.length, "windows", data.windows.length, "blinks", data.blinks.length, "hr/rr", data.hr.length, "kss", data.kss.length);
console.log("ALL TESTS PASSED");
