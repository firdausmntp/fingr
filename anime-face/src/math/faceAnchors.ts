import { EYE_EVO_LABELS, type EyeEvoStage } from "../config";
import { projectNormalizedPoint, type ViewportRect } from "./projection";

export interface FaceLandmark { x: number; y: number; z?: number; }
export interface BlendCategory { categoryName: string; score: number; }
export interface Point2D { x: number; y: number; }

export interface FaceRig {
  leftEye: Point2D;
  rightEye: Point2D;
  eyeRadius: number;
  forehead: Point2D;
  noseTip: Point2D;
  mouth: Point2D;
  leftCheek: Point2D;
  rightCheek: Point2D;
  chin: Point2D;
  faceWidth: number;
  rollRad: number;
  jawOpen: number;
  browUp: number;
  blinkScore: number;
}

const EVO_ORDER: readonly EyeEvoStage[] = ["tomoe", "mangekyo", "rinnegan"];

export function nextEyeEvo(curr: EyeEvoStage): EyeEvoStage {
  const i = EVO_ORDER.indexOf(curr);
  return EVO_ORDER[(i + 1) % EVO_ORDER.length] ?? "tomoe";
}

export class BlinkEvoTracker {
  public stage: EyeEvoStage = "tomoe";
  private armed = true;
  private lastSwitchMs = -Infinity;

  evaluate(blinkScore: number, nowMs: number): { evolved: boolean; stage: EyeEvoStage; label: string } {
    if (!this.armed && blinkScore < 0.22) this.armed = true;
    if (this.armed && blinkScore > 0.48 && nowMs - this.lastSwitchMs > 520) {
      this.armed = false;
      this.lastSwitchMs = nowMs;
      this.stage = nextEyeEvo(this.stage);
      return { evolved: true, stage: this.stage, label: EYE_EVO_LABELS[this.stage] };
    }
    return { evolved: false, stage: this.stage, label: EYE_EVO_LABELS[this.stage] };
  }
}

function midPoint(a: FaceLandmark, b: FaceLandmark): FaceLandmark {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}

export function extractFaceRig(
  landmarks: readonly FaceLandmark[],
  blendshapes: readonly BlendCategory[] | undefined,
  rect: ViewportRect,
): FaceRig | null {
  if (landmarks.length < 468) return null;
  const proj = (lm: FaceLandmark): Point2D =>
    projectNormalizedPoint(lm.x, lm.y, rect) ?? { x: rect.viewportWidth * 0.5, y: rect.viewportHeight * 0.5 };

  const lIris = landmarks[468] ?? midPoint(landmarks[33]!, landmarks[133]!);
  const rIris = landmarks[473] ?? midPoint(landmarks[362]!, landmarks[263]!);
  const leftEye = proj(lIris);
  const rightEye = proj(rIris);
  const lOut = proj(landmarks[33]!);
  const lIn = proj(landmarks[133]!);
  const eyeDist = Math.hypot(lOut.x - lIn.x, lOut.y - lIn.y);
  const leftCheek = proj(landmarks[234]!);
  const rightCheek = proj(landmarks[454]!);
  const faceWidth = Math.max(40, Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y));

  let jawOpen = 0; let browUp = 0; let blinkL = 0; let blinkR = 0;
  if (blendshapes) {
    for (const c of blendshapes) {
      if (c.categoryName === "jawOpen") jawOpen = c.score;
      else if (c.categoryName === "browInnerUp") browUp = c.score;
      else if (c.categoryName === "eyeBlinkLeft") blinkL = c.score;
      else if (c.categoryName === "eyeBlinkRight") blinkR = c.score;
    }
  }

  return {
    leftEye,
    rightEye,
    eyeRadius: Math.max(10, eyeDist * 0.34),
    forehead: proj(landmarks[10]!),
    noseTip: proj(landmarks[1]!),
    mouth: proj(midPoint(landmarks[13]!, landmarks[14]!)),
    leftCheek,
    rightCheek,
    chin: proj(landmarks[152]!),
    faceWidth,
    rollRad: Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x),
    jawOpen,
    browUp,
    blinkScore: Math.max(blinkL, blinkR),
  };
}

export function createSyntheticRig(
  w: number,
  h: number,
  ptrX: number,
  ptrY: number,
  mouthActive: boolean,
  nowSec: number,
): FaceRig {
  const cx = w * 0.5 + (ptrX - 0.5) * w * 0.22;
  const cy = h * 0.47 + (ptrY - 0.5) * h * 0.14 + Math.sin(nowSec * 2.2) * 4;
  const fw = Math.min(w, h) * 0.34;
  const eyeOffX = fw * 0.24;
  const eyeY = cy - fw * 0.08;
  return {
    leftEye: { x: cx - eyeOffX, y: eyeY },
    rightEye: { x: cx + eyeOffX, y: eyeY },
    eyeRadius: Math.max(14, fw * 0.115),
    forehead: { x: cx, y: cy - fw * 0.56 },
    noseTip: { x: cx, y: cy + fw * 0.08 },
    mouth: { x: cx, y: cy + fw * 0.32 },
    leftCheek: { x: cx - fw * 0.48, y: cy + fw * 0.08 },
    rightCheek: { x: cx + fw * 0.48, y: cy + fw * 0.08 },
    chin: { x: cx, y: cy + fw * 0.58 },
    faceWidth: fw,
    rollRad: (ptrX - 0.5) * 0.18,
    jawOpen: mouthActive ? 0.72 : 0.08,
    browUp: mouthActive ? 0.68 : 0.1,
    blinkScore: 0,
  };
}
