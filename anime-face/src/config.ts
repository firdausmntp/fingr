export const MEDIAPIPE_VERSION = "1.3.0";
export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export const CAMERA_IDEAL_WIDTH = 1280;
export const CAMERA_IDEAL_HEIGHT = 720;

export const MIN_FACE_DETECTION_CONFIDENCE = 0.45; // uncalibrated
export const MIN_FACE_PRESENCE_CONFIDENCE = 0.45; // uncalibrated
export const MIN_TRACKING_CONFIDENCE = 0.45; // uncalibrated

export type FacePowerId =
  | "sharingan"
  | "gojo"
  | "laser"
  | "katon"
  | "kitsune"
  | "scouter"
  | "sage";

export type EyeEvoStage = "tomoe" | "mangekyo" | "rinnegan";

export const EYE_EVO_LABELS: Record<EyeEvoStage, string> = {
  tomoe: "Tomoe 3",
  mangekyo: "Mangekyo",
  rinnegan: "Rinnegan",
};
