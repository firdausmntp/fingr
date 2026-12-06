export const MEDIAPIPE_VERSION = "1.3.0";

export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

export const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const CAMERA_IDEAL_WIDTH = 1280;
export const CAMERA_IDEAL_HEIGHT = 720;
export const MAX_HANDS = 1;

export const MIN_HAND_DETECTION_CONFIDENCE = 0.36; // uncalibrated
export const MIN_HAND_PRESENCE_CONFIDENCE = 0.36; // uncalibrated
export const MIN_TRACKING_CONFIDENCE = 0.34; // uncalibrated

export type SibiGameMode = "learn" | "spell" | "quiz";

export const SIBI_CONFIG = {
  holdMs: 550, // uncalibrated: hold duration to lock a sign
  matchThreshold: 0.76, // uncalibrated: minimum similarity score [0..1]
  quizDurationSec: 60,
} as const;

export const BEST_QUIZ_STORAGE_KEY = "fingr.sibi.best-score";

export const HAND_CONNECTIONS: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
