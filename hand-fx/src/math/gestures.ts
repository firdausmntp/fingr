import { FINGER_NAMES, GESTURE_THRESHOLDS } from "../config";

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export type FingersUpTuple = [boolean, boolean, boolean, boolean, boolean];

export interface EnabledFxFlags {
  hearts: boolean; rain: boolean; disco: boolean; aura?: boolean; confetti?: boolean;
  rasengan?: boolean; chidori?: boolean; bunshin?: boolean; kamehameha?: boolean; portal?: boolean;
}

export interface HeartAnchor { nx: number; ny: number; spawnCount: number; }
export interface PalmAnchor { nx: number; ny: number; }
export interface HandDebugSummary {
  wristNx: number; wristNy: number; sideLabel: "Kiri" | "Kanan";
  fingerCount: number; activeFingerNames: string[]; gestureLabel: string;
}

export interface GestureFrameSummary {
  rainPower: 0 | 1 | 2; heartPower: 0 | 1 | 2; discoPower: 0 | 1 | 2;
  auraPower: 0 | 1 | 2; confettiPower: 0 | 1 | 2;
  rasenganPower: 0 | 1 | 2; chidoriPower: 0 | 1 | 2; bunshinPower: 0 | 1 | 2;
  kamehamehaPower: 0 | 1 | 2; portalPower: 0 | 1 | 2;
  heartAnchors: HeartAnchor[]; auraAnchors: PalmAnchor[]; confettiAnchors: PalmAnchor[];
  palmAnchors: PalmAnchor[]; rasenganAnchors: PalmAnchor[]; chidoriAnchors: PalmAnchor[];
  portalAnchors: PalmAnchor[]; beamEndpoints: [PalmAnchor, PalmAnchor] | null;
  hands: HandDebugSummary[];
}

const MCPS = [2, 5, 9, 13, 17] as const;
const PIPS = [3, 6, 10, 14, 18] as const;
const TIPS = [4, 8, 12, 16, 20] as const;

export function dist2D(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function handSize(lm: readonly Landmark[]): number {
  const wrist = lm[0];
  const middleMcp = lm[9];
  if (!wrist || !middleMcp) return 1e-6;
  return dist2D(wrist, middleMcp) + 1e-6;
}

function isFingerExtendedPose(lm: readonly Landmark[], fingerIndex: 1 | 2 | 3 | 4): boolean {
  const wrist = lm[0];
  const mcp = lm[MCPS[fingerIndex]];
  const pip = lm[PIPS[fingerIndex]];
  const tip = lm[TIPS[fingerIndex]];
  if (!wrist || !pip || !tip) return false;
  if (!mcp) return dist2D(tip, wrist) > dist2D(pip, wrist);

  const v1x = pip.x - mcp.x;
  const v1y = pip.y - mcp.y;
  const v2x = tip.x - pip.x;
  const v2y = tip.y - pip.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 > 1e-4 && l2 > 1e-4) {
    const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
    if (cos > 0.35 && dist2D(tip, mcp) > dist2D(pip, mcp) * 1.28) return true;
  }
  return dist2D(tip, wrist) > dist2D(pip, wrist) * 1.08 && dist2D(tip, mcp) > dist2D(pip, mcp) * 1.15;
}

export function fingersUp(lm: readonly Landmark[]): FingersUpTuple {
  const thumbTip = lm[4];
  const thumbIp = lm[3];
  const pinkyMcp = lm[17];
  const thumbUp =
    thumbTip && thumbIp && pinkyMcp
      ? dist2D(thumbTip, pinkyMcp) > dist2D(thumbIp, pinkyMcp)
      : false;

  return [
    thumbUp,
    isFingerExtendedPose(lm, 1),
    isFingerExtendedPose(lm, 2),
    isFingerExtendedPose(lm, 3),
    isFingerExtendedPose(lm, 4),
  ];
}

export function isThumbDown(lm: readonly Landmark[], up: FingersUpTuple): boolean {
  const thumbTip = lm[4];
  const thumbIp = lm[3];
  const thumbMcp = lm[2];
  const indexMcp = lm[5];
  if (!thumbTip || !thumbIp || !thumbMcp || !indexMcp) return false;

  const size = handSize(lm);
  const othersFolded = !up[1] && !up[2] && !up[3] && !up[4];
  const pointingDown = thumbTip.y > thumbIp.y && thumbIp.y >= thumbMcp.y;
  const belowKnuckle = thumbTip.y > indexMcp.y + GESTURE_THRESHOLDS.thumbDownBelowKnuckleRatio * size;
  const verticalBias = Math.abs(thumbTip.y - thumbMcp.y) > Math.abs(thumbTip.x - thumbMcp.x) * 0.72;

  return othersFolded && pointingDown && belowKnuckle && verticalBias;
}

export function isFingerHeart(lm: readonly Landmark[], up: FingersUpTuple): boolean {
  const thumbTip = lm[4];
  const indexTip = lm[8];
  if (!thumbTip || !indexTip) return false;
  const close = dist2D(thumbTip, indexTip) < GESTURE_THRESHOLDS.fingerHeartMaxRatio * handSize(lm);
  return close && !up[3] && !up[4];
}

export function isRock(up: FingersUpTuple): boolean {
  return up[1] && up[4] && !up[2] && !up[3];
}

export function isOpenPalmAura(up: FingersUpTuple): boolean {
  return up[0] && up[1] && up[2] && up[3] && up[4];
}

export function isVictoryConfetti(lm: readonly Landmark[], up: FingersUpTuple): boolean {
  const iTip = lm[8];
  const mTip = lm[12];
  if (!iTip || !mTip) return false;
  const spreadOk = dist2D(iTip, mTip) > GESTURE_THRESHOLDS.victorySpreadMinRatio * handSize(lm);
  return up[1] && up[2] && !up[3] && !up[4] && spreadOk;
}

export function isRasenganClaw(up: FingersUpTuple): boolean {
  return up[1] && up[2] && up[3] && !up[4];
}

export function isChidoriPoint(up: FingersUpTuple): boolean {
  return up[1] && !up[2] && !up[3] && !up[4];
}

export function isPortalSign(lm: readonly Landmark[], up: FingersUpTuple): boolean {
  const thumb = lm[4];
  const middle = lm[12];
  if (!thumb || !middle) return false;
  return dist2D(thumb, middle) < 0.48 * handSize(lm) && up[3] && up[4];
}

export function twoHandBunshinSeal(hands: readonly (readonly Landmark[])[]): PalmAnchor | null {
  const a = hands[0]; const b = hands[1];
  if (!a || !b || !a[8] || !b[8]) return null;
  const upA = fingersUp(a); const upB = fingersUp(b);
  if (!upA[1] || !upB[1] || upA[4] || upB[4]) return null;
  const ref = (handSize(a) + handSize(b)) * 0.5;
  if (dist2D(a[8], b[8]) < 0.68 * ref) {
    return { nx: (a[8].x + b[8].x) * 0.5, ny: (a[8].y + b[8].y) * 0.5 };
  }
  return null;
}

export function twoHandKamehameha(hands: readonly (readonly Landmark[])[]): [PalmAnchor, PalmAnchor] | null {
  const a = hands[0]; const b = hands[1];
  if (!a || !b) return null;
  const cntA = fingersUp(a).filter(Boolean).length;
  const cntB = fingersUp(b).filter(Boolean).length;
  if (cntA < 3 || cntB < 3) return null;
  const pa = a[9] ?? a[0]; const pb = b[9] ?? b[0];
  if (!pa || !pb) return null;
  const ref = (handSize(a) + handSize(b)) * 0.5;
  if (dist2D(pa, pb) < 1.25 * ref) {
    return [{ nx: pa.x, ny: pa.y }, { nx: pb.x, ny: pb.y }];
  }
  return null;
}

export function twoHandHeart(hands: readonly (readonly Landmark[])[]): { nx: number; ny: number } | null {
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
  let rainCount = 0; let heartCount = 0; let discoCount = 0; let auraCount = 0; let confettiCount = 0;
  let rasenganCount = 0; let chidoriCount = 0; let bunshinCount = 0; let kameCount = 0; let portalCount = 0;

  const heartAnchors: HeartAnchor[] = [];
  const auraAnchors: PalmAnchor[] = [];
  const confettiAnchors: PalmAnchor[] = [];
  const palmAnchors: PalmAnchor[] = [];
  const rasenganAnchors: PalmAnchor[] = [];
  const chidoriAnchors: PalmAnchor[] = [];
  const portalAnchors: PalmAnchor[] = [];
  const summaries: HandDebugSummary[] = [];

  const twoHandCenter = enabled.hearts ? twoHandHeart(hands) : null;
  const bunshinCenter = !twoHandCenter && enabled.bunshin ? twoHandBunshinSeal(hands) : null;
  const beamEndpoints = !twoHandCenter && !bunshinCenter && enabled.kamehameha ? twoHandKamehameha(hands) : null;
  if (bunshinCenter) bunshinCount = 2;
  if (beamEndpoints) kameCount = 2;

  for (let i = 0; i < hands.length; i += 1) {
    const lm = hands[i];
    if (!lm) continue;
    const up = fingersUp(lm);
    const activeNames: string[] = [];
    let fingerCount = 0;
    for (let f = 0; f < 5; f += 1) { if (up[f]) { fingerCount += 1; activeNames.push(FINGER_NAMES[f]!); } }

    const palm = lm[9] ?? lm[0] ?? { x: 0.5, y: 0.5 };
    palmAnchors.push({ nx: palm.x, ny: palm.y });
    let gestureLabel = "";
    if (twoHandCenter && enabled.hearts) {
      heartCount += 1; gestureLabel = "Love 2 tangan";
    } else if (bunshinCenter && enabled.bunshin) {
      gestureLabel = "Kage Bunshin";
    } else if (beamEndpoints && enabled.kamehameha) {
      gestureLabel = "Kamehameha";
    } else if (enabled.portal && isPortalSign(lm, up)) {
      portalCount += 1; portalAnchors.push({ nx: palm.x, ny: palm.y }); gestureLabel = "Portal";
    } else if (enabled.hearts && isFingerHeart(lm, up)) {
      heartCount += 1;
      const t4 = lm[4]; const t8 = lm[8];
      if (t4 && t8) heartAnchors.push({ nx: (t4.x + t8.x) * 0.5, ny: (t4.y + t8.y) * 0.5, spawnCount: 2 });
      gestureLabel = "Love";
    } else if (enabled.rain && isThumbDown(lm, up)) {
      rainCount += 1; gestureLabel = "Jempol bawah";
    } else if (enabled.disco && isRock(up)) {
      discoCount += 1; gestureLabel = "Metal";
    } else if (enabled.rasengan && isRasenganClaw(up)) {
      rasenganCount += 1; rasenganAnchors.push({ nx: palm.x, ny: palm.y }); gestureLabel = "Rasengan";
    } else if (enabled.chidori && isChidoriPoint(up)) {
      chidoriCount += 1; const tip = lm[8] ?? palm; chidoriAnchors.push({ nx: tip.x, ny: tip.y }); gestureLabel = "Chidori";
    } else if (enabled.aura && isOpenPalmAura(up)) {
      auraCount += 1; auraAnchors.push({ nx: palm.x, ny: palm.y }); gestureLabel = "Api Aura";
    } else if (enabled.confetti && isVictoryConfetti(lm, up)) {
      confettiCount += 1;
      const t8 = lm[8] ?? palm; const t12 = lm[12] ?? palm;
      confettiAnchors.push({ nx: (t8.x + t12.x) * 0.5, ny: (t8.y + t12.y) * 0.5 }); gestureLabel = "Konfeti";
    }

    const rawSide = handedness[i];
    const sideLabel: "Kiri" | "Kanan" = rawSide === "Left" ? "Kanan" : "Kiri";
    const wrist = lm[0] ?? { x: 0.5, y: 0.5 };
    summaries.push({ wristNx: wrist.x, wristNy: wrist.y, sideLabel, fingerCount, activeFingerNames: activeNames, gestureLabel });
  }

  if (twoHandCenter) heartAnchors.push({ nx: twoHandCenter.nx, ny: twoHandCenter.ny, spawnCount: 4 });

  return {
    rainPower: Math.min(2, rainCount) as 0 | 1 | 2,
    heartPower: Math.min(2, heartCount) as 0 | 1 | 2,
    discoPower: Math.min(2, discoCount) as 0 | 1 | 2,
    auraPower: Math.min(2, auraCount) as 0 | 1 | 2,
    confettiPower: Math.min(2, confettiCount) as 0 | 1 | 2,
    rasenganPower: Math.min(2, rasenganCount) as 0 | 1 | 2,
    chidoriPower: Math.min(2, chidoriCount) as 0 | 1 | 2,
    bunshinPower: Math.min(2, bunshinCount) as 0 | 1 | 2,
    kamehamehaPower: Math.min(2, kameCount) as 0 | 1 | 2,
    portalPower: Math.min(2, portalCount) as 0 | 1 | 2,
    heartAnchors, auraAnchors, confettiAnchors, palmAnchors, rasenganAnchors, chidoriAnchors, portalAnchors, beamEndpoints,
    hands: summaries,
  };
}
