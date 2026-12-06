import { describe, expect, test } from "bun:test";
import pkg from "../../package.json";
import { MEDIAPIPE_VERSION } from "../config";
import {
  classifyBestSibiSign,
  extractHandPoseFeatures,
  scoreSibiSign,
  type Landmark,
} from "./sibiClassifier";
import { SIBI_SIGN_MAP, SIBI_WORDS, type SibiCode } from "./sibiSigns";

function makeSyntheticHand(
  extended: [boolean, boolean, boolean, boolean],
  opts?: {
    thumbMode?: "side" | "tucked" | "out" | "touchIndex" | "up";
    spreadUV?: boolean;
    curved?: boolean;
  },
): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  lm[0] = { x: 0.5, y: 0.8 };
  lm[1] = { x: 0.45, y: 0.74 };
  lm[2] = { x: 0.42, y: 0.68 };
  lm[3] = { x: 0.41, y: 0.62 };
  lm[4] = { x: 0.42, y: 0.57 };
  lm[5] = { x: 0.45, y: 0.6 };
  lm[9] = { x: 0.5, y: 0.59 };
  lm[13] = { x: 0.54, y: 0.6 };
  lm[17] = { x: 0.58, y: 0.62 };

  const bases = [5, 9, 13, 17];
  for (let i = 0; i < 4; i += 1) {
    const b = bases[i]!;
    const mcp = lm[b]!;
    const spread = opts?.spreadUV && i <= 1 ? (i === 0 ? -0.05 : 0.05) : 0;
    if (opts?.curved) {
      lm[b + 1] = { x: mcp.x, y: mcp.y - 0.05 };
      lm[b + 2] = { x: mcp.x - 0.04, y: mcp.y - 0.07 };
      lm[b + 3] = { x: mcp.x - 0.06, y: mcp.y - 0.04 };
    } else if (extended[i]) {
      lm[b + 1] = { x: mcp.x + spread * 0.4, y: mcp.y - 0.09 };
      lm[b + 2] = { x: mcp.x + spread * 0.7, y: mcp.y - 0.16 };
      lm[b + 3] = { x: mcp.x + spread, y: mcp.y - 0.23 };
    } else {
      lm[b + 1] = { x: mcp.x, y: mcp.y - 0.05 };
      lm[b + 2] = { x: mcp.x, y: mcp.y + 0.01 };
      lm[b + 3] = { x: mcp.x, y: mcp.y + 0.06 };
    }
  }

  switch (opts?.thumbMode) {
    case "tucked":
      lm[3] = { x: 0.48, y: 0.64 };
      lm[4] = { x: 0.53, y: 0.64 };
      break;
    case "out":
      lm[3] = { x: 0.35, y: 0.65 };
      lm[4] = { x: 0.28, y: 0.62 };
      break;
    case "up":
      lm[3] = { x: 0.44, y: 0.54 };
      lm[4] = { x: 0.44, y: 0.43 };
      break;
    case "touchIndex":
      lm[3] = { x: 0.44, y: 0.58 };
      lm[4] = { x: lm[8]!.x + 0.01, y: lm[8]!.y + 0.01 };
      break;
    default:
      lm[3] = { x: 0.4, y: 0.62 };
      lm[4] = { x: 0.4, y: 0.56 };
  }
  return lm;
}

describe("sibi-alphabet version parity & word bank", () => {
  test("MEDIAPIPE_VERSION matches installed @mediapipe/tasks-vision", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  test("every letter in SIBI_WORDS exists in SIBI_SIGN_MAP", () => {
    for (const word of SIBI_WORDS) {
      for (const ch of word) {
        expect(SIBI_SIGN_MAP.has(ch as SibiCode)).toBe(true);
      }
    }
  });
});

describe("sibiClassifier recognition accuracy", () => {
  test("classifies B, L, Y, ILY, SETUJU, and distinguishes U vs V", () => {
    const bHand = makeSyntheticHand([true, true, true, true], { thumbMode: "tucked" });
    expect(classifyBestSibiSign(bHand)?.bestCode).toBe("B");

    const lHand = makeSyntheticHand([true, false, false, false], { thumbMode: "out" });
    expect(classifyBestSibiSign(lHand)?.bestCode).toBe("L");

    const yHand = makeSyntheticHand([false, false, false, true], { thumbMode: "out" });
    expect(classifyBestSibiSign(yHand)?.bestCode).toBe("Y");

    const ilyHand = makeSyntheticHand([true, false, false, true], { thumbMode: "out" });
    expect(classifyBestSibiSign(ilyHand)?.bestCode).toBe("ILY");

    const okHand = makeSyntheticHand([false, false, false, false], { thumbMode: "up" });
    expect(classifyBestSibiSign(okHand)?.bestCode).toBe("SETUJU");

    const uHand = makeSyntheticHand([true, true, false, false], { thumbMode: "tucked", spreadUV: false });
    const vHand = makeSyntheticHand([true, true, false, false], { thumbMode: "tucked", spreadUV: true });
    expect(classifyBestSibiSign(uHand)?.bestCode).toBe("U");
    expect(classifyBestSibiSign(vHand)?.bestCode).toBe("V");

    const fO = extractHandPoseFeatures(makeSyntheticHand([false, false, false, false], { thumbMode: "touchIndex", curved: true }));
    expect(fO).not.toBeNull();
    expect(scoreSibiSign(fO!, "O")).toBeGreaterThan(0.76);
  });
});
