"use client";
import { useState } from "react";
import { STEPS, points, type Ans } from "@/lib/questionnaires";

// side-view angle (degrees) drawn for each option
const ANGLES: Record<string, number[]> = { upper: [0, -40, 32, 68, 120], lower: [80, 30], wrist: [0, 12, 40], neck: [5, 16, 32, -25], trunk: [0, 14, 40, 75] };

function Figure({ part, deg }: { part: string; deg: number }) {
  const r = deg * Math.PI / 180, s = Math.sin(r), c = Math.cos(r);
  // fixed segment (grey), then the moving segment from its joint (coloured)
  const [fixed, x, y, ex, ey] =
    part === "upper" ? [[40, 25, 40, 75], 40, 25, 40 + 32 * s, 25 + 32 * c] :
    part === "lower" ? [[40, 10, 40, 42], 40, 42, 40 + 30 * s, 42 + 30 * c] :
    part === "wrist" ? [[5, 45, 45, 45], 45, 45, 45 + 25 * c, 45 - 25 * s] :
    part === "neck" ? [[40, 78, 40, 46], 40, 46, 40 + 24 * s, 46 - 24 * c] :
    [[40, 72, 68, 72], 40, 72, 40 + 45 * s, 72 - 45 * c];
  return (
    <svg viewBox="-5 0 100 85" width="90" height="76" aria-hidden="true">
      <line x1={fixed[0]} y1={fixed[1]} x2={fixed[2]} y2={fixed[3]} stroke="var(--muted)" strokeWidth="6" strokeLinecap="round" />
      <line x1={x} y1={y} x2={ex} y2={ey} stroke="var(--warn)" strokeWidth="6" strokeLinecap="round" />
      {(part === "neck" || part === "trunk") && <circle cx={ex + 8 * s} cy={ey - 8 * c} r="8" fill="var(--warn)" />}
      {(part === "upper" || part === "lower") && <circle cx="40" cy={part === "upper" ? 13 : 2} r="8" fill="var(--muted)" />}
    </svg>
  );
}

export default function RulaWizard({ a, set, toggle }: { a: Ans; set: (k: string, v: number) => void; toggle: (k: string, on: boolean) => void }) {
  const [i, setI] = useState(0);
  const { key, part, q } = STEPS[i];
  return (
    <>
      <p className="note">Sit as you normally work and choose the posture that matches best.</p>
      <div className="row wrap">{STEPS.map((st, n) => <button key={st.key} type="button" className={`kss ${n === i ? "on" : ""}`} title={`${st.part}: ${st.q.label}`} onClick={() => setI(n)}>{a[st.key] !== undefined && n !== i ? "✓" : n + 1}</button>)}</div>
      <h3>Step {i + 1} of {STEPS.length} · {part}</h3>
      <p>{q.label.replace(/^\d\. /, "")}</p>
      <div className="row wrap">{q.base.map(([t], n) => (
        <button key={t} type="button" className={`opt ${a[key] === n ? "primary" : "ghost"}`} aria-pressed={a[key] === n} onClick={() => set(key, n)}>
          {ANGLES[q.id] && <Figure part={q.id} deg={ANGLES[q.id][n]} />}<span>{t}</span>
        </button>))}</div>
      <div className="row wrap">{q.extra?.map(([k, t]) => <label className="note" key={k}><input type="checkbox" checked={!!a[`${key}_${k}`]} onChange={e => toggle(`${key}_${k}`, e.target.checked)} /> {t}</label>)}</div>
      <div className="row">
        <button type="button" className="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
        <button type="button" className="primary" disabled={a[key] === undefined || i === STEPS.length - 1} onClick={() => setI(i + 1)}>Save and continue</button>
      </div>
      <p className="note">Progress: {["Right arm", "Left arm", "Neck, back and legs"].map(p => `${p}: ${STEPS.filter(st => st.part === p).map(st => points(a, st.key, st.q) ?? "–").join(" ")}`).join(" | ")}</p>
    </>
  );
}
