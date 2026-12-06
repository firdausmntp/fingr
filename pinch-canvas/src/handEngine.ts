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
  lastSeenMs: number;
  peaceSinceMs: number | null;
}

export interface HandStrokeCallbacks {
  onStrokeStart: () => void;
  onPaintSegment: (from: Point2D, to: Point2D, nowMs: number) => void;
  onNextColor: () => void;
}

export class PinchHandEngine {
  private readonly handStates = new Map<string, TrackedHandState>();

  private getState(key: string, nowMs: number): TrackedHandState {
    const existing = this.handStates.get(key);
    if (existing) return existing;
    const created: TrackedHandState = {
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
      lastSeenMs: nowMs,
      peaceSinceMs: null,
    };
    this.handStates.set(key, created);
    return created;
  }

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
    const usedKeys = new Set<string>();

    for (let i = 0; i < result.landmarks.length; i += 1) {
      const landmarks = result.landmarks[i];
      if (!landmarks) continue;
      const rawLabel = result.handednesses[i]?.[0]?.categoryName ?? `H${i}`;
      const key = usedKeys.has(rawLabel) ? `${rawLabel}_${i}` : rawLabel;
      usedKeys.add(key);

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

      const state = this.getState(key, nowMs);
      state.lastSeenMs = nowMs;
      const smoothed = state.filter.filter(projected.x, projected.y, nowMs);
      const wasPinching = state.pinch.isPinching();
      const isPinching = state.pinch.update(ratio, PINCH_CONFIG.enterRatio, PINCH_CONFIG.exitRatio);

      let peaceProgress = 0;
      if (!isPinching && isPeaceColorSwitchGesture(landmarks)) {
        if (state.peaceSinceMs === null) state.peaceSinceMs = nowMs;
        peaceProgress = (nowMs - state.peaceSinceMs) / PINCH_CONFIG.peaceHoldSwitchMs;
        if (peaceProgress >= 1) {
          cb.onNextColor();
          state.peaceSinceMs = nowMs + 320;
          peaceProgress = 0;
        }
      } else {
        state.peaceSinceMs = null;
      }

      if (isPinching && !wasPinching) {
        cb.onStrokeStart();
        state.lastPoint = smoothed;
        cb.onPaintSegment(smoothed, smoothed, nowMs);
      } else if (isPinching && wasPinching) {
        const prev = state.lastPoint ?? smoothed;
        const jump = Math.hypot(smoothed.x - prev.x, smoothed.y - prev.y);
        const safeFrom = jump > PINCH_CONFIG.maxStrokeJumpPx ? smoothed : prev;
        cb.onPaintSegment(safeFrom, smoothed, nowMs);
        state.lastPoint = smoothed;
      } else {
        state.lastPoint = null;
      }

      cursors.push({ x: smoothed.x, y: smoothed.y, pinching: isPinching, ratio, peaceProgress });
    }

    for (const [key, state] of this.handStates) {
      if (nowMs - state.lastSeenMs > PINCH_CONFIG.trackingLostResetMs) {
        state.filter.reset();
        state.pinch.reset();
        state.lastPoint = null;
        this.handStates.delete(key);
      }
    }
    return cursors;
  }

  clear(): void {
    this.handStates.clear();
  }
}
