import { describe, expect, it } from "bun:test";
import pkg from "../../package.json";
import { MEDIAPIPE_VERSION } from "../config";
import {
  buildSymmetryPoints,
  computeNormalizedPinchRatio,
  isPeaceColorSwitchGesture,
  PinchTracker,
  type LandmarkPoint,
} from "./pinch";
import { projectNormalizedPoint } from "./projection";

function makeHand(scale: number, pinchOffset: number): LandmarkPoint[] {
  const pts: LandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  pts[0] = { x: 0.5, y: 0.5 + 0.1 * scale };
  pts[9] = { x: 0.5, y: 0.5 - 0.1 * scale };
  pts[4] = { x: 0.48, y: 0.4 };
  pts[8] = { x: 0.48 + pinchOffset * scale, y: 0.4 };
  return pts;
}

describe("pinch-canvas math & config", () => {
  it("keeps MediaPipe package version aligned with WASM_BASE_URL version", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  it("computes scale-invariant normalized pinch ratio", () => {
    const near = makeHand(1.0, 0.05);
    const far = makeHand(0.4, 0.05);

    const rNear = computeNormalizedPinchRatio(near);
    const rFar = computeNormalizedPinchRatio(far);

    expect(rNear).not.toBeNull();
    expect(rFar).not.toBeNull();
    expect(rNear!).toBeCloseTo(rFar!, 5);
    expect(rNear!).toBeCloseTo(0.25, 4);
  });

  it("applies hysteresis band cleanly on PinchTracker", () => {
    const tracker = new PinchTracker();
    expect(tracker.update(0.35, 0.3, 0.42)).toBe(false);
    expect(tracker.update(0.28, 0.3, 0.42)).toBe(true);
    expect(tracker.update(0.37, 0.3, 0.42)).toBe(true);
    expect(tracker.update(0.45, 0.3, 0.42)).toBe(false);
  });

  it("generates mirror, 6-way mandala, and 12-way kaleidoscope symmetry points", () => {
    const center = { x: 500, y: 300 };
    const pt = { x: 600, y: 300 };

    const mirrored = buildSymmetryPoints(pt, center, "mirror");
    expect(mirrored).toEqual([
      { x: 600, y: 300 },
      { x: 400, y: 300 },
    ]);

    const mandala = buildSymmetryPoints(pt, center, "mandala");
    expect(mandala.length).toBe(6);
    expect(mandala[3]!.x).toBeCloseTo(400, 4);
    expect(mandala[3]!.y).toBeCloseTo(300, 4);

    const kaleido = buildSymmetryPoints(pt, center, "kaleidoscope");
    expect(kaleido.length).toBe(12);
    expect(kaleido[6]!.x).toBeCloseTo(400, 4);
  });

  it("detects peace gesture for hands-free color switching without triggering during pinch", () => {
    const peace: LandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
    peace[0] = { x: 0.5, y: 0.8 };
    peace[4] = { x: 0.44, y: 0.64 };
    peace[5] = { x: 0.47, y: 0.62 };
    peace[8] = { x: 0.45, y: 0.36 };
    peace[9] = { x: 0.5, y: 0.6 };
    peace[12] = { x: 0.54, y: 0.36 };
    peace[13] = { x: 0.53, y: 0.62 };
    peace[16] = { x: 0.53, y: 0.65 };
    peace[17] = { x: 0.56, y: 0.65 };
    peace[20] = { x: 0.56, y: 0.68 };

    expect(isPeaceColorSwitchGesture(peace)).toBe(true);
    // Bring thumb onto index -> pinching -> must NOT trigger peace color switch
    peace[4] = { x: 0.45, y: 0.37 };
    expect(isPeaceColorSwitchGesture(peace)).toBe(false);
  });

  it("projects normalized coordinates in cover mode with selfie mirror", () => {
    const p = projectNormalizedPoint(0, 0, {
      videoWidth: 1280,
      videoHeight: 720,
      viewportWidth: 1280,
      viewportHeight: 720,
      fit: "cover",
      mirrored: true,
    });
    expect(p).toEqual({ x: 1280, y: 0 });
  });
});
