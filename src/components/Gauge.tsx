export default function Gauge({ value, label }: { value: number; label: string }) {
  const ok = Number.isFinite(value), v = ok ? Math.min(100, Math.max(0, value)) : 0, C = Math.PI * 80;
  const color = !ok ? "#4b5568" : v < 35 ? "#3ddc84" : v < 65 ? "#ffb020" : "#ff5b5b";
  const d = "M 20 100 A 80 80 0 0 1 180 100";
  return (
    <svg viewBox="0 0 200 124" className="gauge" role="img" aria-label={`${label}: ${ok ? Math.round(v) : "not available"}`}>
      <path d={d} fill="none" stroke="#273041" strokeWidth="16" strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(C * v) / 100} ${C}`} style={{ transition: "stroke-dasharray .5s, stroke .5s" }} />
      <text x="100" y="92" textAnchor="middle" fontSize="38" fontWeight="700" fill="#e8edf5">{ok ? Math.round(v) : "--"}</text>
      <text x="100" y="116" textAnchor="middle" fontSize="12" fill="#93a0b5">{label}</text>
    </svg>
  );
}
