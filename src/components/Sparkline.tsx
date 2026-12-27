"use client";
import { useEffect, useRef } from "react";

export interface Line { y: number; color: string; label?: string }
interface Props { data: ArrayLike<number>; title: string; last?: string; color?: string; height?: number; min?: number; max?: number; lines?: Line[] }

export default function Sparkline({ data, title, last = "", color = "#5ac8fa", height = 92, min, max, lines = [] }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return; const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext("2d"); if (!g) return; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const vals = Array.from(data).filter(Number.isFinite); const ext = [...vals, ...lines.map(l => l.y)];
    let lo = min ?? (ext.length ? Math.min(...ext) : 0), hi = max ?? (ext.length ? Math.max(...ext) : 1); if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    if (min === undefined) lo -= (hi - lo) * 0.08; if (max === undefined) hi += (hi - lo) * 0.08;
    const X = (i: number) => (data.length <= 1 ? 0 : (i / (data.length - 1)) * (w - 2) + 1), Y = (v: number) => h - 3 - ((v - lo) / (hi - lo)) * (h - 6);
    g.font = "10px system-ui"; for (const l of lines) { const y = Y(l.y); g.strokeStyle = l.color; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]); if (l.label) { g.fillStyle = l.color; g.fillText(l.label, 4, y - 3); } }
    g.strokeStyle = color; g.lineWidth = 1.6; g.beginPath(); let pen = false;
    for (let i = 0; i < data.length; i++) { const v = data[i]; if (!Number.isFinite(v)) { pen = false; continue; } if (!pen) { g.moveTo(X(i), Y(v)); pen = true; } else g.lineTo(X(i), Y(v)); }
    g.stroke();
  });
  return <div className="spark"><div className="sparkHead"><span>{title}</span><b>{last}</b></div><canvas ref={ref} style={{ height }} /></div>;
}
