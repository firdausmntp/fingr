import type { ExpressionMode } from "../config";

export interface BlendshapeCategoryLike {
  categoryName: string;
  score: number;
}

/**
 * Extracts normalized [0..1] expression activation score from MediaPipe FaceLandmarker
 * blendshape categories.
 */
export function extractExpressionScore(
  categories: readonly BlendshapeCategoryLike[] | undefined,
  mode: ExpressionMode,
): number {
  if (!categories || categories.length === 0) return 0;

  let jawOpen = 0;
  let browUp = 0;
  let blinkLeft = 0;
  let blinkRight = 0;

  for (const c of categories) {
    if (!Number.isFinite(c.score)) continue;
    switch (c.categoryName) {
      case "jawOpen":
        jawOpen = c.score;
        break;
      case "browInnerUp":
        browUp = c.score;
        break;
      case "eyeBlinkLeft":
        blinkLeft = c.score;
        break;
      case "eyeBlinkRight":
        blinkRight = c.score;
        break;
    }
  }

  const mouthBrow = Math.max(jawOpen, browUp);
  const blink = (blinkLeft + blinkRight) * 0.5;

  switch (mode) {
    case "mouth_brow":
      return mouthBrow;
    case "blink":
      return blink;
    case "any":
      return Math.max(mouthBrow, blink);
  }
}

export interface GateOptions {
  enterThreshold: number;
  exitThreshold: number;
  cooldownMs: number;
}

/** Rising-edge hysteresis trigger gate to prevent rapid re-firing around threshold. */
export class HysteresisGate {
  private armed = true;
  private lastTriggerMs = -Infinity;

  evaluate(
    score: number,
    timestampMs: number,
    options: GateOptions,
  ): boolean {
    if (!Number.isFinite(score) || !Number.isFinite(timestampMs)) {
      return false;
    }

    if (!this.armed && score <= options.exitThreshold) {
      this.armed = true;
    }

    if (
      this.armed &&
      score >= options.enterThreshold &&
      timestampMs - this.lastTriggerMs >= options.cooldownMs
    ) {
      this.armed = false;
      this.lastTriggerMs = timestampMs;
      return true;
    }

    return false;
  }

  isArmed(): boolean {
    return this.armed;
  }

  reset(): void {
    this.armed = true;
    this.lastTriggerMs = -Infinity;
  }
}
