export const MEDIAPIPE_VERSION = "1.3.0";

export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

export const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const SELFIE_SEGMENTER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite";

export const CAMERA_IDEAL_WIDTH = 1280;
export const CAMERA_IDEAL_HEIGHT = 720;
export const MAX_HANDS = 2;

export const MIN_HAND_DETECTION_CONFIDENCE = 0.5; // uncalibrated
export const MIN_HAND_PRESENCE_CONFIDENCE = 0.5; // uncalibrated
export const MIN_TRACKING_CONFIDENCE = 0.5; // uncalibrated

export type FxMode = "auto" | "hearts" | "rain" | "disco";

export const FX_TIMING = {
  holdTimeMs: 120, // uncalibrated
  heartSpawnEveryFrames: 2, // uncalibrated
  heartMaxParticles: 70,
} as const;

export const GESTURE_THRESHOLDS = {
  fingerHeartMaxRatio: 0.45, // uncalibrated
  twoHandHeartMaxRatio: 0.8, // uncalibrated
  thumbDownBelowKnuckleRatio: 0.35, // uncalibrated
  thumbIndexMinSepRatio: 0.5, // uncalibrated
} as const;

export const FINGER_NAMES = [
  "Jempol",
  "Telunjuk",
  "Tengah",
  "Manis",
  "Kelingking",
] as const;

export const HAND_CONNECTIONS: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
