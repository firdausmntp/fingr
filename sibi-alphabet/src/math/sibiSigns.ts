export type SibiCode =
  | "A" | "B" | "C" | "D" | "E" | "F" | "I" | "L" | "O" | "U" | "V" | "W" | "Y"
  | "HALO" | "ILY" | "SETUJU";

export type FingerDiagramState = "folded" | "curved" | "straight" | "side" | "touch";
export type ThumbMode = "side" | "tucked" | "out" | "touchIndex" | "up";

export interface SibiSignSpec {
  code: SibiCode;
  badge: string;
  title: string;
  category: "abjad" | "salam";
  hint: string;
  fingerDiagram: readonly [FingerDiagramState, FingerDiagramState, FingerDiagramState, FingerDiagramState, FingerDiagramState];
  expectedFingers: readonly [number, number, number, number];
  thumbMode: ThumbMode;
  special?: "open_circle" | "pinch_circle" | "together_uv" | "spread_uv";
}

export const SIBI_SIGNS: readonly SibiSignSpec[] = [
  {
    code: "A",
    badge: "A",
    title: "Huruf A",
    category: "abjad",
    hint: "Kepal empat jari ke telapak, jempol menempel tegak di sisi luar telunjuk.",
    fingerDiagram: ["side", "folded", "folded", "folded", "folded"],
    expectedFingers: [0, 0, 0, 0],
    thumbMode: "side",
  },
  {
    code: "B",
    badge: "B",
    title: "Huruf B",
    category: "abjad",
    hint: "Empat jari lurus rapat menghadap ke atas, jempol ditekuk masuk ke telapak.",
    fingerDiagram: ["folded", "straight", "straight", "straight", "straight"],
    expectedFingers: [1, 1, 1, 1],
    thumbMode: "tucked",
  },
  {
    code: "C",
    badge: "C",
    title: "Huruf C",
    category: "abjad",
    hint: "Lengkungkan jempol dan empat jari membentuk huruf C terbuka.",
    fingerDiagram: ["curved", "curved", "curved", "curved", "curved"],
    expectedFingers: [0.45, 0.45, 0.45, 0.45],
    thumbMode: "out",
    special: "open_circle",
  },
  {
    code: "D",
    badge: "D",
    title: "Huruf D",
    category: "abjad",
    hint: "Telunjuk lurus ke atas, tiga jari lain melengkung menyentuh ujung jempol.",
    fingerDiagram: ["touch", "straight", "curved", "curved", "curved"],
    expectedFingers: [1, 0, 0, 0],
    thumbMode: "tucked",
  },
  {
    code: "E",
    badge: "E",
    title: "Huruf E",
    category: "abjad",
    hint: "Tekuk keempat jari ke telapak dengan jempol terlipat di bawah ujung jari.",
    fingerDiagram: ["folded", "folded", "folded", "folded", "folded"],
    expectedFingers: [0, 0, 0, 0],
    thumbMode: "tucked",
  },
  {
    code: "F",
    badge: "F",
    title: "Huruf F",
    category: "abjad",
    hint: "Pertemukan ujung jempol dan telunjuk jadi lingkaran, tiga jari lain tegak.",
    fingerDiagram: ["touch", "touch", "straight", "straight", "straight"],
    expectedFingers: [0.35, 1, 1, 1],
    thumbMode: "touchIndex",
  },
  {
    code: "I",
    badge: "I",
    title: "Huruf I",
    category: "abjad",
    hint: "Tegakkan kelingking lurus ke atas, kepal tiga jari tengah dan lipat jempol.",
    fingerDiagram: ["folded", "folded", "folded", "folded", "straight"],
    expectedFingers: [0, 0, 0, 1],
    thumbMode: "tucked",
  },
  {
    code: "L",
    badge: "L",
    title: "Huruf L",
    category: "abjad",
    hint: "Telunjuk tegak ke atas dan jempol terbuka menyamping membentuk siku L.",
    fingerDiagram: ["side", "straight", "folded", "folded", "folded"],
    expectedFingers: [1, 0, 0, 0],
    thumbMode: "out",
  },
  {
    code: "O",
    badge: "O",
    title: "Huruf O",
    category: "abjad",
    hint: "Lengkungkan semua jari hingga ujung telunjuk dan jempol bertemu membentuk O.",
    fingerDiagram: ["touch", "touch", "curved", "curved", "curved"],
    expectedFingers: [0.4, 0.35, 0.35, 0.35],
    thumbMode: "touchIndex",
    special: "pinch_circle",
  },
  {
    code: "U",
    badge: "U",
    title: "Huruf U",
    category: "abjad",
    hint: "Telunjuk dan jari tengah tegak lurus dirapatkan, manis serta kelingking terlipat.",
    fingerDiagram: ["folded", "straight", "straight", "folded", "folded"],
    expectedFingers: [1, 1, 0, 0],
    thumbMode: "tucked",
    special: "together_uv",
  },
  {
    code: "V",
    badge: "V",
    title: "Huruf V",
    category: "abjad",
    hint: "Telunjuk dan jari tengah tegak direnggangkan membentuk V, jari lain terlipat.",
    fingerDiagram: ["folded", "straight", "straight", "folded", "folded"],
    expectedFingers: [1, 1, 0, 0],
    thumbMode: "tucked",
    special: "spread_uv",
  },
  {
    code: "W",
    badge: "W",
    title: "Huruf W",
    category: "abjad",
    hint: "Tegakkan telunjuk, jari tengah, dan jari manis bersama; lipat kelingking dan jempol.",
    fingerDiagram: ["folded", "straight", "straight", "straight", "folded"],
    expectedFingers: [1, 1, 1, 0],
    thumbMode: "tucked",
  },
  {
    code: "Y",
    badge: "Y",
    title: "Huruf Y",
    category: "abjad",
    hint: "Rentangkan jempol dan kelingking keluar, kepalkan tiga jari tengah ke telapak.",
    fingerDiagram: ["side", "folded", "folded", "folded", "straight"],
    expectedFingers: [0, 0, 0, 1],
    thumbMode: "out",
  },
  {
    code: "HALO",
    badge: "HALO",
    title: "Isyarat HALO",
    category: "salam",
    hint: "Buka lebar kelima jari menghadap kamera seperti sapaan ramah.",
    fingerDiagram: ["side", "straight", "straight", "straight", "straight"],
    expectedFingers: [1, 1, 1, 1],
    thumbMode: "out",
  },
  {
    code: "ILY",
    badge: "ILY",
    title: "Isyarat ILY (Sayang)",
    category: "salam",
    hint: "Tegakkan jempol, telunjuk, dan kelingking bersamaan; lipat tengah dan manis.",
    fingerDiagram: ["side", "straight", "folded", "folded", "straight"],
    expectedFingers: [1, 0, 0, 1],
    thumbMode: "out",
  },
  {
    code: "SETUJU",
    badge: "OK+",
    title: "Isyarat SETUJU",
    category: "salam",
    hint: "Acungkan jempol lurus ke atas dengan keempat jari lain terkepal rapi.",
    fingerDiagram: ["straight", "folded", "folded", "folded", "folded"],
    expectedFingers: [0, 0, 0, 0],
    thumbMode: "up",
  },
] as const;

export const SIBI_SIGN_MAP = new Map<SibiCode, SibiSignSpec>(
  SIBI_SIGNS.map((s) => [s.code, s]),
);

export const SIBI_WORDS: readonly string[] = [
  "BOLA", "IBU", "BALI", "BUDI", "DUA", "BAYI", "CABE", "BELI", "AYU", "LABU", "LOBI", "DADA",
];
