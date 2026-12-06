import { PINCH_CONFIG } from "./config";
import { Point2DFilter } from "./math/oneEuroFilter";
import {
  computeNormalizedPinchRatio,
  computePinchMidpointNormalized,
  isPeaceColorSwitchGesture,
  PinchTracker,
} from "./math/pinch";
import { projectNormalizedPoint, type Point2D } from "./math/projection";
import type { HandCursorVisual } from "./render/canvasRenderer";
import type { HandVisionController } from "./vision";

interface TrackedHandState {
  filter: Point2DFilter;
  pinch: PinchTracker;
  lastPoint: Point2D | null;
  lastCursor: Point2D | null;
  lastSeenMs: number;
  peaceSinceMs: number | null;
}

export interface HandStrokeCallbacks {
  onStrokeStart: () => void;
  onPaintSegment: (from: Point2D, to: Point2D, nowMs: number) => void;
  onNextColor: () => void;
}

function makeSlot(): TrackedHandState {
  return {
    filter: new Point2DFilter(
      {
        minCutoff: PINCH_CONFIG.oneEuroMinCutoff,
        beta: PINCH_CONFIG.oneEuroBeta,
        dCutoff: PINCH_CONFIG.oneEuroDCutoff,
      },
      PINCH_CONFIG.trackingLostResetMs,
    ),
    pinch: new PinchTracker(),
    lastPoint: null,
    lastCursor: null,
    lastSeenMs: -Infinity,
    peaceSinceMs: null,
  };
}

export class PinchHandEngine {
  private readonly slots: TrackedHandState[] = [makeSlot(), makeSlot()];

  processFrame(
    vision: HandVisionController,
    videoEl: HTMLVideoElement,
    cssWidth: number,
    cssHeight: number,
    nowMs: number,
    cb: HandStrokeCallbacks,
  ): HandCursorVisual[] | null {
    const result = vision.detectFrame(videoEl);
    if (!result) return null;

    const cursors: HandCursorVisual[] = [];
    const usedSlots = new Set<TrackedHandState>();

    for (const landmarks of result.landmarks) {
      if (!landmarks) continue;
      const ratio = computeNormalizedPinchRatio(landmarks);
      const midpoint = computePinchMidpointNormalized(landmarks);
      if (ratio === null || !midpoint) continue;

      const projected = projectNormalizedPoint(midpoint.x, midpoint.y, {
        videoWidth: videoEl.videoWidth,
        videoHeight: videoEl.videoHeight,
        viewportWidth: cssWidth,
        viewportHeight: cssHeight,
        fit: "cover",
        mirrored: true,
      });
      if (!projected) continue;

      let chosen: TrackedHandState | undefined;
      let bestDist = 340;
      for (const slot of this.slots) {
        if (usedSlots.has(slot) || !slot.lastCursor) continue;
        if (nowMs - slot.lastSeenMs <= PINCH_CONFIG.trackingLostResetMs) {
          const d = Math.hypot(projected.x - slot.lastCursor.x, projected.y - slot.lastCursor.y);
          if (d < bestDist) {
            bestDist = d;
            chosen = slot;
          }
        }
      }
      if (!chosen) chosen = this.slots.find((s) => !usedSlots.has(s));
      if (!chosen) continue;
      usedSlots.add(chosen);

      chosen.lastSeenMs = nowMs;
      const smoothed = chosen.filter.filter(projected.x, projected.y, nowMs);
      chosen.lastCursor = smoothed;
      const wasPinching = chosen.pinch.isPinching();
      const isPinching = chosen.pinch.update(ratio, PINCH_CONFIG.enterRatio, PINCH_CONFIG.exitRatio);

      let peaceProgress = 0;
      if (!isPinching && isPeaceColorSwitchGesture(landmarks)) {
        if (chosen.peaceSinceMs === null) chosen.peaceSinceMs = nowMs;
        peaceProgress = (nowMs - chosen.peaceSinceMs) / PINCH_CONFIG.peaceHoldSwitchMs;
        if (peaceProgress >= 1) {
          cb.onNextColor();
          chosen.peaceSinceMs = nowMs + 320;
          peaceProgress = 0;
        }
      } else {
        chosen.peaceSinceMs = null;
      }

      if (isPinching && !wasPinching) {
        cb.onStrokeStart();
        chosen.lastPoint = smoothed;
        cb.onPaintSegment(smoothed, smoothed, nowMs);
      } else if (isPinching && wasPinching) {
        const prev = chosen.lastPoint ?? smoothed;
        const jump = Math.hypot(smoothed.x - prev.x, smoothed.y - prev.y);
        const safeFrom = jump > PINCH_CONFIG.maxStrokeJumpPx ? smoothed : prev;
        cb.onPaintSegment(safeFrom, smoothed, nowMs);
        chosen.lastPoint = smoothed;
      } else {
        chosen.lastPoint = null;
      }

      cursors.push({ x: smoothed.x, y: smoothed.y, pinching: isPinching, ratio, peaceProgress });
    }

    for (const slot of this.slots) {
      if (!usedSlots.has(slot) && nowMs - slot.lastSeenMs > PINCH_CONFIG.trackingLostResetMs) {
        slot.filter.reset();
        slot.pinch.reset();
        slot.lastPoint = null;
        slot.lastCursor = null;
        slot.peaceSinceMs = null;
      }
    }
    return cursors;
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.filter.reset();
      slot.pinch.reset();
      slot.lastPoint = null;
      slot.lastCursor = null;
      slot.lastSeenMs = -Infinity;
      slot.peaceSinceMs = null;
    }
  }
}
