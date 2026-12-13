// Runs before `dev` and `build`. Downloads the FaceLandmarker model and copies the MediaPipe WASM files into /public so the
// app also works offline and does not depend on a CDN. Failures are not fatal: the app falls back to CDN URLs at runtime.
import { existsSync, mkdirSync, copyFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const modelDir = join("public", "models"), wasmDir = join("public", "mediapipe", "wasm");
mkdirSync(modelDir, { recursive: true }); mkdirSync(wasmDir, { recursive: true });

try {
  const src = join("node_modules", "@mediapipe", "tasks-vision", "wasm");
  if (existsSync(src)) { for (const f of readdirSync(src)) copyFileSync(join(src, f), join(wasmDir, f)); console.log("[setup] copied MediaPipe WASM files"); }
  else console.log("[setup] node_modules WASM folder not found; CDN fallback will be used");
} catch (e) { console.log("[setup] WASM copy skipped:", e.message); }

const modelPath = join(modelDir, "face_landmarker.task");
if (existsSync(modelPath)) console.log("[setup] model already present");
else {
  try {
    const res = await fetch(MODEL_URL); if (!res.ok) throw new Error("HTTP " + res.status);
    writeFileSync(modelPath, Buffer.from(await res.arrayBuffer())); console.log("[setup] downloaded face_landmarker.task");
  } catch (e) { console.log("[setup] model download skipped (" + e.message + "); the app will fetch it from Google storage at runtime"); }
}
