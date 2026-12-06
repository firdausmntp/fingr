import { describe, expect, it } from "bun:test";
import pkg from "../../package.json";
import { GAME_WORLD, MEDIAPIPE_VERSION } from "../config";
import {
  checkPipeCollision,
  createInitialGameState,
  flapBird,
  stepGame,
} from "./flappySim";
import { extractExpressionScore, HysteresisGate } from "./triggerGate";

describe("blink-flappy config & blendshape gate", () => {
  it("keeps MediaPipe package version aligned with WASM_BASE_URL version", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  it("extracts expression scores accurately by control mode", () => {
    const categories = [
      { categoryName: "jawOpen", score: 0.62 },
      { categoryName: "browInnerUp", score: 0.25 },
      { categoryName: "eyeBlinkLeft", score: 0.45 },
      { categoryName: "eyeBlinkRight", score: 0.55 },
    ];

    expect(extractExpressionScore(categories, "mouth_brow")).toBeCloseTo(0.62, 4);
    expect(extractExpressionScore(categories, "blink")).toBeCloseTo(0.5, 4);
    expect(extractExpressionScore(categories, "any")).toBeCloseTo(0.62, 4);
  });

  it("applies hysteresis and cooldown before re-arming", () => {
    const gate = new HysteresisGate();
    const opts = { enterThreshold: 0.4, exitThreshold: 0.2, cooldownMs: 150 };

    expect(gate.evaluate(0.45, 1000, opts)).toBe(true);
    expect(gate.evaluate(0.42, 1200, opts)).toBe(false);
    expect(gate.evaluate(0.18, 1220, opts)).toBe(false);
    expect(gate.isArmed()).toBe(true);
    expect(gate.evaluate(0.41, 1260, opts)).toBe(true);
  });
});

describe("flappySim", () => {
  it("transitions from ready to playing on flap and applies upward impulse", () => {
    const init = createInitialGameState();
    expect(init.phase).toBe("ready");
    const playing = flapBird(init);
    expect(playing.phase).toBe("playing");
    expect(playing.birdVy).toBe(GAME_WORLD.flapVelocityPxPerSec);
  });

  it("increments score when passing pipe midpoint and detects shaft and cap collisions", () => {
    let state = flapBird(createInitialGameState());
    state = {
      ...state,
      birdY: 220,
      birdVy: 0,
      pipes: [
        {
          x: GAME_WORLD.birdX - GAME_WORLD.pipeWidth * 0.5 + 1,
          gapTop: 140,
          gapHeight: 162,
          passed: false,
        },
      ],
    };

    const res = stepGame(state, 0.03, () => 0.5);
    expect(res.scored).toBe(true);
    expect(res.state.score).toBe(1);
    expect(res.crashed).toBe(false);

    // Top shaft hit
    expect(
      checkPipeCollision(50, [
        { x: GAME_WORLD.birdX - 10, gapTop: 150, gapHeight: 162, passed: false },
      ]),
    ).toBe(true);

    // Overhanging pipe cap hit (outside shaft x, inside cap overhang)
    const justOutsideShaftX = GAME_WORLD.birdX + GAME_WORLD.birdHitRadius + 2;
    expect(
      checkPipeCollision(145, [
        { x: justOutsideShaftX, gapTop: 150, gapHeight: 162, passed: false },
      ]),
    ).toBe(true);
  });

  it("prevents tunneling through pipes on large frame dt and drops bird to ground after crash", () => {
    let state = flapBird(createInitialGameState());
    state = {
      ...state,
      birdY: 60,
      birdVy: 0,
      pipes: [
        {
          x: GAME_WORLD.birdX + GAME_WORLD.birdHitRadius + 1,
          gapTop: 220,
          gapHeight: 162,
          passed: false,
        },
      ],
    };

    const hitStep = stepGame(state, 0.05, () => 0.5);
    expect(hitStep.crashed).toBe(true);
    expect(hitStep.state.phase).toBe("gameover");

    const fallStep = stepGame(hitStep.state, 0.05, () => 0.5);
    expect(fallStep.state.birdY).toBeGreaterThan(hitStep.state.birdY);
  });
});
