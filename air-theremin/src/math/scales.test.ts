import { describe, expect, test } from "bun:test";
import pkg from "../../package.json";
import { MEDIAPIPE_VERSION } from "../config";
import {
  getScaleNoteLabels,
  isHandPlayingGate,
  mapXToPitch,
  mapYToFilterHz,
  type Landmark,
} from "./scales";

function makeHand(open: boolean): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  lm[0] = { x: 0.5, y: 0.8 };
  lm[9] = { x: 0.5, y: 0.6 }; // palm = 0.2
  lm[4] = { x: 0.42, y: 0.55 };
  if (open) {
    lm[8] = { x: 0.45, y: 0.32 };
    lm[12] = { x: 0.5, y: 0.3 };
    lm[16] = { x: 0.55, y: 0.33 };
    lm[20] = { x: 0.6, y: 0.38 };
  } else {
    lm[8] = { x: 0.46, y: 0.69 };
    lm[12] = { x: 0.5, y: 0.68 };
    lm[16] = { x: 0.54, y: 0.69 };
    lm[20] = { x: 0.58, y: 0.71 };
  }
  return lm;
}

describe("air-theremin version parity & scale math", () => {
  test("MEDIAPIPE_VERSION matches installed @mediapipe/tasks-vision", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  test("snaps pitch monotonically across pentatonic notes", () => {
    const low = mapXToPitch(0.02, "pentatonic");
    const mid = mapXToPitch(0.5, "pentatonic");
    const high = mapXToPitch(0.98, "pentatonic");

    expect(low.noteLabel).toBe("C3");
    expect(high.freqHz).toBeGreaterThan(mid.freqHz);
    expect(mid.freqHz).toBeGreaterThan(low.freqHz);
    expect(getScaleNoteLabels("pentatonic").length).toBe(11);
  });

  test("maps Y height to lowpass cutoff and mutes audio cleanly on closed fist", () => {
    expect(mapYToFilterHz(0.1)).toBeGreaterThan(mapYToFilterHz(0.9));

    const openState = isHandPlayingGate(makeHand(true), 0.35);
    expect(openState.isFistMuted).toBe(false);
    expect(openState.gain).toBeGreaterThan(0.15);

    const fistState = isHandPlayingGate(makeHand(false), 0.35);
    expect(fistState.isFistMuted).toBe(true);
    expect(fistState.gain).toBe(0);
  });
});
