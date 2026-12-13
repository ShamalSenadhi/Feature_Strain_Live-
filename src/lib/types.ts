export interface FaceFrame {
  landmarks: { x: number; y: number }[];  // normalised image coordinates
  width: number;                           // video width in px
  height: number;                          // video height in px
  jawOpen: number;                         // blendshape 0..1
  matrix: ArrayLike<number> | null;        // 4x4 facial transformation matrix, column-major (cm)
}

export interface HeadPose { pitch: number; yaw: number; roll: number; distCm: number }

export interface BlinkEvent { tStart: number; durMs: number; minEar: number; ibiS: number | null }

export type Row = Record<string, number | string | null>;

export interface Live {
  phase: "idle" | "calibrating" | "live";
  faceDetected: boolean;
  tSec: number;
  ear: number; earRef: number;
  blinkRate: number; blinkDur: number; perclos: number; blinkTotal: number; longClosures: number; yawnTotal: number;
  pitch: number; yaw: number; roll: number; distCm: number;
  headDrift: number; headDev: number; distDev: number;
  hr: number; rmssd: number; sdnn: number;
  strain: number; eqScores: Record<string, number | null>; zTerms: Record<string, number | null>;
  calibLeftS: number; alerts: string[];
  lastBlinkMs: number;
}
