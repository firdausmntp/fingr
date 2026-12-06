import { describe, expect, it } from "bun:test";
import pkg from "../../package.json";
import { MEDIAPIPE_VERSION } from "../config";
import {
  evaluateHandGestures,
  fingersUp,
  isFingerHeart,
  isRock,
  isThumbDown,
  twoHandHeart,
  type Landmark,
} from "./gestures";
import { projectNormalizedPoint } from "./projection";

function baseHand(offsetX = 0.5, offsetY = 0.7): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({
    x: offsetX,
    y: offsetY - 0.1,
  }));
  lm[0] = { x: offsetX, y: offsetY };
  lm[9] = { x: offsetX, y: offsetY - 0.2 }; // handSize ~= 0.2
  lm[17] = { x: offsetX + 0.08, y: offsetY - 0.16 };
  lm[5] = { x: offsetX - 0.08, y: offsetY - 0.18 };
  lm[2] = { x: offsetX - 0.08, y: offsetY - 0.08 };
  lm[3] = { x: offsetX - 0.1, y: offsetY - 0.12 };
  lm[4] = { x: offsetX - 0.11, y: offsetY - 0.16 };
  // Default curled 4 fingers (tip closer to wrist than pip)
  lm[6] = { x: offsetX - 0.06, y: offsetY - 0.22 };
  lm[8] = { x: offsetX - 0.06, y: offsetY - 0.12 };
  lm[10] = { x: offsetX, y: offsetY - 0.24 };
  lm[12] = { x: offsetX, y: offsetY - 0.13 };
  lm[14] = { x: offsetX + 0.05, y: offsetY - 0.22 };
  lm[16] = { x: offsetX + 0.05, y: offsetY - 0.12 };
  lm[18] = { x: offsetX + 0.09, y: offsetY - 0.2 };
  lm[20] = { x: offsetX + 0.09, y: offsetY - 0.11 };
  return lm;
}

describe("hand-fx config & gesture classifier", () => {
  it("keeps MediaPipe package version aligned with WASM_BASE_URL version", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  it("detects rock / metal gesture when index & pinky are extended", () => {
    const hand = baseHand();
    hand[8] = { x: 0.44, y: 0.35 };
    hand[20] = { x: 0.59, y: 0.38 };
    const up = fingersUp(hand);
    expect(up[1]).toBe(true);
    expect(up[4]).toBe(true);
    expect(up[2]).toBe(false);
    expect(up[3]).toBe(false);
    expect(isRock(up)).toBe(true);
  });

  it("detects finger heart when thumb & index touch and other 3 fingers fold", () => {
    const hand = baseHand();
    hand[4] = { x: 0.46, y: 0.42 };
    hand[8] = { x: 0.48, y: 0.42 };
    const up = fingersUp(hand);
    expect(isFingerHeart(hand, up)).toBe(true);
  });

  it("detects two-hand heart and merges anchors", () => {
    const left = baseHand(0.42, 0.7);
    const right = baseHand(0.58, 0.7);
    left[4] = { x: 0.49, y: 0.55 };
    right[4] = { x: 0.51, y: 0.55 };
    left[8] = { x: 0.49, y: 0.43 };
    right[8] = { x: 0.51, y: 0.43 };

    const center = twoHandHeart([left, right]);
    expect(center).not.toBeNull();
    expect(center!.nx).toBeCloseTo(0.5, 3);
    expect(center!.ny).toBeCloseTo(0.49, 3);
  });

  it("detects thumb down with folded fingers and 2x power for two hands", () => {
    const makeThumbDown = (ox: number): Landmark[] => {
      const h = baseHand(ox, 0.5);
      h[3] = { x: ox - 0.14, y: 0.42 }; // keep thumb inside folded wrt pinky
      h[4] = { x: ox - 0.08, y: 0.52 };
      h[2] = { x: ox - 0.08, y: 0.36 };
      h[3] = { x: ox - 0.08, y: 0.43 };
      h[5] = { x: ox - 0.04, y: 0.41 };
      h[8] = { x: ox + 0.06, y: 0.42 };
      return h;
    };

    const h1 = makeThumbDown(0.35);
    const h2 = makeThumbDown(0.65);
    expect(isThumbDown(h1, fingersUp(h1))).toBe(true);

    const summary = evaluateHandGestures([h1, h2], ["Left", "Right"], {
      hearts: true,
      rain: true,
      disco: true,
    });
    expect(summary.rainPower).toBe(2);
    expect(summary.discoPower).toBe(0);
  });

  it("respects enabledfx filters and projects cover coordinates cleanly", () => {
    const hand = baseHand();
    hand[8] = { x: 0.44, y: 0.35 };
    hand[20] = { x: 0.59, y: 0.38 };

    const filtered = evaluateHandGestures([hand], ["Right"], {
      hearts: true,
      rain: true,
      disco: false,
    });
    expect(filtered.discoPower).toBe(0);

    const pt = projectNormalizedPoint(0.25, 0.5, {
      videoWidth: 1280,
      videoHeight: 720,
      viewportWidth: 640,
      viewportHeight: 360,
      fit: "cover",
      mirrored: true,
    });
    expect(pt).toEqual({ x: 480, y: 180 });
  });
});
