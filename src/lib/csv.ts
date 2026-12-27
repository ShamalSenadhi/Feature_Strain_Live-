import type { Row } from "./types";

const fmt = (v: number | string | null | undefined): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 10000) / 10000) : "";
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};
export function toCsv(rows: Row[], columns?: readonly string[]): string {
  const cols = columns ? [...columns] : rows.length ? Object.keys(rows[0]) : [];
  return [cols.map(fmt).join(","), ...rows.map(r => cols.map(c => fmt(r[c])).join(","))].join("\n") + "\n";
}
export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export async function downloadAll(files: { name: string; text: string }[], gapMs = 450) {
  for (const f of files) { downloadText(f.name, f.text); await new Promise(r => setTimeout(r, gapMs)); }
}
