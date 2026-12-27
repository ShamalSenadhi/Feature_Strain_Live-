import type { HeadPose } from "./types";
import { clamp } from "./math";

// MediaPipe's facial transformation matrix is a 4x4 column-major matrix (translation in cm) mapping the canonical
// face to the camera frame (x right, y up, the face looks toward +z when it faces the camera).
// Euler order YXZ (same as three.js): yaw about y, pitch about x, roll about z.
// Output convention (same as the research notebooks): pitch down +, yaw toward the image right +, roll clockwise in the image +.
export function headPoseFromMatrix(m: ArrayLike<number>): HeadPose {
  const r02 = m[8], r22 = m[10], r12 = m[9], r10 = m[1], r11 = m[5];
  const thX = Math.asin(clamp(-r12, -1, 1));          // pitch (down +)
  const thY = Math.atan2(r02, r22);                   // yaw (image right +)
  const thZ = Math.atan2(r10, r11);                   // counter-clockwise +, so flip for clockwise +
  const deg = 180 / Math.PI;
  return { pitch: thX * deg, yaw: thY * deg, roll: -thZ * deg, distCm: Math.hypot(m[12], m[13], m[14]) };
}

// Builds a column-major matrix from angles (inverse of the above). Used by tests.
export function matrixFromPose(pitchDeg: number, yawDeg: number, rollDeg: number, tz = -50): number[] {
  const a = pitchDeg * Math.PI / 180, b = yawDeg * Math.PI / 180, c = -rollDeg * Math.PI / 180;
  const Rx = [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
  const Ry = [[Math.cos(b), 0, Math.sin(b)], [0, 1, 0], [-Math.sin(b), 0, Math.cos(b)]];
  const Rz = [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]];
  const mul = (A: number[][], B: number[][]) => A.map((_, i) => B[0].map((_, j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
  const R = mul(mul(Ry, Rx), Rz); const d = new Array(16).fill(0);
  for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) d[col * 4 + r] = R[r][col];
  d[14] = tz; d[15] = 1; return d;
}
