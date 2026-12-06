import { describe, expect, it } from "bun:test";
import pkg from "../../package.json";
import { DrumBeatLooper, wrapLoopOffset } from "../audio/beatLooper";
import { DRUM_PADS, MEDIAPIPE_VERSION, STRIKE_PHYSICS } from "../config";
import { computeAverageLuma, resolveLightingProfile } from "../lighting";
import { computeEvenDimensions, computeRecordingDimensions, pickRecorderMime } from "../recorder";
import {
  computePadPixelRects,
  createStickState,
  stepStickAgainstPads,
} from "./drumTrigger";
import { OneEuroFilter, Point2DFilter } from "./oneEuroFilter";
import { projectNormalizedPoint } from "./projection";

describe("finger-drum-pad config & projection", () => {
  it("keeps MediaPipe package version aligned with WASM_BASE_URL version", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  it("projects mirrored cover coordinates accurately when aspect ratio differs", () => {
    // 16:9 video (1280x720) inside square 400x400 viewport with cover fit:
    // scale = 400/720 = 5/9 -> drawnWidth = 711.11, offsetX = -155.55
    const pt = projectNormalizedPoint(0.25, 0.5, {
      videoWidth: 1280,
      videoHeight: 720,
      viewportWidth: 400,
      viewportHeight: 400,
      fit: "cover",
      mirrored: true,
    });
    expect(pt).not.toBeNull();
    // mirrored x = 0.75 -> -155.555 + 0.75 * 711.111 = 377.777
    expect(pt!.x).toBeCloseTo(377.78, 1);
    expect(pt!.y).toBeCloseTo(200, 1);
  });

  it("rejects invalid dimensions or non-finite inputs", () => {
    expect(
      projectNormalizedPoint(Number.NaN, 0.5, {
        videoWidth: 1280,
        videoHeight: 720,
        viewportWidth: 800,
        viewportHeight: 600,
        fit: "cover",
        mirrored: true,
      }),
    ).toBeNull();
  });
});

describe("OneEuroFilter & Point2DFilter", () => {
  it("converges smoothly on steady targets and resets after tracking gap", () => {
    const filter = new OneEuroFilter({ minCutoff: 1.5, beta: 0.05, dCutoff: 1.0 });
    const a = filter.filter(100, 100);
    const b = filter.filter(102, 116);
    expect(a).toBe(100);
    expect(b).toBeGreaterThan(100);
    expect(b).toBeLessThan(102);

    const pFilter = new Point2DFilter(
      { minCutoff: 1.5, beta: 0.05, dCutoff: 1.0 },
      150,
    );
    pFilter.filter(10, 10, 1000);
    // After 500ms dropout (> 150ms), jumps immediately to new coordinates without lag
    const afterDropout = pFilter.filter(500, 400, 1500);
    expect(afterDropout).toEqual({ x: 500, y: 400 });
  });
});

describe("stepStickAgainstPads", () => {
  const rects = computePadPixelRects(DRUM_PADS, 1000, 600);
  const kickPad = rects.find((p) => p.id === "kick")!;
  const padCenterX = (kickPad.left + kickPad.right) * 0.5;
  const padCenterY = (kickPad.top + kickPad.bottom) * 0.5;

  it("triggers when moving downward inside a pad above threshold velocity", () => {
    const state = createStickState();
    const first = stepStickAgainstPads(
      state,
      padCenterX,
      kickPad.top - 20,
      1000,
      rects,
      STRIKE_PHYSICS,
    );
    expect(first).toBeNull();

    // +30px in 25ms => vy = 1200 px/s > minStrikeVelocityPxPerSec
    const hit = stepStickAgainstPads(
      state,
      padCenterX,
      padCenterY,
      1025,
      rects,
      STRIKE_PHYSICS,
    );
    expect(hit).not.toBeNull();
    expect(hit!.padId).toBe("kick");
    expect(hit!.velocity).toBe(1);
  });

  it("does not trigger on upward movement or resting finger, and rearms on lift", () => {
    const state = createStickState();
    // Moving upward into pad (vy < 0)
    stepStickAgainstPads(state, padCenterX, padCenterY + 30, 1000, rects, STRIKE_PHYSICS);
    const upward = stepStickAgainstPads(
      state,
      padCenterX,
      padCenterY,
      1020,
      rects,
      STRIKE_PHYSICS,
    );
    expect(upward).toBeNull();

    // Strike down -> triggers once
    const downHit = stepStickAgainstPads(
      state,
      padCenterX,
      padCenterY + 20,
      1040,
      rects,
      STRIKE_PHYSICS,
    );
    expect(downHit?.padId).toBe("kick");

    // Moving down again without lifting -> disarmed
    const stillInsideDown = stepStickAgainstPads(
      state,
      padCenterX,
      padCenterY + 35,
      1060,
      rects,
      STRIKE_PHYSICS,
    );
    expect(stillInsideDown).toBeNull();

    // Lift fast upward inside pad -> rearms
    stepStickAgainstPads(state, padCenterX, padCenterY + 10, 1080, rects, STRIKE_PHYSICS);

    // Wait past cooldown (115ms) while hovering, then strike downward fast -> triggers
    stepStickAgainstPads(state, padCenterX, padCenterY + 8, 1210, rects, STRIKE_PHYSICS);
    const secondHit = stepStickAgainstPads(
      state,
      padCenterX,
      padCenterY + 32,
      1230,
      rects,
      STRIKE_PHYSICS,
    );
    expect(secondHit?.padId).toBe("kick");
  });
});

describe("low-light camera enhancer math", () => {
  it("computes BT.709 luminance and activates auto low-light boost on dim frames", () => {
    const darkFrame = new Uint8ClampedArray([20, 24, 18, 255, 28, 30, 22, 255]);
    const brightFrame = new Uint8ClampedArray([180, 190, 175, 255, 200, 205, 195, 255]);

    const darkLuma = computeAverageLuma(darkFrame);
    const brightLuma = computeAverageLuma(brightFrame);
    expect(darkLuma).toBeLessThan(40);
    expect(brightLuma).toBeGreaterThan(170);

    expect(resolveLightingProfile("auto", darkLuma).needsBoost).toBe(true);
    expect(resolveLightingProfile("auto", darkLuma).badge).toBe("Auto Malam");
    expect(resolveLightingProfile("auto", brightLuma).needsBoost).toBe(false);
    expect(resolveLightingProfile("night", brightLuma).needsBoost).toBe(true);
  });
});

describe("recorder helpers & DrumBeatLooper", () => {
  it("computes bounded even and full-screen 1080p recording dimensions", () => {
    expect(computeEvenDimensions(1921, 1081, 1280)).toEqual({ width: 1280, height: 720 });
    expect(computeEvenDimensions(401, 299, 1280)).toEqual({ width: 400, height: 298 });
    expect(computeEvenDimensions(0, -10, 1280)).toEqual({ width: 1280, height: 720 });
    expect(computeRecordingDimensions(1280, 720)).toEqual({ width: 1920, height: 1080 });
    expect(computeRecordingDimensions(390, 844)).toEqual({ width: 1080, height: 1920 });
  });

  it("prefers explicit AAC mp4 and opus webm before bare silent-risk video/mp4", () => {
    const explicitMp4 = pickRecorderMime(
      true,
      (m) => m === "video/mp4;codecs=avc1.42E01E,mp4a.40.2" || m === "video/webm;codecs=vp9,opus",
    );
    expect(explicitMp4).toEqual({ mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" });

    const chromiumFallback = pickRecorderMime(true, (m) => m === "video/mp4" || m === "video/webm;codecs=vp9,opus");
    expect(chromiumFallback).toEqual({ mimeType: "video/webm;codecs=vp9,opus", ext: "webm" });

    const webmOnly = pickRecorderMime(false, (m) => m === "video/webm;codecs=vp9");
    expect(webmOnly).toEqual({ mimeType: "video/webm;codecs=vp9", ext: "webm" });

    expect(pickRecorderMime(true, () => false)).toEqual({ mimeType: "", ext: "webm" });
  });

  it("records, loops across cycles, overdubs, and clears hits in DrumBeatLooper", () => {
    expect(wrapLoopOffset(1250, 1000)).toBe(250);
    expect(wrapLoopOffset(-100, 1000)).toBe(900);

    const looper = new DrumBeatLooper();
    expect(looper.getState()).toBe("idle");
    expect(looper.toggle(1000)).toBe("recording");

    looper.recordHit("kick", 0.9, 1100);
    looper.recordHit("snare", 0.85, 1600);
    expect(looper.toggle(2000)).toBe("playing");
    expect(looper.getLoopLengthMs()).toBe(1000);
    expect(looper.getHitCount()).toBe(2);

    const fired: string[] = [];
    const onHit = (v: string) => fired.push(v);

    looper.tick(2090, onHit);
    expect(fired).toEqual([]);
    looper.tick(2150, onHit);
    expect(fired).toEqual(["kick"]);
    looper.tick(2650, onHit);
    expect(fired).toEqual(["kick", "snare"]);
    looper.tick(3120, onHit);
    expect(fired).toEqual(["kick", "snare", "kick"]);

    // Overdubbing an extra hit while playing increases hit count
    looper.recordHit("crash", 0.8, 3400);
    expect(looper.getHitCount()).toBe(3);

    expect(looper.toggle(3450)).toBe("idle");
    expect(looper.getHitCount()).toBe(0);
  });
});
