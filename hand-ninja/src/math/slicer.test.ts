import { describe, expect, test } from "bun:test";
import pkg from "../../package.json";
import { MEDIAPIPE_VERSION, SLICER_CONFIG } from "../config";
import {
  checkStartOrbSlice,
  createSlicerState,
  getStartOrbSpec,
  segmentHitsCircle,
  startSlicerRound,
  stepSlicerSim,
} from "./slicerSim";

describe("hand-ninja version parity", () => {
  test("MEDIAPIPE_VERSION matches installed @mediapipe/tasks-vision", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });
});

describe("segmentHitsCircle and Start Orb", () => {
  test("detects direct and grazing slashes while rejecting distant lines", () => {
    expect(segmentHitsCircle(100, 200, 300, 200, 200, 215, 24)).toBe(true);
    expect(segmentHitsCircle(100, 200, 300, 200, 200, 250, 24)).toBe(false);
  });

  test("slices Start Orb when blade crosses center and bursts into halves", () => {
    const orb = getStartOrbSpec(800, 600);
    expect(
      checkStartOrbSlice(800, 600, [
        { x1: orb.x - 60, y1: orb.y, x2: orb.x + 60, y2: orb.y, speedPxPerSec: 320 },
      ]),
    ).toBe(true);
    const state = createSlicerState("arcade", 0);
    startSlicerRound(state, "arcade", { x: orb.x, y: orb.y });
    expect(state.phase).toBe("playing");
    expect(state.halves.length).toBe(2);
  });
});

describe("stepSlicerSim gameplay", () => {
  test("ignores stationary jitter, cleaves on finger sweep, and protects warmup lives at score 0", () => {
    const state = createSlicerState("arcade", 0);
    startSlicerRound(state, "arcade");
    state.spawnTimerSec = 10;
    state.targets.push({
      id: 1,
      kind: "melon",
      x: 400,
      y: 660,
      vx: 0,
      vy: 100,
      radius: 32,
      rot: 0,
      vrot: 0,
      peaked: true,
    });

    // Missed orb while score === 0 does not deduct warmup life
    stepSlicerSim(state, 0.016, 800, 600, []);
    expect(state.lives).toBe(3);

    state.targets.push({
      id: 2,
      kind: "melon",
      x: 400,
      y: 300,
      vx: 0,
      vy: 0,
      radius: 32,
      rot: 0,
      vrot: 0,
      peaked: true,
    });

    const slowRes = stepSlicerSim(state, 0.016, 800, 600, [
      { x1: 350, y1: 300, x2: 450, y2: 300, speedPxPerSec: 40 },
    ]);
    expect(slowRes.slicedCount).toBe(0);

    const fastRes = stepSlicerSim(state, 0.016, 800, 600, [
      {
        x1: 350,
        y1: 305,
        x2: 450,
        y2: 305,
        speedPxPerSec: SLICER_CONFIG.minSliceSpeedPxPerSec + 180,
      },
    ]);
    expect(fastRes.slicedCount).toBe(1);
    expect(state.score).toBe(10);
  });

  test("awards combo bonus, deducts life on bomb, and lets remaining orbs fall out on gameover", () => {
    const state = createSlicerState("arcade", 0);
    startSlicerRound(state, "arcade");
    state.spawnTimerSec = 10;
    for (let i = 0; i < 3; i += 1) {
      state.targets.push({
        id: i + 1,
        kind: "ember",
        x: 200 + i * 60,
        y: 280,
        vx: 0,
        vy: 0,
        radius: 30,
        rot: 0,
        vrot: 0,
        peaked: true,
      });
    }

    const res = stepSlicerSim(state, 0.016, 800, 600, [
      { x1: 160, y1: 280, x2: 360, y2: 280, speedPxPerSec: 650 },
    ]);
    expect(res.comboTriggered).toBe(3);
    expect(state.score).toBe(15 * 3 + 15);

    state.lives = 1;
    state.targets.push(
      { id: 98, kind: "melon", x: 300, y: 200, vx: 0, vy: 120, radius: 30, rot: 0, vrot: 0, peaked: true },
      { id: 99, kind: "bomb", x: 500, y: 260, vx: 0, vy: 0, radius: 30, rot: 0, vrot: 0, peaked: true },
    );
    stepSlicerSim(state, 0.016, 800, 600, [
      { x1: 460, y1: 260, x2: 540, y2: 260, speedPxPerSec: 600 },
    ]);
    expect(state.phase).toBe("gameover");

    const yBefore = state.targets[0]!.y;
    stepSlicerSim(state, 0.05, 800, 600, []);
    expect(state.targets[0]!.y).toBeGreaterThan(yBefore);
  });
});
