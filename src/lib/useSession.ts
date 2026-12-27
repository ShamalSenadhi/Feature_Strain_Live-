"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { CFG, WINDOW_COLUMNS } from "./config";
import { downloadAll, downloadText, toCsv } from "./csv";
import { FeatureEngine } from "./engine";
import { HeartRateBle, bleSupported } from "./ble";
import { createLandmarker } from "./mediapipe";
import type { FaceFrame, Row } from "./types";

export type Status = "idle" | "loading" | "running" | "ended" | "error";
export interface OutFile { name: string; text: string; rows: number }

const EYE_PTS = [362, 385, 387, 263, 373, 380, 33, 160, 158, 133, 153, 144];

export function useSession() {
  const videoRef = useRef<HTMLVideoElement>(null), overlayRef = useRef<HTMLCanvasElement>(null);
  const [engine] = useState(() => new FeatureEngine());
  const lmRef = useRef<FaceLandmarker | null>(null), streamRef = useRef<MediaStream | null>(null), rafRef = useRef(0), runningRef = useRef(false), lastVt = useRef(-1);
  const bleRef = useRef<HeartRateBle | null>(null), startedAt = useRef<Date | null>(null);
  const [status, setStatus] = useState<Status>("idle"), [message, setMessage] = useState(""), [tick, setTick] = useState(0);
  const [files, setFiles] = useState<OutFile[]>([]), [hrName, setHrName] = useState<string | null>(null), [kss, setKssState] = useState<number | null>(null);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const showRef = useRef(true); showRef.current = showLandmarks;

  useEffect(() => { if (status !== "running") return; const id = setInterval(() => setTick(t => t + 1), 200); return () => clearInterval(id); }, [status]);

  const draw = useCallback((face: FaceFrame | null) => {
    const c = overlayRef.current, v = videoRef.current; if (!c || !v) return;
    if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const g = c.getContext("2d"); if (!g) return; g.clearRect(0, 0, c.width, c.height);
    if (!face || !showRef.current) return;
    g.fillStyle = "rgba(120,200,255,0.35)"; for (const p of face.landmarks) g.fillRect(p.x * c.width - 1, p.y * c.height - 1, 2, 2);
    const closed = engine.live.ear < 0.7 * (engine.live.earRef || 1); g.fillStyle = closed ? "#ff5b5b" : "#3ddc84";
    for (const i of EYE_PTS) { const p = face.landmarks[i]; g.beginPath(); g.arc(p.x * c.width, p.y * c.height, 2.6, 0, 6.283); g.fill(); }
  }, [engine]);

  const loop = useCallback(() => {
    if (!runningRef.current) return; rafRef.current = requestAnimationFrame(loop);
    const v = videoRef.current, lm = lmRef.current; if (!v || !lm || v.readyState < 2 || v.currentTime === lastVt.current) return; lastVt.current = v.currentTime;
    const now = performance.now(); let face: FaceFrame | null = null;
    try {
      const r = lm.detectForVideo(v, now);
      if (r.faceLandmarks?.length) {
        const jaw = r.faceBlendshapes?.[0]?.categories.find(c => c.categoryName === "jawOpen")?.score ?? 0;
        face = { landmarks: r.faceLandmarks[0], width: v.videoWidth, height: v.videoHeight, jawOpen: jaw, matrix: r.facialTransformationMatrixes?.[0]?.data ?? null };
      }
    } catch { /* skip a bad frame */ }
    engine.processFrame(now, face); draw(face);
  }, [engine, draw]);

  const start = useCallback(async () => {
    try {
      setStatus("loading"); setMessage("Starting camera..."); setFiles([]);
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false });
      streamRef.current = stream; const v = videoRef.current!; v.srcObject = stream; await v.play();
      setMessage("Loading the face model (first time only)..."); lmRef.current ??= await createLandmarker();
      startedAt.current = new Date(); engine.start(performance.now()); if (kss != null) engine.setKss(performance.now(), kss);
      runningRef.current = true; lastVt.current = -1; setStatus("running"); setMessage(""); rafRef.current = requestAnimationFrame(loop);
    } catch (e) { setStatus("error"); setMessage(e instanceof Error ? e.message : String(e)); streamRef.current?.getTracks().forEach(t => t.stop()); }
  }, [engine, loop, kss]);

  const end = useCallback(async () => {
    runningRef.current = false; cancelAnimationFrame(rafRef.current); streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null;
    const v = videoRef.current; if (v) v.srcObject = null; overlayRef.current?.getContext("2d")?.clearRect(0, 0, 9999, 9999);
    engine.stop();
    const d = engine.finalize({ started_iso: startedAt.current?.toISOString() ?? "", ended_iso: new Date().toISOString(), user_agent: navigator.userAgent, heart_sensor: hrName ?? "none", app: "uldd-live-strain 0.1.0" });
    const stamp = (startedAt.current ?? new Date()).toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const out: OutFile[] = [
      { name: `${stamp}_features_1hz.csv`, text: toCsv(d.features1hz), rows: d.features1hz.length },
      { name: `${stamp}_windows_60s.csv`, text: toCsv(d.windows, WINDOW_COLUMNS), rows: d.windows.length },
      { name: `${stamp}_blinks.csv`, text: toCsv(d.blinks, ["type", "t_start_s", "dur_ms", "min_ear", "ibi_s"]), rows: d.blinks.length },
      ...(d.hr.length ? [{ name: `${stamp}_heart_rr.csv`, text: toCsv(d.hr, ["t_s", "hr_bpm", "rr_ms"]), rows: d.hr.length }] : []),
      ...(d.kss.length ? [{ name: `${stamp}_kss_log.csv`, text: toCsv(d.kss, ["t_s", "kss"]), rows: d.kss.length }] : []),
      { name: `${stamp}_session_meta.csv`, text: toCsv(d.meta, ["key", "value"]), rows: d.meta.length },
    ];
    try {
      const rows: Row[] = JSON.parse(localStorage.getItem("survey_scores") ?? "[]");
      if (rows.length) out.push({ name: `${stamp}_survey_scores.csv`, text: toCsv(rows, Array.from(new Set(rows.flatMap(r => Object.keys(r))))), rows: rows.length });
    } catch { /* no saved questionnaire scores */ }
    setFiles(out); setStatus("ended"); setMessage(d.features1hz.length ? "Session saved: your CSV files are downloading." : "Session was too short to produce features.");
    if (d.features1hz.length) await downloadAll(out);
  }, [engine, hrName]);

  const connectHeart = useCallback(async () => {
    try {
      const b = new HeartRateBle(); bleRef.current = b;
      await b.connect(s => engine.addHeart(performance.now(), s.hr, s.rr), () => setHrName(null)); setHrName(b.name);
    } catch (e) { setMessage("Heart sensor: " + (e instanceof Error ? e.message : String(e))); }
  }, [engine]);
  const disconnectHeart = useCallback(() => { bleRef.current?.disconnect(); setHrName(null); }, []);
  const setKss = useCallback((n: number) => { setKssState(n); engine.setKss(performance.now(), n); }, [engine]);

  useEffect(() => () => { runningRef.current = false; cancelAnimationFrame(rafRef.current); streamRef.current?.getTracks().forEach(t => t.stop()); bleRef.current?.disconnect(); lmRef.current?.close(); }, []);
  return { videoRef, overlayRef, engine, status, message, tick, files, hrName, kss, setKss, start, end, connectHeart, disconnectHeart, bleOk: bleSupported(), showLandmarks, setShowLandmarks, downloadText, CFG };
}
