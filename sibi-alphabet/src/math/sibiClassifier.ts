import { SIBI_SIGN_MAP, SIBI_SIGNS, type SibiCode, type SibiSignSpec } from "./sibiSigns";

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export interface HandPoseFeatures {
  fingers: [number, number, number, number];
  thumbOutRatio: number;
  thumbUpRatio: number;
  thumbIndexTouchRatio: number;
  indexMiddleSpreadRatio: number;
  allTipsSpanRatio: number;
}

export interface SibiClassificationResult {
  bestCode: SibiCode;
  bestScore: number;
  scores: Record<SibiCode, number>;
}

const FINGER_JOINTS: readonly [number, number, number][] = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
];

function dist(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function fingerExtensionScore(lm: readonly Landmark[], mcpIdx: number, pipIdx: number, tipIdx: number): number {
  const wrist = lm[0];
  const mcp = lm[mcpIdx];
  const pip = lm[pipIdx];
  const tip = lm[tipIdx];
  if (!wrist || !mcp || !pip || !tip) return 0;

  const v1x = pip.x - mcp.x;
  const v1y = pip.y - mcp.y;
  const v2x = tip.x - pip.x;
  const v2y = tip.y - pip.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);

  let angleScore = 0;
  if (l1 > 1e-4 && l2 > 1e-4) {
    const cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
    angleScore = clamp01((cos + 0.1) / 1.02);
  }
  const mcpPip = dist(mcp, pip) + 1e-5;
  const distRatio = clamp01((dist(mcp, tip) / mcpPip - 0.95) / 0.85);
  const wristOut = dist(wrist, tip) > dist(wrist, pip) ? 1 : 0.25;
  return clamp01(angleScore * 0.55 + distRatio * 0.35 + wristOut * 0.1);
}

export function extractHandPoseFeatures(lm: readonly Landmark[]): HandPoseFeatures | null {
  const wrist = lm[0];
  const thumbCmc = lm[2];
  const thumbTip = lm[4];
  const indexMcp = lm[5];
  const indexTip = lm[8];
  const middleMcp = lm[9];
  const middleTip = lm[12];
  const pinkyMcp = lm[17];
  if (!wrist || !thumbCmc || !thumbTip || !indexMcp || !indexTip || !middleMcp || !middleTip || !pinkyMcp) {
    return null;
  }

  const palm = dist(wrist, middleMcp) + 1e-5;
  const fingers: [number, number, number, number] = [
    fingerExtensionScore(lm, ...FINGER_JOINTS[0]!),
    fingerExtensionScore(lm, ...FINGER_JOINTS[1]!),
    fingerExtensionScore(lm, ...FINGER_JOINTS[2]!),
    fingerExtensionScore(lm, ...FINGER_JOINTS[3]!),
  ];

  const thumbOutRatio = dist(thumbTip, pinkyMcp) / palm;
  const thumbUpRatio = (indexMcp.y - thumbTip.y) / palm;
  const thumbIndexTouchRatio = dist(thumbTip, indexTip) / palm;
  const indexMiddleSpreadRatio = dist(indexTip, middleTip) / palm;
  const tips = [lm[8], lm[12], lm[16], lm[20]].filter((t): t is Landmark => Boolean(t));
  let avgTipThumb = 0;
  for (const t of tips) avgTipThumb += dist(t, thumbTip) / palm;
  const allTipsSpanRatio = tips.length > 0 ? avgTipThumb / tips.length : 1;

  return {
    fingers,
    thumbOutRatio,
    thumbUpRatio,
    thumbIndexTouchRatio,
    indexMiddleSpreadRatio,
    allTipsSpanRatio,
  };
}

function scoreThumbMode(f: HandPoseFeatures, spec: SibiSignSpec): number {
  switch (spec.thumbMode) {
    case "side":
      return clamp01(1 - Math.abs(f.thumbOutRatio - 0.92) / 0.55);
    case "tucked":
      return clamp01((1.02 - f.thumbOutRatio) / 0.42);
    case "out":
      return clamp01((f.thumbOutRatio - 0.85) / 0.55);
    case "touchIndex":
      return clamp01((0.58 - f.thumbIndexTouchRatio) / 0.36);
    case "up":
      return clamp01((f.thumbUpRatio - 0.15) / 0.52);
  }
}

function scoreSpecialConstraint(f: HandPoseFeatures, spec: SibiSignSpec): number {
  switch (spec.special) {
    case "open_circle": {
      const gap = clamp01((f.thumbIndexTouchRatio - 0.25) / 0.45);
      const curve = clamp01((1.35 - f.allTipsSpanRatio) / 0.65);
      return gap * 0.65 + curve * 0.35;
    }
    case "pinch_circle": {
      const close = clamp01((0.55 - f.thumbIndexTouchRatio) / 0.35);
      const tipsGroup = clamp01((0.92 - f.allTipsSpanRatio) / 0.45);
      return close * 0.65 + tipsGroup * 0.35;
    }
    case "together_uv":
      return clamp01((0.46 - f.indexMiddleSpreadRatio) / 0.24);
    case "spread_uv":
      return clamp01((f.indexMiddleSpreadRatio - 0.24) / 0.34);
    default:
      return 1;
  }
}

export function scoreSibiSign(f: HandPoseFeatures, code: SibiCode): number {
  const spec = SIBI_SIGN_MAP.get(code);
  if (!spec) return 0;

  let fingerMatch = 0;
  for (let i = 0; i < 4; i += 1) {
    const diff = Math.abs(f.fingers[i]! - spec.expectedFingers[i]!);
    fingerMatch += clamp01(1 - diff * 1.18);
  }
  fingerMatch /= 4;

  const thumbScore = scoreThumbMode(f, spec);
  const specialScore = scoreSpecialConstraint(f, spec);
  const raw = spec.special
    ? fingerMatch * 0.54 + thumbScore * 0.24 + specialScore * 0.22
    : fingerMatch * 0.72 + thumbScore * 0.28;
  return clamp01(raw);
}

export function classifyBestSibiSign(lm: readonly Landmark[]): SibiClassificationResult | null {
  const features = extractHandPoseFeatures(lm);
  if (!features) return null;

  const scores = {} as Record<SibiCode, number>;
  let bestCode: SibiCode = "A";
  let bestScore = -1;

  for (const spec of SIBI_SIGNS) {
    const s = scoreSibiSign(features, spec.code);
    scores[spec.code] = s;
    if (s > bestScore) {
      bestScore = s;
      bestCode = spec.code;
    }
  }

  return { bestCode, bestScore, scores };
}
