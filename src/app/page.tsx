"use client";
import { useState } from "react";
import Gauge from "@/components/Gauge";
import { EyesTab, HeadTab, HeartTab, LiveTab, SessionTab, StrainTab } from "@/components/panels";
import Questionnaires from "@/components/Questionnaires";
import type { Row } from "@/lib/types";
import { useSession } from "@/lib/useSession";

const TABS = ["Live", "Eyes", "Head", "Heart", "Strain", "Session"] as const;
type Tab = (typeof TABS)[number];
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function Page() {
  const s = useSession(); const [tab, setTab] = useState<Tab>("Live");
  const [scores, setScores] = useState<Row[]>([]);
  const latest = (name: string) => [...scores].reverse().find(r => r.questionnaire === name);
  const cvs = latest("CVS-Q"), tlx = latest("NASA-TLX"), rula = latest("RULA");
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
          <div className="card"><h3>Questionnaire scores (latest saved)</h3>
            <table><tbody>
              <tr><td>CVS-Q</td><td>{cvs ? `${cvs.cvsq_total} / 32 (${cvs.cvs_positive ? "CVS positive" : "below cut-off"}) · ${cvs.participant}` : "--"}</td></tr>
              <tr><td>NASA-TLX</td><td>{tlx ? `${tlx.raw_tlx_0_20} / 20 · ${tlx.participant}` : "--"}</td></tr>
              <tr><td>RULA</td><td>{rula ? `${rula.rula_final} / 7 · ${rula.participant}` : "--"}</td></tr>
            </tbody></table>
          </div>
          {s.message && !busy && s.status !== "ended" && <p className="error">{s.message}</p>}
          {running && L.alerts.map(a => <p className="alert" key={a}>{a}</p>)}
        </aside>
        <section>
          <nav className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t}</button>)}</nav>
          <div className="panel">
            {tab === "Live" && <LiveTab s={s} />}{tab === "Eyes" && <EyesTab s={s} />}{tab === "Head" && <HeadTab s={s} />}
            {tab === "Heart" && <HeartTab s={s} />}{tab === "Strain" && <StrainTab s={s} />}{tab === "Session" && <SessionTab s={s} />}
            <div className="card" hidden={tab !== "Live"}><h3>Questionnaires: NASA-TLX, CVS-Q, RULA</h3><Questionnaires onRows={setScores} /></div>
          </div>
        </section>
      </div>
      <footer>Research prototype. Strain level is a relative indicator against your own baseline, not a medical measurement.</footer>
    </main>
  );
}
