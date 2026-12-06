import type { Landmark } from "../math/gestures";
import { projectNormalizedPoint } from "../math/projection";

export function smoothLandmarks(prev: Landmark[][], next: Landmark[][]): Landmark[][] {
  if (prev.length !== next.length) return next;
  return next.map((hand, hi) => {
    const ph = prev[hi];
    if (!ph || ph.length !== hand.length) return hand;
    return hand.map((pt, idx) => {
      const old = ph[idx];
      if (!old) return pt;
      return { x: old.x * 0.45 + pt.x * 0.55, y: old.y * 0.45 + pt.y * 0.55, z: pt.z };
    });
  });
}

export function projectAnchors(
  videoEl: HTMLVideoElement,
  anchors: readonly { nx: number; ny: number }[],
  w: number,
  h: number,
): { x: number; y: number }[] {
  if (videoEl.videoWidth <= 0) return [];
  const res: { x: number; y: number }[] = [];
  for (const a of anchors) {
    const p = projectNormalizedPoint(a.nx, a.ny, {
      videoWidth: videoEl.videoWidth,
      videoHeight: videoEl.videoHeight,
      viewportWidth: w,
      viewportHeight: h,
      fit: "cover",
      mirrored: true,
    });
    if (p) res.push(p);
  }
  return res;
}
