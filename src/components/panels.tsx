"use client";
import type { ReactNode } from "react";
import Sparkline from "./Sparkline";
import { CFG } from "@/lib/config";
import { EQUATIONS, FLOORS } from "@/lib/strain";
import type { useSession } from "@/lib/useSession";

export type SessionApi = ReturnType<typeof useSession>;
const f = (v: number | null | undefined, d = 0, unit = "") => (v == null || !Number.isFinite(v) ? "--" : v.toFixed(d) + unit);
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Metric({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "good" | "warn" | "bad" }) {
  return <div className={`metric ${tone ?? ""}`}><span>{label}</span><b>{value}</b>{hint && <i>{hint}</i>}</div>;
}
function Card({ title, children }: { title: string; children: ReactNode }) { return <div className="card"><h3>{title}</h3>{children}</div>; }

export function LiveTab({ s }: { s: SessionApi }) {
  const L = s.engine.live, H = s.engine.hist;
  const br = Number.isFinite(L.blinkRate) ? (L.blinkRate < CFG.lowBlinkRate ? "bad" : L.blinkRate < 14 ? "warn" : "good") : undefined;
  const pc = Number.isFinite(L.perclos) ? (L.perclos > 0.2 ? "bad" : L.perclos > 0.1 ? "warn" : "good") : undefined;
  return (
    <>
      <div className="metrics">
        <Metric label="Blink rate" value={f(L.blinkRate, 0, " /min")} hint="screen work often 3-7; normal 15-20" tone={br} />
        <Metric label="PERCLOS" value={Number.isFinite(L.perclos) ? f(L.perclos * 100, 0, " %") : "--"} hint="time with eyes mostly closed" tone={pc} />
        <Metric label="Eye opening (EAR)" value={f(L.ear, 2)} hint={`reference ${f(L.earRef, 2)}`} />
        <Metric label="Blinks" value={String(L.blinkTotal)} hint={`last ${f(L.lastBlinkMs, 0, " ms")}`} />
        <Metric label="Head pitch / yaw / roll" value={`${f(L.pitch, 0)} / ${f(L.yaw, 0)} / ${f(L.roll, 0)}`} hint="degrees; pitch + = down" />
        <Metric label="Head movement (30 s)" value={f(L.headDrift, 1, "°")} hint={`offset from baseline ${f(L.headDev, 1, "°")}`} />
        <Metric label="Screen distance" value={f(L.distCm, 0, " cm")} hint={`change ${f(L.distDev, 1, " cm")}`} />
        <Metric label="Heart rate" value={f(L.hr, 0, " bpm")} hint={Number.isFinite(L.rmssd) ? `RMSSD ${f(L.rmssd, 0, " ms")}` : s.hrName ? "collecting beats..." : "optional: connect in Heart tab"} />
      </div>
      <div className="two"><Sparkline title="Strain level" data={H.strain} last={f(L.strain, 0)} color="#ff9f43" min={0} max={100} lines={[{ y: CFG.highStrain, color: "#ff5b5b66" }]} />
        <Sparkline title="Blink rate (per min)" data={H.blinkRate} last={f(L.blinkRate, 0)} lines={[{ y: CFG.lowBlinkRate, color: "#ff5b5b66", label: "low" }]} /></div>
    </>
  );
}

export function EyesTab({ s }: { s: SessionApi }) {
  const L = s.engine.live, E = s.engine, H = E.hist, ref = L.earRef;
  return (
    <>
      <Sparkline title="Eye opening (EAR), last 30 s" data={E.earTrace} last={f(L.ear, 2)} height={130} color="#5ac8fa"
        lines={Number.isFinite(ref) ? [{ y: ref, color: "#3ddc8488", label: "open reference" }, { y: CFG.closedRel * ref, color: "#ff5b5b99", label: "blink threshold" }, { y: CFG.perclosRel * ref, color: "#ffb02088", label: "PERCLOS threshold" }] : []} />
      <div className="two">
        <Sparkline title="Blink rate (per min, 30 s window)" data={H.blinkRate} last={f(L.blinkRate, 0)} lines={[{ y: CFG.lowBlinkRate, color: "#ff5b5b66", label: "low" }]} />
        <Sparkline title="PERCLOS (fraction of time)" data={H.perclos} last={Number.isFinite(L.perclos) ? f(L.perclos * 100, 0, " %") : "--"} color="#ffb020" min={0} />
      </div>
      <div className="metrics">
        <Metric label="Blinks" value={String(L.blinkTotal)} hint={`last duration ${f(L.lastBlinkMs, 0, " ms")}`} />
        <Metric label="Mean blink duration (30 s)" value={f(L.blinkDur, 0, " ms")} hint="longer when tired" />
        <Metric label="Long closures (>800 ms)" value={String(L.longClosures)} hint="possible micro-sleeps" tone={L.longClosures > 0 ? "warn" : undefined} />
        <Metric label="Yawns" value={String(L.yawnTotal)} hint={`jaw open > ${CFG.yawnJaw} for ${CFG.yawnMinMs / 1000} s`} />
      </div>
      <p className="note">Blinks are detected when EAR drops below {Math.round(CFG.closedRel * 100)}% of your own open-eye level for 50-800 ms. PERCLOS uses the open-eye level measured at the end of calibration.</p>
    </>
  );
}

export function HeadTab({ s }: { s: SessionApi }) {
  const L = s.engine.live, T = s.engine.trace10, H = s.engine.hist;
  return (
    <>
      <div className="two">
        <Sparkline title="Pitch (nod, down +), last 60 s" data={T.pitch} last={f(L.pitch, 0, "°")} color="#5ac8fa" />
        <Sparkline title="Yaw (turn, right of image +)" data={T.yaw} last={f(L.yaw, 0, "°")} color="#b388ff" />
        <Sparkline title="Roll (tilt, clockwise +)" data={T.roll} last={f(L.roll, 0, "°")} color="#3ddc84" />
        <Sparkline title="Distance to camera (cm)" data={T.dist} last={f(L.distCm, 0, " cm")} color="#ffb020" />
      </div>
      <div className="two"><Sparkline title="Head movement, 30 s (deg)" data={H.headDrift} last={f(L.headDrift, 1)} color="#ff9f43" min={0} /><Sparkline title="Offset from your baseline posture (deg)" data={H.headDev} last={f(L.headDev, 1)} color="#ff6b81" min={0} /></div>
      <p className="note">Angles come from MediaPipe's face transformation matrix. They are relative to the camera, so what matters is change from your calibrated baseline. {L.distDev > 5 ? "You are noticeably closer to / farther from the screen than at calibration." : ""}</p>
    </>
  );
}

export function HeartTab({ s }: { s: SessionApi }) {
  const L = s.engine.live, H = s.engine.hist;
  return (
    <>
      <Card title="Heart-rate sensor (optional)">
        {!s.bleOk ? <p className="note">Web Bluetooth is not available in this browser. Use Chrome or Edge on desktop or Android with a Bluetooth heart-rate strap (service 0x180D). A webcam alone cannot give reliable heart rate or HRV.</p> : s.hrName ? (
          <div className="row"><span className="pill good">Connected: {s.hrName}</span><button className="ghost" onClick={s.disconnectHeart}>Disconnect</button></div>
        ) : (<div className="row"><button className="primary" onClick={s.connectHeart}>Connect heart-rate sensor</button><span className="note">Chest straps work best (they send beat-to-beat intervals for HRV).</span></div>)}
      </Card>
      <div className="two">
        <Sparkline title="Heart rate (bpm)" data={H.hr} last={f(L.hr, 0)} color="#ff6b81" />
        <Sparkline title="RMSSD (ms, 60 s window)" data={H.rmssd} last={f(L.rmssd, 0)} color="#5ac8fa" min={0} />
      </div>
      <div className="metrics"><Metric label="Heart rate" value={f(L.hr, 0, " bpm")} /><Metric label="RMSSD" value={f(L.rmssd, 0, " ms")} hint="needs about 20 beats" /><Metric label="SDNN" value={f(L.sdnn, 0, " ms")} /></div>
    </>
  );
}

export function StrainTab({ s }: { s: SessionApi }) {
  const L = s.engine.live, base = s.engine.strain.base, bar = (v: number | null) => (v == null ? 0 : Math.max(-4, Math.min(4, v)) / 4);
  return (
    <>
      <Sparkline title="Strain level (0-100)" data={s.engine.hist.strain} last={f(L.strain, 0)} color="#ff9f43" height={120} min={0} max={100} lines={[{ y: CFG.highStrain, color: "#ff5b5b88", label: "high" }, { y: 35, color: "#3ddc8466", label: "low" }]} />
      {L.phase === "calibrating" && <p className="note">Calibrating your personal baseline: {f(L.calibLeftS, 0)} s left. Sit naturally and look at the screen.</p>}
      {EQUATIONS.map(e => (
        <Card key={e.name} title={`${e.name}: ${f(L.eqScores[e.name], 2)}`}>
          {e.terms.map(t => { const z = L.zTerms[t.f] ?? null, v = z == null ? null : z * t.s; return (
            <div className="term" key={t.f}><span>{t.s > 0 ? "+" : "-"} z({t.f}) <i>{t.label}</i></span>
              <div className="bar"><div className={v != null && v > 0 ? "pos" : "neg"} style={{ width: `${Math.abs(bar(v)) * 50}%`, [v != null && v > 0 ? "left" : "right"]: "50%" } as React.CSSProperties} /></div><b>{f(v, 1)}</b></div>); })}
        </Card>))}
      <Card title="Your baseline (median / spread during calibration)">
        {base ? <table><tbody>{Object.entries(base).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v.mean.toFixed(2)}</td><td>sd {v.std.toFixed(2)} (floor {FLOORS[k] ?? "-"})</td></tr>)}</tbody></table> : <p className="note">Available after calibration ({CFG.calibS} s).</p>}
      </Card>
      <p className="note">Strain level = 100 x sigmoid(1.1 x mean equation score - 1.2). Each equation uses different parameters (one per channel, none shared), oriented so that a positive score means more strain. These are literature-based starting weights; replace them with the equations validated in the research notebook.</p>
    </>
  );
}

export function SessionTab({ s }: { s: SessionApi }) {
  const E = s.engine, L = E.live;
  return (
    <>
      <div className="metrics">
        <Metric label="Status" value={s.status} /><Metric label="Duration" value={mmss(L.tSec)} /><Metric label="1 Hz rows" value={String(E.snaps.length)} /><Metric label="Blink events" value={String(E.blinks.length + E.closures.length)} />
      </div>
      <Card title="Self-reported sleepiness (KSS), optional">
        <div className="row wrap">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => <button key={n} className={`kss ${s.kss === n ? "on" : ""}`} onClick={() => s.setKss(n)}>{n}</button>)}</div>
        <p className="note">1 = extremely alert, 5 = neither alert nor sleepy, 9 = very sleepy. Each press is logged with a timestamp and written into the windows file, so your own recordings can be used as labelled data in the research notebook.</p>
      </Card>
      <Card title="Display">
        <label className="row"><input type="checkbox" checked={s.showLandmarks} onChange={e => s.setShowLandmarks(e.target.checked)} /> show face landmarks on the camera preview</label>
      </Card>
      <Card title={s.files.length ? "Saved files (also downloaded automatically)" : "Files created when you press End"}>
        {s.files.length ? s.files.map(fl => <div className="row file" key={fl.name}><code>{fl.name}</code><span>{fl.rows} rows</span><button className="ghost" onClick={() => s.downloadText(fl.name, fl.text)}>Download again</button></div>) : (
          <ul className="note">
            <li><b>features_1hz.csv</b>: one row per second with every live indicator, z-scores, equation scores and strain level.</li>
            <li><b>windows_60s.csv</b>: 60 s windows every 30 s with the same column names as the research notebook (blink_rate, perclos, hpfl_drift, rmssd, kss ...).</li>
            <li><b>blinks.csv</b>: every blink and long closure with start time, duration and depth.</li>
            <li><b>heart_rr.csv</b>, <b>kss_log.csv</b> (if a sensor / KSS was used) and <b>session_meta.csv</b>.</li>
          </ul>)}
      </Card>
      <p className="note">Privacy: video is processed in your browser and never uploaded. Only the CSV files you download are created.</p>
    </>
  );
}
