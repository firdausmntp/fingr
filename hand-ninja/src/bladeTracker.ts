import type { HandLandmarkerResult } from "@mediapipe/tasks-vision";
import { SLICER_CONFIG } from "./config";
import { Point2DFilter } from "./math/oneEuroFilter";
import { projectNormalizedPoint } from "./math/projection";
import type { BladeSegment } from "./math/slicerSim";
import type { BladeCursor, BladeTrailPoint } from "./render/slicerRenderer";

interface HandTrackSlot {
  id: string;
  filter: Point2DFilter;
  trail: BladeTrailPoint[];
  skeleton: { x: number; y: number }[];
  lastX: number;
  lastY: number;
  lastSeenMs: number;
  color: string;
}

export function trimBladeTrail(trail: BladeTrailPoint[], nowMs: number): void {
  while (trail.length > 16 || (trail[0] && nowMs - trail[0].tMs > 190)) {
    trail.shift();
  }
}

export function appendBladePoint(
  trail: BladeTrailPoint[],
  x: number,
  y: number,
  nowMs: number,
  maxJumpPx: number,
  segmentsOut: BladeSegment[],
): boolean {
  const prev = trail[trail.length - 1];
  if (prev) {
    const dtMs = nowMs - prev.tMs;
    const dist = Math.hypot(x - prev.x, y - prev.y);
    if (dtMs > 340 || dist > maxJumpPx) {
      trail.length = 0;
    } else if (dist >= 1.5) {
      const speedPxPerSec = dist / Math.max(0.004, dtMs / 1000);
      segmentsOut.push({ x1: prev.x, y1: prev.y, x2: x, y2: y, speedPxPerSec });
      trail.push({ x, y, tMs: nowMs });
      trimBladeTrail(trail, nowMs);
      return speedPxPerSec >= SLICER_CONFIG.minSliceSpeedPxPerSec;
    } else {
      return false;
    }
  }
  trail.push({ x, y, tMs: nowMs });
  trimBladeTrail(trail, nowMs);
  return false;
}

export class HandBladeTracker {
  private readonly slots: HandTrackSlot[] = [0, 1].map((idx) => ({
    id: `hand-${idx}`,
    filter: new Point2DFilter(
      {
        minCutoff: SLICER_CONFIG.oneEuroMinCutoff,
        beta: SLICER_CONFIG.oneEuroBeta,
        dCutoff: SLICER_CONFIG.oneEuroDCutoff,
      },
      SLICER_CONFIG.trackingLostResetMs,
    ),
    trail: [],
    skeleton: [],
    lastX: 0,
    lastY: 0,
    lastSeenMs: -Infinity,
    color: idx === 0 ? "#22d3ee" : "#ff5a1f",
  }));

  reset(): void {
    for (const s of this.slots) {
      s.filter.reset();
      s.trail.length = 0;
      s.skeleton = [];
      s.lastSeenMs = -Infinity;
    }
  }

  update(
    res: HandLandmarkerResult | null,
    videoWidth: number,
    videoHeight: number,
    width: number,
    height: number,
    nowMs: number,
    segmentsOut: BladeSegment[],
    cursorsOut: BladeCursor[],
  ): { activeHandsCount: number; anyFastSlash: boolean } {
    const maxJumpPx = Math.max(width, height) * 0.85;
    let anyFastSlash = false;

    if (res) {
      const vw = videoWidth || 1280;
      const vh = videoHeight || 720;
      const usedSlots = new Set<HandTrackSlot>();

      for (const lm of res.landmarks) {
        const tip = lm[8];
        if (!tip) continue;
        const projTip = projectNormalizedPoint(tip.x, tip.y, {
          videoWidth: vw,
          videoHeight: vh,
          viewportWidth: width,
          viewportHeight: height,
          fit: "cover",
          mirrored: true,
        });
        if (!projTip) continue;

        let chosen: HandTrackSlot | undefined;
        let bestDist = Infinity;
        for (const slot of this.slots) {
          if (usedSlots.has(slot)) continue;
          if (nowMs - slot.lastSeenMs <= SLICER_CONFIG.trackingLostResetMs) {
            const d = Math.hypot(projTip.x - slot.lastX, projTip.y - slot.lastY);
            if (d < bestDist) {
              bestDist = d;
              chosen = slot;
            }
          }
        }
        if (!chosen) chosen = this.slots.find((s) => !usedSlots.has(s));
        if (!chosen) continue;
        usedSlots.add(chosen);

        const smooth = chosen.filter.filter(projTip.x, projTip.y, nowMs);
        chosen.lastX = smooth.x;
        chosen.lastY = smooth.y;
        chosen.lastSeenMs = nowMs;

        chosen.skeleton = [0, 5, 6, 7, 8]
          .map((idx) => lm[idx])
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) =>
            projectNormalizedPoint(p.x, p.y, {
              videoWidth: vw,
              videoHeight: vh,
              viewportWidth: width,
              viewportHeight: height,
              fit: "cover",
              mirrored: true,
            }),
          )
          .filter((p): p is { x: number; y: number } => p !== null);

        if (appendBladePoint(chosen.trail, smooth.x, smooth.y, nowMs, maxJumpPx, segmentsOut)) {
          anyFastSlash = true;
        }
      }
    }

    let activeHandsCount = 0;
    for (const slot of this.slots) {
      if (nowMs - slot.lastSeenMs > SLICER_CONFIG.trackingLostResetMs) {
        slot.trail.length = 0;
        slot.skeleton = [];
        continue;
      }
      activeHandsCount += 1;
      trimBladeTrail(slot.trail, nowMs);
      cursorsOut.push({
        id: slot.id,
        x: slot.lastX,
        y: slot.lastY,
        active: true,
        color: slot.color,
        trail: slot.trail,
        skeleton: slot.skeleton,
      });
    }

    return { activeHandsCount, anyFastSlash };
  }
}
