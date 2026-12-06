import { describe, expect, it } from "bun:test";
import pkg from "../../package.json";
import { MEDIAPIPE_VERSION } from "../config";
import { BlinkEvoTracker, createSyntheticRig, extractFaceRig, nextEyeEvo, type FaceLandmark } from "./faceAnchors";

describe("anime-face rig math & version parity", () => {
  it("keeps @mediapipe/tasks-vision version aligned with config", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  it("evolves eyes sequentially on blink with hysteresis", () => {
    expect(nextEyeEvo("tomoe")).toBe("mangekyo");
    expect(nextEyeEvo("rinnegan")).toBe("tomoe");

    const tracker = new BlinkEvoTracker();
    expect(tracker.evaluate(0.6, 1000)).toEqual({ evolved: true, stage: "mangekyo", label: "Mangekyo" });
    expect(tracker.evaluate(0.65, 1100).evolved).toBe(false);
    expect(tracker.evaluate(0.1, 1600).evolved).toBe(false);
    expect(tracker.evaluate(0.58, 1700)).toEqual({ evolved: true, stage: "rinnegan", label: "Rinnegan" });
  });

  it("extracts projected rig anchors and builds synthetic fallback rig cleanly", () => {
    const lms: FaceLandmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    lms[468] = { x: 0.44, y: 0.42 };
    lms[473] = { x: 0.56, y: 0.42 };
    lms[33] = { x: 0.4, y: 0.42 };
    lms[133] = { x: 0.47, y: 0.42 };
    lms[234] = { x: 0.35, y: 0.5 };
    lms[454] = { x: 0.65, y: 0.5 };

    const rig = extractFaceRig(
      lms,
      [{ categoryName: "jawOpen", score: 0.55 }, { categoryName: "eyeBlinkLeft", score: 0.72 }],
      { videoWidth: 1280, videoHeight: 720, viewportWidth: 1280, viewportHeight: 720, fit: "cover", mirrored: true },
    );
    expect(rig).not.toBeNull();
    expect(rig!.jawOpen).toBeCloseTo(0.55, 2);
    expect(rig!.blinkScore).toBeCloseTo(0.72, 2);
    expect(rig!.leftEye.x).toBeGreaterThan(rig!.rightEye.x); // mirrored cover flips normalized x

    const syn = createSyntheticRig(1280, 720, 0.5, 0.5, true, 1);
    expect(syn.faceWidth).toBeGreaterThan(100);
    expect(syn.jawOpen).toBeGreaterThan(0.5);
  });
});
