import { FX_TIMING, type FxMode } from "../config";
import type { EnabledFxFlags, GestureFrameSummary, Landmark } from "../math/gestures";
import { projectNormalizedPoint } from "../math/projection";

export type FxTimingMap = Record<Exclude<FxMode, "auto">, number>;
export type FxPowerMap = Record<Exclude<FxMode, "auto">, number>;

export function createZeroFxMap(val = 1): FxPowerMap {
  return {
    rasengan: val, chidori: val, bunshin: val, kamehameha: val, portal: val,
    hearts: val, rain: val, disco: val, aura: val, confetti: val,
  };
}

export function buildEnabledFlags(mode: FxMode): EnabledFxFlags {
  const all = mode === "auto";
  return {
    hearts: all || mode === "hearts", rain: all || mode === "rain", disco: all || mode === "disco",
    aura: all || mode === "aura", confetti: all || mode === "confetti",
    rasengan: all || mode === "rasengan", chidori: all || mode === "chidori",
    bunshin: all || mode === "bunshin", kamehameha: all || mode === "kamehameha", portal: all || mode === "portal",
  };
}

export function recordGestureSeen(summary: GestureFrameSummary, nowMs: number, seen: FxTimingMap, pwr: FxPowerMap): void {
  const entries: ReadonlyArray<[Exclude<FxMode, "auto">, number]> = [
    ["hearts", summary.heartAnchors.length > 0 ? Math.max(1, summary.heartPower) : summary.heartPower],
    ["rain", summary.rainPower], ["disco", summary.discoPower], ["aura", summary.auraPower], ["confetti", summary.confettiPower],
    ["rasengan", summary.rasenganPower], ["chidori", summary.chidoriPower], ["bunshin", summary.bunshinPower],
    ["kamehameha", summary.kamehamehaPower], ["portal", summary.portalPower],
  ];
  for (const [k, v] of entries) {
    if (v > 0) { seen[k] = nowMs; pwr[k] = v; }
  }
}

export function isFxActive(fxMode: FxMode, key: Exclude<FxMode, "auto">, nowMs: number, seen: FxTimingMap): boolean {
  return fxMode === key || (fxMode === "auto" && nowMs - seen[key] < FX_TIMING.holdTimeMs);
}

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
