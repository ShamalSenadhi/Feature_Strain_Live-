// All tunable constants in one place.
export const CFG = {
  calibS: 60,            // seconds used to learn the user's own baseline after Start (use 120 for real studies)
  winS: 30,              // rolling window for live blink rate / PERCLOS (seconds)
  earRefWinS: 60,        // window for the open-eye reference (80th percentile of EAR)
  closedRel: 0.7,        // eye is "closed" below this fraction of the open-eye reference
  reopenRel: 0.8,        // hysteresis: eye is "open" again above this fraction
  perclosRel: 0.5,       // PERCLOS counts frames below this fraction of the reference
  minBlinkMs: 50,
  maxBlinkMs: 800,       // longer closures are logged as long closures (micro-sleeps)
  yawnJaw: 0.5,          // jawOpen blendshape above this ...
  yawnMinMs: 1500,       // ... for at least this long counts as a yawn
  trace10Len: 600,       // 60 s of 10 Hz traces for the head charts
  earTraceLen: 900,      // about 30 s of EAR samples for the eye chart
  lowBlinkRate: 10,      // alert threshold (blinks / min)
  highStrain: 70,        // alert threshold (0-100)
  recordWinS: 60,        // CSV analysis window (matches the research notebook)
  recordStepS: 30,
  baseS: 120,            // research-notebook baseline for head deviation (capped by session length)
} as const;

export const WINDOW_COLUMNS = [
  "t0", "blink_rate", "blink_dur", "perclos", "ear_mean", "blink_ibi_cv", "yawn_frac",
  "hpfl_drift", "hpfl_dev", "hpfl_dist", "hr_mean", "hr_std", "rmssd", "sdnn", "pnn50", "ibi_mean", "kss", "coverage",
] as const;
