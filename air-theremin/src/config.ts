export const MEDIAPIPE_VERSION = "1.3.0";

export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

export const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const CAMERA_IDEAL_WIDTH = 1280;
export const CAMERA_IDEAL_HEIGHT = 720;
export const MAX_HANDS = 2;

export const MIN_HAND_DETECTION_CONFIDENCE = 0.36; // uncalibrated
export const MIN_HAND_PRESENCE_CONFIDENCE = 0.36; // uncalibrated
export const MIN_TRACKING_CONFIDENCE = 0.34; // uncalibrated

export type ScaleMode = "pentatonic" | "synthwave" | "major" | "free";
export type SynthPreset = "lead" | "pad" | "chiptune";

export const THEREMIN_CONFIG = {
  trackingLostResetMs: 260,
  oneEuroMinCutoff: 1.6, // uncalibrated
  oneEuroBeta: 0.08, // uncalibrated
  oneEuroDCutoff: 1.0, // uncalibrated
  minFilterHz: 180,
  maxFilterHz: 4800,
} as const;
