import type { HandLandmarkerResult } from "@mediapipe/tasks-vision";
import { DRUM_PADS, STRIKE_PHYSICS, type DrumPadSpec } from "./config";
import {
  createStickState,
  stepStickAgainstPads,
  type PadPixelRect,
  type StickState,
} from "./math/drumTrigger";
import { Point2DFilter } from "./math/oneEuroFilter";
import { projectNormalizedPoint } from "./math/projection";
import type { StickVisual } from "./render/stageRenderer";

interface TipTracker {
  filter: Point2DFilter;
  state: StickState;
  lastPoint: { x: number; y: number } | null;
}

interface DrumHandSlot {
  slotIndex: number;
  wristX: number;
  wristY: number;
  lastSeenMs: number;
  tips: Map<number, TipTracker>;
}

export class DrumHandTracker {
  private readonly slots: DrumHandSlot[] = [0, 1].map((slotIndex) => ({
    slotIndex,
    wristX: 0,
    wristY: 0,
    lastSeenMs: -Infinity,
    tips: new Map(),
  }));

  reset(): void {
    for (const slot of this.slots) {
      slot.lastSeenMs = -Infinity;
      for (const tip of slot.tips.values()) {
        tip.filter.reset();
        tip.state.prevY = null;
        tip.state.prevTs = null;
        tip.lastPoint = null;
      }
      slot.tips.clear();
    }
  }

  private getOrCreateTip(slot: DrumHandSlot, tipIdx: number): TipTracker {
    let tracker = slot.tips.get(tipIdx);
    if (!tracker) {
      tracker = {
        filter: new Point2DFilter(
          {
            minCutoff: STRIKE_PHYSICS.oneEuroMinCutoff,
            beta: STRIKE_PHYSICS.oneEuroBeta,
            dCutoff: STRIKE_PHYSICS.oneEuroDCutoff,
          },
          STRIKE_PHYSICS.trackingLostResetMs,
        ),
        state: createStickState(),
        lastPoint: null,
      };
      slot.tips.set(tipIdx, tracker);
    }
    return tracker;
  }

  process(
    result: HandLandmarkerResult,
    videoWidth: number,
    videoHeight: number,
    viewportWidth: number,
    viewportHeight: number,
    nowMs: number,
    sticksPerHand: 2 | 4,
    padRects: readonly PadPixelRect[],
    onTriggerPad: (pad: DrumPadSpec, velocity: number, x: number, y: number) => void,
  ): StickVisual[] {
    const usedSlots = new Set<DrumHandSlot>();
    const visuals: StickVisual[] = [];
    const tipIndices = sticksPerHand === 4 ? [8, 12] : [8];
    const maxWristMatchDist = viewportWidth * 0.65;

    for (const hand of result.landmarks) {
      const wrist = hand?.[0];
      if (!hand || !wrist) continue;
      const projWrist = projectNormalizedPoint(wrist.x, wrist.y, {
        videoWidth,
        videoHeight,
        viewportWidth,
        viewportHeight,
        fit: "cover",
        mirrored: true,
      });
      if (!projWrist) continue;

      let chosen: DrumHandSlot | undefined;
      let bestDist = maxWristMatchDist;
      for (const slot of this.slots) {
        if (usedSlots.has(slot)) continue;
        if (nowMs - slot.lastSeenMs <= STRIKE_PHYSICS.trackingLostResetMs) {
          const d = Math.hypot(projWrist.x - slot.wristX, projWrist.y - slot.wristY);
          if (d < bestDist) {
            bestDist = d;
            chosen = slot;
          }
        }
      }
      if (!chosen) chosen = this.slots.find((s) => !usedSlots.has(s));
      if (!chosen) continue;
      usedSlots.add(chosen);
      chosen.wristX = projWrist.x;
      chosen.wristY = projWrist.y;
      chosen.lastSeenMs = nowMs;

      for (const tipIdx of tipIndices) {
        const lm = hand[tipIdx];
        if (!lm) continue;
        const projected = projectNormalizedPoint(lm.x, lm.y, {
          videoWidth,
          videoHeight,
          viewportWidth,
          viewportHeight,
          fit: "cover",
          mirrored: true,
        });
        if (!projected) continue;

        const tracker = this.getOrCreateTip(chosen, tipIdx);
        const smoothed = tracker.filter.filter(projected.x, projected.y, nowMs);
        if (tracker.lastPoint && Math.hypot(smoothed.x - tracker.lastPoint.x, smoothed.y - tracker.lastPoint.y) > 240) {
          tracker.state.prevY = smoothed.y;
          tracker.state.prevTs = nowMs;
        } else {
          const hit = stepStickAgainstPads(tracker.state, smoothed.x, smoothed.y, nowMs, padRects, STRIKE_PHYSICS);
          if (hit) {
            const padSpec = DRUM_PADS.find((p) => p.id === hit.padId);
            if (padSpec) onTriggerPad(padSpec, hit.velocity, hit.x, hit.y);
          }
        }
        tracker.lastPoint = smoothed;
        visuals.push({
          x: smoothed.x,
          y: smoothed.y,
          handIndex: chosen.slotIndex,
          fingerLabel: tipIdx === 8 ? "IDX" : "MID",
        });
      }
    }

    for (const slot of this.slots) {
      if (!usedSlots.has(slot) && nowMs - slot.lastSeenMs > STRIKE_PHYSICS.trackingLostResetMs) {
        for (const tip of slot.tips.values()) {
          tip.filter.reset();
          tip.state.prevY = null;
          tip.state.prevTs = null;
          tip.lastPoint = null;
        }
      }
    }
    return visuals;
  }
}
