export const MEDIAPIPE_VERSION = "1.3.0";

export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

export const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const CAMERA_IDEAL_WIDTH = 1280;
export const CAMERA_IDEAL_HEIGHT = 720;
export const MAX_HANDS = 2;

export const MIN_HAND_DETECTION_CONFIDENCE = 0.34; // uncalibrated: forgiving for motion-blurred swipes
export const MIN_HAND_PRESENCE_CONFIDENCE = 0.34; // uncalibrated
export const MIN_TRACKING_CONFIDENCE = 0.30; // uncalibrated

export type BladeGameMode = "arcade" | "zen" | "frenzy";

export const SLICER_CONFIG = {
  minSliceSpeedPxPerSec: 110, // uncalibrated: responsive sweep speed for 15-30 FPS webcams
  startOrbRadiusPx: 38,
  comboWindowSec: 0.3,
  startingLives: 3,
  zenDurationSec: 60,
  gravityPxPerSec2: 460,
  trackingLostResetMs: 320, // uncalibrated
  oneEuroMinCutoff: 2.4, // uncalibrated
  oneEuroBeta: 0.32, // uncalibrated
  oneEuroDCutoff: 1.0, // uncalibrated
} as const;

export const BEST_SCORE_STORAGE_KEY = "fingr.hand-ninja.best-score";
