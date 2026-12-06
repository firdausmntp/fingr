import type { JutsuId } from "../config";

export interface Landmark { x: number; y: number; z?: number; }
export type FingersUp = [boolean, boolean, boolean, boolean, boolean];
export type SealId = "harimau" | "ular" | "domba" | "burung" | "naga" | "klon";

export interface JutsuRecipe {
  id: Exclude<JutsuId, "auto">;
  label: string;
  seals: readonly SealId[];
}

export const SEAL_LABELS: Record<SealId, string> = {
  harimau: "Tora (Harimau)",
  ular: "Mi (Ular)",
  domba: "Hitsuji (Domba)",
  burung: "Tori (Burung)",
  naga: "Tatsu (Naga)",
  klon: "Bunshin (Klon)",
};

export const JUTSU_RECIPES: readonly JutsuRecipe[] = [
  { id: "rasengan", label: "Rasengan", seals: ["domba", "ular", "naga"] },
  { id: "chidori", label: "Chidori", seals: ["harimau", "burung", "ular"] },
  { id: "bunshin", label: "Kage Bunshin", seals: ["klon", "domba", "klon"] },
  { id: "katon", label: "Katon Bola Api", seals: ["ular", "domba", "harimau"] },
  { id: "rasenshuriken", label: "Rasenshuriken", seals: ["naga", "domba", "harimau"] },
  { id: "tsukuyomi", label: "Tsukuyomi", seals: ["burung", "klon", "ular"] },
  { id: "susanoo", label: "Susanoo", seals: ["naga", "burung", "domba"] },
  { id: "shinra", label: "Shinra Tensei", seals: ["harimau", "naga", "burung"] },
];

export function dist2D(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function handSize(lm: readonly Landmark[]): number {
  const w = lm[0]; const m = lm[9];
  return w && m ? dist2D(w, m) + 1e-6 : 1e-6;
}

function isExtended(lm: readonly Landmark[], fi: 1 | 2 | 3 | 4): boolean {
  const mcpIdx = ([2, 5, 9, 13, 17] as const)[fi];
  const pipIdx = ([3, 6, 10, 14, 18] as const)[fi];
  const tipIdx = ([4, 8, 12, 16, 20] as const)[fi];
  const w = lm[0]; const mcp = lm[mcpIdx]; const pip = lm[pipIdx]; const tip = lm[tipIdx];
  if (!w || !pip || !tip) return false;
  if (!mcp) return dist2D(tip, w) > dist2D(pip, w);
  return dist2D(tip, w) > dist2D(pip, w) * 1.07 && dist2D(tip, mcp) > dist2D(pip, mcp) * 1.15;
}

export function fingersUp(lm: readonly Landmark[]): FingersUp {
  const t4 = lm[4]; const t3 = lm[3]; const p17 = lm[17];
  const thumb = Boolean(t4 && t3 && p17 && dist2D(t4, p17) > dist2D(t3, p17));
  return [thumb, isExtended(lm, 1), isExtended(lm, 2), isExtended(lm, 3), isExtended(lm, 4)];
}

export function classifyShinobiSeal(hands: readonly (readonly Landmark[])[]): SealId | null {
  const a = hands[0];
  if (!a || a.length < 21) return null;
  const b = hands[1];
  const upA = fingersUp(a);
  if (b && b.length >= 21) {
    const upB = fingersUp(b);
    const iA = a[8]; const iB = b[8];
    const ref = (handSize(a) + handSize(b)) * 0.5;
    if (iA && iB && upA[1] && upB[1] && !upA[4] && !upB[4] && dist2D(iA, iB) < 0.72 * ref) {
      return "klon";
    }
  }
  const cnt = upA.filter(Boolean).length;
  if (upA[1] && upA[2] && !upA[3] && !upA[4]) return "harimau";
  if (upA[1] && !upA[2] && !upA[3] && !upA[4]) return "ular";
  if (upA[1] && upA[2] && upA[3] && !upA[4]) return "domba";
  if (upA[1] && upA[4] && !upA[2] && !upA[3]) return "burung";
  if (cnt >= 4) return "naga";
  if (!upA[1] && !upA[2] && !upA[3] && !upA[4]) return "klon";
  return null;
}

export function mapSealToAutoJutsu(seal: SealId | null, twoHands: boolean): Exclude<JutsuId, "auto"> {
  switch (seal) {
    case "klon": return "bunshin";
    case "harimau": return twoHands ? "katon" : "chidori";
    case "ular": return "chidori";
    case "domba": return "rasengan";
    case "burung": return twoHands ? "susanoo" : "tsukuyomi";
    case "naga": return twoHands ? "shinra" : "rasenshuriken";
    default: return "rasengan";
  }
}

export function stepSealChallenge(
  recipe: JutsuRecipe,
  progress: number,
  seal: SealId | null,
): { nextProgress: number; completed: boolean } {
  if (!seal) return { nextProgress: progress, completed: false };
  const expected = recipe.seals[progress];
  if (seal !== expected) return { nextProgress: progress, completed: false };
  const next = progress + 1;
  return next >= recipe.seals.length
    ? { nextProgress: 0, completed: true }
    : { nextProgress: next, completed: false };
}
