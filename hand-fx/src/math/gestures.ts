import { FINGER_NAMES, GESTURE_THRESHOLDS } from "../config";

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export type FingersUpTuple = [boolean, boolean, boolean, boolean, boolean];

export interface EnabledFxFlags {
  hearts: boolean;
  rain: boolean;
  disco: boolean;
}

export interface HeartAnchor {
  nx: number;
  ny: number;
  spawnCount: number;
}

export interface HandDebugSummary {
  wristNx: number;
  wristNy: number;
  sideLabel: "Kiri" | "Kanan";
  fingerCount: number;
  activeFingerNames: string[];
  gestureLabel: string;
}

export interface GestureFrameSummary {
  rainPower: 0 | 1 | 2;
  heartPower: 0 | 1 | 2;
  discoPower: 0 | 1 | 2;
  heartAnchors: HeartAnchor[];
  hands: HandDebugSummary[];
}

const TIPS = [4, 8, 12, 16, 20] as const;
const PIPS = [2, 6, 10, 14, 18] as const;

export function dist2D(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function handSize(lm: readonly Landmark[]): number {
  const wrist = lm[0];
  const middleMcp = lm[9];
  if (!wrist || !middleMcp) return 1e-6;
  return dist2D(wrist, middleMcp) + 1e-6;
}

export function fingersUp(lm: readonly Landmark[]): FingersUpTuple {
  const wrist = lm[0];
  const thumbTip = lm[4];
  const thumbIp = lm[3];
  const pinkyMcp = lm[17];

  const thumbUp =
    thumbTip && thumbIp && pinkyMcp
      ? dist2D(thumbTip, pinkyMcp) > dist2D(thumbIp, pinkyMcp)
      : false;

  const result: boolean[] = [thumbUp];
  for (let i = 1; i < TIPS.length; i += 1) {
    const tip = lm[TIPS[i]!];
    const pip = lm[PIPS[i]!];
    result.push(Boolean(wrist && tip && pip && dist2D(tip, wrist) > dist2D(pip, wrist)));
  }

  return [
    Boolean(result[0]),
    Boolean(result[1]),
    Boolean(result[2]),
    Boolean(result[3]),
    Boolean(result[4]),
  ];
}

export function isThumbDown(lm: readonly Landmark[], up: FingersUpTuple): boolean {
  const thumbTip = lm[4];
  const thumbIp = lm[3];
  const thumbMcp = lm[2];
  const indexMcp = lm[5];
  const indexTip = lm[8];
  if (!thumbTip || !thumbIp || !thumbMcp || !indexMcp || !indexTip) return false;

  const size = handSize(lm);
  const othersFolded = !up[1] && !up[2] && !up[3] && !up[4];
  const pointingDown = thumbTip.y > thumbIp.y && thumbIp.y > thumbMcp.y;
  const belowKnuckle =
    thumbTip.y > indexMcp.y + GESTURE_THRESHOLDS.thumbDownBelowKnuckleRatio * size;
  const vertical =
    Math.abs(thumbTip.y - thumbMcp.y) > Math.abs(thumbTip.x - thumbMcp.x);
  const notTouchingIndex =
    dist2D(thumbTip, indexTip) > GESTURE_THRESHOLDS.thumbIndexMinSepRatio * size;

  return othersFolded && pointingDown && belowKnuckle && vertical && notTouchingIndex;
}

export function isFingerHeart(lm: readonly Landmark[], up: FingersUpTuple): boolean {
  const thumbTip = lm[4];
  const indexTip = lm[8];
  if (!thumbTip || !indexTip) return false;

  const close =
    dist2D(thumbTip, indexTip) <
    GESTURE_THRESHOLDS.fingerHeartMaxRatio * handSize(lm);
  return close && !up[2] && !up[3] && !up[4];
}

export function isRock(up: FingersUpTuple): boolean {
  return up[1] && up[4] && !up[2] && !up[3];
}

export function twoHandHeart(
  hands: readonly (readonly Landmark[])[],
): { nx: number; ny: number } | null {
  const a = hands[0];
  const b = hands[1];
  if (!a || !b) return null;
  const a4 = a[4];
  const a8 = a[8];
  const b4 = b[4];
  const b8 = b[8];
  if (!a4 || !a8 || !b4 || !b8) return null;

  const ref = (handSize(a) + handSize(b)) * 0.5;
  if (
    dist2D(a4, b4) < GESTURE_THRESHOLDS.twoHandHeartMaxRatio * ref &&
    dist2D(a8, b8) < GESTURE_THRESHOLDS.twoHandHeartMaxRatio * ref
  ) {
    return {
      nx: (a4.x + b4.x + a8.x + b8.x) * 0.25,
      ny: (a4.y + b4.y + a8.y + b8.y) * 0.25,
    };
  }
  return null;
}

export function evaluateHandGestures(
  hands: readonly (readonly Landmark[])[],
  handedness: readonly (string | undefined)[],
  enabled: EnabledFxFlags,
): GestureFrameSummary {
  let rainCount = 0;
  let heartCount = 0;
  let discoCount = 0;

  const heartAnchors: HeartAnchor[] = [];
  const summaries: HandDebugSummary[] = [];

  const twoHandCenter = enabled.hearts ? twoHandHeart(hands) : null;

  for (let i = 0; i < hands.length; i += 1) {
    const lm = hands[i];
    if (!lm) continue;
    const up = fingersUp(lm);
    const activeNames: string[] = [];
    let fingerCount = 0;
    for (let f = 0; f < 5; f += 1) {
      if (up[f]) {
        fingerCount += 1;
        activeNames.push(FINGER_NAMES[f]!);
      }
    }

    let gestureLabel = "";
    if (twoHandCenter && enabled.hearts) {
      heartCount += 1;
      gestureLabel = "Love 2 tangan";
    } else if (enabled.hearts && isFingerHeart(lm, up)) {
      heartCount += 1;
      const t4 = lm[4];
      const t8 = lm[8];
      if (t4 && t8) {
        heartAnchors.push({
          nx: (t4.x + t8.x) * 0.5,
          ny: (t4.y + t8.y) * 0.5,
          spawnCount: 2,
        });
      }
      gestureLabel = "Love";
    } else if (enabled.rain && isThumbDown(lm, up)) {
      rainCount += 1;
      gestureLabel = "Jempol bawah";
    } else if (enabled.disco && isRock(up)) {
      discoCount += 1;
      gestureLabel = "Metal";
    }

    const rawSide = handedness[i];
    // Raw webcam frame (not mirrored before MediaPipe): user's anatomical Left appears flipped on selfie view
    const sideLabel: "Kiri" | "Kanan" = rawSide === "Left" ? "Kanan" : "Kiri";
    const wrist = lm[0] ?? { x: 0.5, y: 0.5 };

    summaries.push({
      wristNx: wrist.x,
      wristNy: wrist.y,
      sideLabel,
      fingerCount,
      activeFingerNames: activeNames,
      gestureLabel,
    });
  }

  if (twoHandCenter) {
    heartAnchors.push({
      nx: twoHandCenter.nx,
      ny: twoHandCenter.ny,
      spawnCount: 4,
    });
  }

  return {
    rainPower: Math.min(2, rainCount) as 0 | 1 | 2,
    heartPower: Math.min(2, heartCount) as 0 | 1 | 2,
    discoPower: Math.min(2, discoCount) as 0 | 1 | 2,
    heartAnchors,
    hands: summaries,
  };
}
