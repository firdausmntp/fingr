export const MEDIAPIPE_VERSION = "1.3.0";

export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

export const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export const CAMERA_IDEAL_WIDTH = 640;
export const CAMERA_IDEAL_HEIGHT = 480;

export const MIN_FACE_DETECTION_CONFIDENCE = 0.55; // uncalibrated
export const MIN_FACE_PRESENCE_CONFIDENCE = 0.55; // uncalibrated
export const MIN_TRACKING_CONFIDENCE = 0.55; // uncalibrated

export type ExpressionMode = "mouth_brow" | "blink" | "any";

export const EXPRESSION_CONFIG = {
  defaultEnterThreshold: 0.38, // uncalibrated
  exitRatio: 0.52, // exitThreshold = enter * exitRatio (hysteresis)
  cooldownMs: 170, // uncalibrated
} as const;

export const GAME_WORLD = {
  width: 480,
  height: 640,
  groundHeight: 76,
  birdX: 132,
  birdRadius: 15,
  birdHitRadius: 13,
  gravityPxPerSec2: 1460, // uncalibrated
  flapVelocityPxPerSec: -455, // uncalibrated
  pipeWidth: 68,
  pipeCapOverhang: 6,
  pipeCapHeight: 24,
  pipeGap: 162,
  pipeSpeedPxPerSec: 178,
  pipeSpawnIntervalSec: 1.72,
  minPipeTop: 68,
} as const;

export const BEST_SCORE_STORAGE_KEY = "fingr.blink-flappy.best-score";
