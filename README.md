# Live strain monitor (Next.js, deploy on Vercel)

Real-time feature extraction in the browser: **blink rate, eye openness (EAR), PERCLOS, yawns, head pitch / yaw / roll, distance to the screen** from the webcam (MediaPipe Face Landmarker, runs locally), plus **heart rate and HRV** from an optional Bluetooth heart-rate strap. A strain level (0-100) is computed from unique-parameter equations against your own baseline.
Press **Start**, work normally, press **End and save CSV**: the features are written to CSV files and downloaded.

Tabs: **Live** (all indicators), **Eyes**, **Head**, **Heart**, **Strain** (equation breakdown, baseline), **Session** (KSS buttons, saved files).

## Run locally
```bash
npm install
npm run dev          # http://localhost:3000   (camera works on localhost)
npm test             # engine / head pose / Bluetooth parser / CSV tests (no browser needed)
```
`npm run dev` and `npm run build` first run `scripts/fetch-model.mjs`, which downloads the face model to `public/models/` and copies the MediaPipe WASM files to `public/mediapipe/wasm/`. If that step is offline, the app falls back to Google storage and jsDelivr at runtime.

## Deploy on Vercel
1. Push this folder to a GitHub repository.
2. In Vercel: **Add New > Project**, import the repository, keep the defaults (Framework: Next.js). No environment variables are needed.
3. Open the HTTPS URL. (Camera and Bluetooth require HTTPS, which Vercel provides.)

Or from the terminal: `npx vercel --prod`.

## CSV files written on End
| File | Content |
|---|---|
| `*_features_1hz.csv` | one row per second: EAR, blink rate (30 s), PERCLOS, blink duration, yawns, pitch / yaw / roll, distance, head drift and offset, HR, RMSSD, SDNN, z-scores, equation scores, strain level, phase, KSS |
| `*_windows_60s.csv` | 60 s windows every 30 s with the **same column names as the research notebook**: `blink_rate, blink_dur, perclos, ear_mean, blink_ibi_cv, yawn_frac, hpfl_drift, hpfl_dev, hpfl_dist, hr_mean, hr_std, rmssd, sdnn, pnn50, ibi_mean, kss` |
| `*_blinks.csv` | each blink / long closure: start, duration, minimum EAR, inter-blink interval |
| `*_heart_rr.csv`, `*_kss_log.csv` | only when a sensor was connected / KSS was pressed |
| `*_session_meta.csv` | start/end time, browser, sensor, calibration length |

## How the numbers are computed
- **EAR** from 6 landmarks per eye; a blink is a closure below 70% of your own open-eye level (80th percentile over 60 s) lasting 50-800 ms; longer closures are logged separately.
- **PERCLOS**: share of time below 50% of the open-eye level fixed at the end of calibration.
- **Head pose**: Euler angles from MediaPipe's facial transformation matrix (pitch down +, yaw toward image right +, roll clockwise +); distance in cm from its translation.
- **Calibration**: the first 60 s (`CFG.calibS` in `src/lib/config.ts`; use 120 s for studies) set your baseline. Strain terms are z-scores against it.
- **Strain level**: `100 * sigmoid(1.1 * mean(equation scores) - 1.2)`; equations are in `src/lib/strain.ts` (E1 = -z(blink_rate) + z(head_drift) - z(rmssd); E2 = z(perclos) + z(head_dev) + z(dist_dev)). Replace them with the equations validated in the research notebook.

## Notes
- Video never leaves the browser. Chrome / Edge recommended; Safari and iOS do not support Web Bluetooth.
- This is a research prototype, not a medical device.
