import type { Point2D } from "./projection";

export interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

export type SymmetryMode = "off" | "mirror" | "mandala" | "kaleidoscope";

function dist2D(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Computes thumb-index (#4 <-> #8) distance normalized by palm span (#0 <-> #9)
 * so pinch sensitivity stays invariant across hand distance to camera.
 */
export function computeNormalizedPinchRatio(
  landmarks: readonly LandmarkPoint[],
): number | null {
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];

  if (!wrist || !thumbTip || !indexTip || !middleMcp) return null;

  const palmSpan = dist2D(wrist, middleMcp);
  if (!Number.isFinite(palmSpan) || palmSpan <= 1e-4) return null;

  const pinchDist = dist2D(thumbTip, indexTip);
  if (!Number.isFinite(pinchDist)) return null;

  return pinchDist / palmSpan;
}

export function computePinchMidpointNormalized(
  landmarks: readonly LandmarkPoint[],
): Point2D | null {
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  if (!thumbTip || !indexTip) return null;
  const x = (thumbTip.x + indexTip.x) * 0.5;
  const y = (thumbTip.y + indexTip.y) * 0.5;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function isBoneExtended(
  mcp: LandmarkPoint,
  pip: LandmarkPoint,
  tip: LandmarkPoint,
  wrist: LandmarkPoint,
): boolean {
  const v1x = pip.x - mcp.x;
  const v1y = pip.y - mcp.y;
  const v2x = tip.x - pip.x;
  const v2y = tip.y - pip.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 > 1e-4 && l2 > 1e-4) {
    const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
    if (cos > 0.45 && dist2D(mcp, tip) > dist2D(mcp, pip) * 1.32) return true;
  }
  return dist2D(wrist, tip) > dist2D(wrist, mcp) * 1.32;
}

/** Detects Victory / Peace gesture (index + middle extended, ring + pinky folded, unpinched) for hands-free color switch. */
export function isPeaceColorSwitchGesture(
  landmarks: readonly LandmarkPoint[],
): boolean {
  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const indexPip = landmarks[6];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  const middlePip = landmarks[10];
  const middleTip = landmarks[12];
  const ringMcp = landmarks[13];
  const ringTip = landmarks[16];
  const pinkyMcp = landmarks[17];
  const pinkyTip = landmarks[20];
  const thumbTip = landmarks[4];

  if (!wrist || !indexMcp || !indexTip || !middleMcp || !middleTip || !ringMcp || !ringTip || !pinkyMcp || !pinkyTip || !thumbTip) {
    return false;
  }

  const indexExt = isBoneExtended(indexMcp, indexPip ?? indexMcp, indexTip, wrist);
  const middleExt = isBoneExtended(middleMcp, middlePip ?? middleMcp, middleTip, wrist);
  const ringFolded = dist2D(wrist, ringTip) < dist2D(wrist, ringMcp) * 1.18;
  const pinkyFolded = dist2D(wrist, pinkyTip) < dist2D(wrist, pinkyMcp) * 1.18;
  const notPinching = dist2D(thumbTip, indexTip) > dist2D(wrist, middleMcp) * 0.42;

  return indexExt && middleExt && ringFolded && pinkyFolded && notPinching;
}

/** Hysteresis state machine for stable pinch start/hold/release transitions. */
export class PinchTracker {
  private active = false;

  update(ratio: number, enterRatio: number, exitRatio: number): boolean {
    if (!Number.isFinite(ratio)) return this.active;
    if (!this.active && ratio <= enterRatio) {
      this.active = true;
    } else if (this.active && ratio >= exitRatio) {
      this.active = false;
    }
    return this.active;
  }

  isPinching(): boolean {
    return this.active;
  }

  reset(): void {
    this.active = false;
  }
}

/** Generates transformed points for off, mirror 2x, mandala 6x, or kaleidoscope 12x mode. */
export function buildSymmetryPoints(
  point: Point2D,
  center: Point2D,
  mode: SymmetryMode,
): Point2D[] {
  if (mode === "off") return [point];

  const dx = point.x - center.x;
  const dy = point.y - center.y;

  if (mode === "mirror") {
    return [point, { x: center.x - dx, y: point.y }];
  }

  const sectors = mode === "kaleidoscope" ? 12 : 6;
  const points: Point2D[] = [];
  for (let i = 0; i < sectors; i += 1) {
    const theta = (i * Math.PI * 2) / sectors;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    points.push({
      x: center.x + dx * cos - dy * sin,
      y: center.y + dx * sin + dy * cos,
    });
  }
  return points;
}
