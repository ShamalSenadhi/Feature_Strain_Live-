"use client";
import { useEffect, useState } from "react";
import { CVSQ, TLX, scoreCvsq, scoreRula, scoreTlx, type Ans } from "@/lib/questionnaires";
import { downloadText, toCsv } from "@/lib/csv";
import RulaWizard from "./RulaWizard";
import type { Row } from "@/lib/types";

const FORMS = { "NASA-TLX": scoreTlx, "CVS-Q": scoreCvsq, RULA: scoreRula };
type Name = keyof typeof FORMS;
const KEY = "survey_scores";
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

function Pick({ a, set, k, label, opts }: { a: Ans; set: (k: string, v: number) => void; k: string; label: string; opts: [string, number][] }) {
  return (<div className="q"><span>{label}</span>
    <div className="row wrap">{opts.map(([t, v]) => <button key={t} type="button" aria-pressed={a[k] === v} className={a[k] === v ? "primary" : "ghost"} onClick={() => set(k, v)}>{t}</button>)}</div>
  </div>);
}

export default function Questionnaires({ onRows }: { onRows: (r: Row[]) => void }) {
  const [name, setName] = useState<Name>("NASA-TLX");
  const [pid, setPid] = useState(""), [when, setWhen] = useState("pre");
  const [all, setAll] = useState<Record<Name, Ans>>({ "NASA-TLX": {}, "CVS-Q": {}, RULA: {} });
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => { try { setRows(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch {} }, []);
  useEffect(() => { onRows(rows); }, [rows, onRows]);
  const keep = (r: Row[]) => { setRows(r); try { localStorage.setItem(KEY, JSON.stringify(r)); } catch {} };
  const a = all[name], score = FORMS[name](a);
  const set = (k: string, v: number) => setAll(p => ({ ...p, [name]: { ...p[name], [k]: v } }));
  const toggle = (k: string, on: boolean) => setAll(p => ({ ...p, [name]: { ...p[name], [k]: on ? 1 : undefined } }));
  const save = () => {
    if (!score) return;
    const base: Row = { participant: pid.trim(), phase: when, questionnaire: name, timestamp: new Date().toISOString(), ...score };
    const full: Row = { ...base };
    Object.entries(a).forEach(([k, v]) => { full[`item_${k}`] = v ?? ""; });
    downloadText(`${pid.trim()}_${when}_${name}_${stamp()}.csv`, toCsv([full]));
    keep([...rows, base]); setAll(p => ({ ...p, [name]: {} }));
  };
  const cols = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
  return (
    <>
      <div className="row wrap">
        {(Object.keys(FORMS) as Name[]).map(n => <button key={n} className={n === name ? "primary" : "ghost"} onClick={() => setName(n)}>{n}</button>)}
        <input placeholder="Participant ID" value={pid} onChange={e => setPid(e.target.value)} />
        <select value={when} onChange={e => setWhen(e.target.value)}><option value="pre">Before session</option><option value="post">After session</option></select>
      </div>
      <div className="card">
        {name === "NASA-TLX" && <><p className="note">Rate the task you just did.</p>
          {TLX.map(([k, q, hint]) => <Pick key={k} a={a} set={set} k={k} label={`${q} (${hint})`} opts={Array.from({ length: 21 }, (_, i) => [String(i), i])} />)}</>}
        {name === "CVS-Q" && <><p className="note">How often do you get each problem when using a computer?</p>
          {CVSQ.map((s, i) => <div key={s}>
            <Pick a={a} set={set} k={`f${i}`} label={`${i + 1}. ${s}`} opts={[["Never", 0], ["Sometimes (up to once a week)", 1], ["Often (2+ times a week)", 2]]} />
            {!!a[`f${i}`] && <Pick a={a} set={set} k={`n${i}`} label="How strong is it?" opts={[["Moderate", 1], ["Intense", 2]]} />}
          </div>)}</>}
        {name === "RULA" && <RulaWizard a={a} set={set} toggle={toggle} />}
      </div>
      <p className="note">{score ? Object.entries(score).map(([k, v]) => `${k}: ${v}`).join(" · ") : "Answer every question to see the score."}</p>
      <button className="primary" disabled={!score || !pid.trim()} onClick={save}>Save and download CSV</button>
      {rows.length > 0 && <div className="card">
        <h3>Saved scores ({rows.length})</h3>
        {rows.map((r, i) => <p className="note" key={i}>{r.participant} · {r.phase} · {r.questionnaire} · {cols.slice(4).filter(c => r[c] !== undefined).map(c => `${c} ${r[c]}`).join(", ")}</p>)}
        <div className="row wrap">
          <button className="primary" onClick={() => downloadText(`all_scores_${stamp()}.csv`, toCsv(rows, cols))}>Download all scores (CSV)</button>
          <button className="ghost" onClick={() => keep([])}>Clear list</button>
        </div>
      </div>}
    </>
  );
}
