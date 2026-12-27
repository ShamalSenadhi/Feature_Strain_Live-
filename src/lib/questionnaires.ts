// NASA-TLX (Hart & Staveland 1988, raw/unweighted), CVS-Q (Segui et al. 2015), RULA (McAtamney & Corlett 1993)
export type Ans = Record<string, number | undefined>;

export const TLX: [string, string, string][] = [
  ["mental", "Mental demand: how mentally demanding was the task?", "0 very low, 20 very high"],
  ["physical", "Physical demand: how physically demanding was the task?", "0 very low, 20 very high"],
  ["temporal", "Temporal demand: how hurried or rushed was the pace?", "0 very low, 20 very high"],
  ["performance", "Performance: how successful were you in doing what you were asked?", "0 perfect, 20 failure"],
  ["effort", "Effort: how hard did you have to work to reach your performance?", "0 very low, 20 very high"],
  ["frustration", "Frustration: how insecure, discouraged, irritated or stressed were you?", "0 very low, 20 very high"],
];
export const CVSQ = ["Burning", "Itching", "Feeling of a foreign body", "Tearing", "Excessive blinking", "Eye redness", "Eye pain", "Heavy eyelids", "Dryness", "Blurred vision", "Double vision", "Difficulty focusing for near vision", "Increased sensitivity to light", "Coloured halos around objects", "Feeling that sight is worsening", "Headache"];

export function scoreTlx(a: Ans) {
  const v = TLX.map(([k]) => a[k]);
  if (v.some(x => x === undefined)) return null;
  const mean = (v as number[]).reduce((s, x) => s + x, 0) / 6;
  return { raw_tlx_0_20: Math.round(mean * 100) / 100, raw_tlx_0_100: Math.round(mean * 500) / 100 };
}
// item answer: f{i} frequency 0/1/2, n{i} intensity 1/2 (only when frequency > 0)
export function scoreCvsq(a: Ans) {
  let total = 0;
  for (let i = 0; i < CVSQ.length; i++) {
    const f = a[`f${i}`], n = f === 0 ? 0 : a[`n${i}`];
    if (f === undefined || n === undefined) return null;
    const p = f * n; total += p === 0 ? 0 : p === 4 ? 2 : 1;
  }
  return { cvsq_total: total, cvs_positive: total >= 6 ? 1 : 0 };
}
export type Item = { id: string; label: string; base: [string, number][]; extra?: [string, string, number][] };
const YN: [string, number][] = [["No", 0], ["Yes", 1]];
export const RULA: Item[] = [
  { id: "upper", label: "1. Upper arm (shoulder to elbow) while working", base: [["Hangs close to straight down", 1], ["Back more than 20°", 2], ["Forward 20-45°", 2], ["Well forward (45-90°)", 3], ["Above shoulder level", 4]], extra: [["raised", "Shoulder is raised", 1], ["out", "Arm is held out to the side", 1], ["rest", "Arm is supported or you lean on it", -1]] },
  { id: "lower", label: "2. Elbow angle", base: [["About a right angle (60-100°)", 1], ["Much straighter or more bent", 2]], extra: [["cross", "Arm reaches across the body or out to the side", 1]] },
  { id: "wrist", label: "3. Wrist bend up or down", base: [["Straight", 1], ["Slightly bent (up to 15°)", 2], ["Bent a lot (over 15°)", 3]], extra: [["side", "Wrist also bent sideways", 1]] },
  { id: "twist", label: "4. Forearm rotation", base: [["Comfortable middle position", 1], ["Turned close to its limit", 2]] },
  { id: "neck", label: "5. Neck", base: [["Almost upright (0-10° forward)", 1], ["Bent forward 10-20°", 2], ["Bent forward over 20°", 3], ["Tipped backwards", 4]], extra: [["twist", "Turned", 1], ["side", "Tilted sideways", 1]] },
  { id: "trunk", label: "6. Back", base: [["Upright or well supported", 1], ["Leaning forward up to 20°", 2], ["Leaning forward 20-60°", 3], ["Leaning forward over 60°", 4]], extra: [["twist", "Twisted", 1], ["side", "Bent sideways", 1]] },
  { id: "legs", label: "7. Legs and feet", base: [["Supported and balanced", 1], ["Not supported", 2]] },
  { id: "muscle", label: "8. Same posture over 10 minutes, or action repeated 4+ times a minute?", base: YN },
  { id: "load", label: "9. Weight held or force used", base: [["Under 2 kg, now and then (normal computer work)", 0], ["2-10 kg now and then", 1], ["2-10 kg held or repeated", 2], ["Over 10 kg, repeated or sudden", 3]] },
];
const grid = (s: string) => s.split(" ").map(r => r.split("").map(Number));
// Table A rows: upper arm 1-6 x lower arm 1-3; columns: wrist 1-4 x twist 1-2
const A = grid("12222333 22223333 23333344 23333444 33333444 34444455 33444455 34444455 44444555 44444555 44444555 44455566 55555667 56666777 66677778 77777889 88888999 99999999");
// Table B rows: neck 1-6; columns: trunk 1-6 x legs 1-2
const B = grid("132333455667 232345556777 333445566777 555667777788 777778888888 888888899999");
// Table C rows: arm/wrist 1-8+; columns: neck/trunk/leg 1-7+
const C = grid("1233455 2234455 3333456 3334566 4445677 4456677 5566777 5567777");

const item = (id: string) => RULA.find(q => q.id === id)!;
const ARM = ["upper", "lower", "wrist", "twist", "muscle", "load"], BODY = ["neck", "trunk", "legs", "muscle", "load"];
// wizard order: right arm, left arm, then neck / back / legs (prefix B), each part with its own muscle and load
export const STEPS = ([["R", "Right arm", ARM], ["L", "Left arm", ARM], ["B", "Neck, back and legs", BODY]] as const)
  .flatMap(([pre, part, ids]) => ids.map(id => ({ key: `${pre}_${id}`, part, q: item(id) })));

export function points(a: Ans, key: string, q: Item): number | null {
  if (a[key] === undefined) return null;
  const sum = q.base[a[key]!][1] + (q.extra ?? []).reduce((t, [k, , p]) => t + (a[`${key}_${k}`] ? p : 0), 0);
  return Math.max(q.id === "muscle" || q.id === "load" ? 0 : 1, sum);
}
export function scoreRula(a: Ans) {
  const s: Record<string, number> = {};
  for (const { key, q } of STEPS) { const v = points(a, key, q); if (v === null) return null; s[key] = v; }
  const postureB = B[s.B_neck - 1][(s.B_trunk - 1) * 2 + s.B_legs - 1];
  const body = postureB + s.B_muscle + s.B_load;
  const side = (p: "R" | "L") => {
    const arm = A[(s[`${p}_upper`] - 1) * 3 + s[`${p}_lower`] - 1][(s[`${p}_wrist`] - 1) * 2 + s[`${p}_twist`] - 1] + s[`${p}_muscle`] + s[`${p}_load`];
    return { arm, final: C[Math.min(arm, 8) - 1][Math.min(body, 7) - 1] };
  };
  const r = side("R"), l = side("L"), final = Math.max(r.final, l.final);
  return { rula_right_arm_wrist: r.arm, rula_left_arm_wrist: l.arm, rula_neck_trunk_leg: body, rula_right: r.final, rula_left: l.final, rula_final: final, rula_action_level: Math.ceil(final / 2) };
}

// CSV columns named after the real questions, in question order
export function itemColumns(name: string, a: Ans): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (name === "NASA-TLX") TLX.forEach(([k, q]) => { out[q.split(":")[0]] = a[k] ?? ""; });
  else if (name === "CVS-Q") CVSQ.forEach((s, i) => {
    out[`${s} - frequency (0-2)`] = a[`f${i}`] ?? "";
    out[`${s} - intensity (0-2)`] = a[`f${i}`] === 0 ? 0 : a[`n${i}`] ?? "";
  });
  else STEPS.forEach(({ key, part, q }) => {
    const col = `${part}: ${q.label.replace(/^\d\. /, "")}`;
    out[col] = a[key] === undefined ? "" : q.base[a[key]!][0];
    q.extra?.forEach(([k, t]) => { out[`${col} - ${t}`] = a[`${key}_${k}`] ? "Yes" : "No"; });
  });
  return out;
}
