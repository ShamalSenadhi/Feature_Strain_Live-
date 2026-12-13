"use client";
import { useState } from "react";
import Gauge from "@/components/Gauge";
import { EyesTab, HeadTab, HeartTab, LiveTab, SessionTab, StrainTab } from "@/components/panels";
import { useSession } from "@/lib/useSession";

const TABS = ["Live", "Eyes", "Head", "Heart", "Strain", "Session"] as const;
type Tab = (typeof TABS)[number];
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function Page() {
  const s = useSession(); const [tab, setTab] = useState<Tab>("Live");
  const L = s.engine.live, running = s.status === "running", busy = s.status === "loading";
  const phaseText = running ? (L.phase === "calibrating" ? `Calibrating ${Math.ceil(L.calibLeftS)} s` : L.faceDetected ? "Live" : "No face detected") : busy ? "Loading" : s.status === "ended" ? "Saved" : "Ready";
  return (
    <main>
      <header>
        <div><h1>Live strain monitor</h1><p>Blink, head pose, distance and heart-rate features computed in your browser</p></div>
        <div className="controls">
          <button className="start" disabled={running || busy} onClick={s.start}>{busy ? "Loading..." : "Start"}</button>
          <button className="end" disabled={!running} onClick={s.end}>End and save CSV</button>
        </div>
      </header>
      <div className="grid">
        <aside>
          <div className={`stage ${running ? "on" : ""}`}>
            <video ref={s.videoRef} muted playsInline /><canvas ref={s.overlayRef} />
            {!running && <div className="stageMsg">{busy ? s.message : s.status === "ended" ? "Session ended. Your CSV files were downloaded." : "Press Start to open the camera"}</div>}
            {running && <div className="timer">{mmss(L.tSec)}</div>}
          </div>
          <div className="card center"><Gauge value={L.phase === "live" ? L.strain : NaN} label="Strain level" /><span className={`pill ${running && L.faceDetected ? "good" : ""}`}>{phaseText}</span></div>
          {s.message && !busy && s.status !== "ended" && <p className="error">{s.message}</p>}
          {running && L.alerts.map(a => <p className="alert" key={a}>{a}</p>)}
        </aside>
        <section>
          <nav className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t}</button>)}</nav>
          <div className="panel">
            {tab === "Live" && <LiveTab s={s} />}{tab === "Eyes" && <EyesTab s={s} />}{tab === "Head" && <HeadTab s={s} />}
            {tab === "Heart" && <HeartTab s={s} />}{tab === "Strain" && <StrainTab s={s} />}{tab === "Session" && <SessionTab s={s} />}
          </div>
        </section>
      </div>
      <footer>Research prototype. Strain level is a relative indicator against your own baseline, not a medical measurement.</footer>
    </main>
  );
}
