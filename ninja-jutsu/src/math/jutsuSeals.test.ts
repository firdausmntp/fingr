import { describe, expect, it } from "bun:test";
import pkg from "../../package.json";
import { MEDIAPIPE_VERSION } from "../config";
import {
  JUTSU_RECIPES,
  classifyShinobiSeal,
  fingersUp,
  mapSealToAutoJutsu,
  stepSealChallenge,
  type Landmark,
} from "./jutsuSeals";

function makeHand(cx = 0.5, cy = 0.7): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy - 0.1 }));
  lm[0] = { x: cx, y: cy };
  lm[9] = { x: cx, y: cy - 0.2 };
  lm[17] = { x: cx + 0.08, y: cy - 0.16 };
  lm[2] = { x: cx - 0.08, y: cy - 0.08 };
  lm[3] = { x: cx - 0.09, y: cy - 0.12 };
  lm[4] = { x: cx - 0.1, y: cy - 0.15 };
  lm[5] = { x: cx - 0.08, y: cy - 0.18 };
  lm[6] = { x: cx - 0.06, y: cy - 0.22 }; lm[8] = { x: cx - 0.06, y: cy - 0.12 };
  lm[10] = { x: cx, y: cy - 0.24 }; lm[12] = { x: cx, y: cy - 0.13 };
  lm[14] = { x: cx + 0.05, y: cy - 0.22 }; lm[16] = { x: cx + 0.05, y: cy - 0.12 };
  lm[18] = { x: cx + 0.09, y: cy - 0.2 }; lm[20] = { x: cx + 0.09, y: cy - 0.11 };
  return lm;
}

describe("ninja-jutsu seal classifier & version parity", () => {
  it("matches @mediapipe/tasks-vision version strictly", () => {
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  it("classifies harimau, ular, domba, burung, naga, and klon seals accurately", () => {
    const hTora = makeHand();
    hTora[8] = { x: 0.44, y: 0.35 }; hTora[12] = { x: 0.5, y: 0.33 };
    expect(classifyShinobiSeal([hTora])).toBe("harimau");

    const hMi = makeHand();
    hMi[8] = { x: 0.44, y: 0.35 };
    expect(classifyShinobiSeal([hMi])).toBe("ular");

    const hDomba = makeHand();
    hDomba[8] = { x: 0.44, y: 0.35 }; hDomba[12] = { x: 0.5, y: 0.33 }; hDomba[16] = { x: 0.55, y: 0.35 };
    expect(classifyShinobiSeal([hDomba])).toBe("domba");

    const hTori = makeHand();
    hTori[8] = { x: 0.44, y: 0.35 }; hTori[20] = { x: 0.59, y: 0.37 };
    expect(classifyShinobiSeal([hTori])).toBe("burung");

    const hNaga = makeHand();
    hNaga[4] = { x: 0.26, y: 0.48 };
    hNaga[8] = { x: 0.44, y: 0.35 }; hNaga[12] = { x: 0.5, y: 0.33 };
    hNaga[16] = { x: 0.55, y: 0.35 }; hNaga[20] = { x: 0.59, y: 0.37 };
    expect(fingersUp(hNaga).filter(Boolean).length).toBe(5);
    expect(classifyShinobiSeal([hNaga])).toBe("naga");

    const k1 = makeHand(0.45, 0.7); k1[8] = { x: 0.49, y: 0.42 };
    const k2 = makeHand(0.55, 0.7); k2[8] = { x: 0.51, y: 0.42 };
    expect(classifyShinobiSeal([k1, k2])).toBe("klon");
  });

  it("maps seals to jutsus and steps seal combo recipes sequentially", () => {
    expect(mapSealToAutoJutsu("domba", false)).toBe("rasengan");
    expect(mapSealToAutoJutsu("naga", true)).toBe("shinra");

    const recipe = JUTSU_RECIPES[0]!;
    let step = stepSealChallenge(recipe, 0, "harimau");
    expect(step).toEqual({ nextProgress: 0, completed: false });

    step = stepSealChallenge(recipe, step.nextProgress, recipe.seals[0]!);
    expect(step).toEqual({ nextProgress: 1, completed: false });
    step = stepSealChallenge(recipe, step.nextProgress, recipe.seals[1]!);
    expect(step).toEqual({ nextProgress: 2, completed: false });
    step = stepSealChallenge(recipe, step.nextProgress, recipe.seals[2]!);
    expect(step).toEqual({ nextProgress: 0, completed: true });
  });
});
