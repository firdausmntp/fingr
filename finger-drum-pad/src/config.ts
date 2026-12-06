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

export const STRIKE_PHYSICS = {
  minStrikeVelocityPxPerSec: 170, // uncalibrated
  velocityForFullGainPxPerSec: 950, // uncalibrated
  rearmLiftVelocityPxPerSec: 90, // uncalibrated
  padCooldownMs: 115, // uncalibrated
  trackingLostResetMs: 180, // uncalibrated
  oneEuroMinCutoff: 1.8, // uncalibrated
  oneEuroBeta: 0.045, // uncalibrated
  oneEuroDCutoff: 1.0, // uncalibrated
} as const;

export type DrumVoice =
  | "kick"
  | "snare"
  | "hihat-closed"
  | "hihat-open"
  | "tom"
  | "crash";

export interface DrumPadSpec {
  id: DrumVoice;
  label: string;
  shortLabel: string;
  keyHint: string;
  keys: readonly string[];
  color: string;
  // Normalized rect inside viewport [0..1]
  x: number;
  y: number;
  w: number;
  h: number;
}

export const DRUM_PADS: readonly DrumPadSpec[] = [
  {
    id: "crash",
    label: "Crash",
    shortLabel: "CRSH",
    keyHint: "D / 5",
    keys: ["KeyD", "Digit5"],
    color: "#F59E0B",
    x: 0.06,
    y: 0.24,
    w: 0.26,
    h: 0.23,
  },
  {
    id: "tom",
    label: "Mid Tom",
    shortLabel: "TOM",
    keyHint: "F / 2",
    keys: ["KeyF", "Digit2"],
    color: "#0EA5E9",
    x: 0.37,
    y: 0.24,
    w: 0.26,
    h: 0.23,
  },
  {
    id: "hihat-open",
    label: "Open Hat",
    shortLabel: "OHAT",
    keyHint: "L / 6",
    keys: ["KeyL", "Digit6"],
    color: "#A855F7",
    x: 0.68,
    y: 0.24,
    w: 0.26,
    h: 0.23,
  },
  {
    id: "snare",
    label: "Snare",
    shortLabel: "SNRE",
    keyHint: "J / 3",
    keys: ["KeyJ", "Digit3"],
    color: "#F04418",
    x: 0.06,
    y: 0.56,
    w: 0.26,
    h: 0.27,
  },
  {
    id: "kick",
    label: "Kick",
    shortLabel: "KICK",
    keyHint: "Space / 1",
    keys: ["Space", "Digit1"],
    color: "#10B981",
    x: 0.37,
    y: 0.56,
    w: 0.26,
    h: 0.27,
  },
  {
    id: "hihat-closed",
    label: "Closed Hat",
    shortLabel: "CHAT",
    keyHint: "K / 4",
    keys: ["KeyK", "Digit4"],
    color: "#EC4899",
    x: 0.68,
    y: 0.56,
    w: 0.26,
    h: 0.27,
  },
] as const;

export const METRONOME_OPTIONS = [0, 90, 110, 128] as const;
