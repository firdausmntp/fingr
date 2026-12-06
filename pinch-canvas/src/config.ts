export const MEDIAPIPE_VERSION = "1.3.0";

export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

export const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export const CAMERA_IDEAL_WIDTH = 1280;
export const CAMERA_IDEAL_HEIGHT = 720;
export const MAX_HANDS = 2;

export const MIN_HAND_DETECTION_CONFIDENCE = 0.38; // uncalibrated
export const MIN_HAND_PRESENCE_CONFIDENCE = 0.38; // uncalibrated
export const MIN_TRACKING_CONFIDENCE = 0.35; // uncalibrated

export type BrushStyle = "neon" | "rainbow" | "star" | "eraser";

export const PINCH_CONFIG = {
  enterRatio: 0.32, // uncalibrated (thumb-index distance / palm size #0->#9)
  exitRatio: 0.45, // uncalibrated
  trackingLostResetMs: 280, // uncalibrated grace window against 1-2 frame drops
  maxStrokeJumpPx: 280, // prevents cross-canvas slash if hands swap while allowing fast 15 FPS strokes
  peaceHoldSwitchMs: 560, // hold peace sign to cycle color hands-free
  oneEuroMinCutoff: 1.35, // uncalibrated
  oneEuroBeta: 0.035, // uncalibrated
  oneEuroDCutoff: 1.0, // uncalibrated
} as const;

export const BRUSH_PALETTE = [
  { name: "Ember Neon", hex: "#FF5A1F" },
  { name: "Acid Lime", hex: "#BEF264" },
  { name: "Electric Cyan", hex: "#22D3EE" },
  { name: "Solar Gold", hex: "#FACC15" },
  { name: "Laser Violet", hex: "#C084FC" },
  { name: "Pure Chalk", hex: "#F8FAFC" },
] as const;

export const BRUSH_SIZES = [4, 9, 15, 24] as const;
export const MAX_UNDO_STEPS = 20;
