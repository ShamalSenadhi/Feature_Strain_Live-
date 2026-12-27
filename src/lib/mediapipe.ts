import type { FaceLandmarker } from "@mediapipe/tasks-vision";

const VERSION = "1.4.0";
const REMOTE_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

async function exists(url: string) { try { const r = await fetch(url, { method: "HEAD" }); return r.ok; } catch { return false; } }

export async function createLandmarker(): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const localWasm = "/mediapipe/wasm";
  const wasmBase = (await exists(`${localWasm}/vision_wasm_internal.wasm`)) ? localWasm : `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
  const fileset = await FilesetResolver.forVisionTasks(wasmBase);
  const models = [...((await exists("/models/face_landmarker.task")) ? ["/models/face_landmarker.task"] : []), REMOTE_MODEL];
  let lastErr: unknown = null;
  for (const modelAssetPath of models) for (const delegate of ["GPU", "CPU"] as const) {
    try {
      return await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath, delegate }, runningMode: "VIDEO", numFaces: 1,
        outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
    } catch (e) { lastErr = e; }
  }
  throw new Error("Could not load the face model: " + String((lastErr as Error)?.message ?? lastErr));
}
