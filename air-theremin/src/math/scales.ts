import { THEREMIN_CONFIG, type ScaleMode } from "../config";

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export interface PitchMapping {
  freqHz: number;
  noteLabel: string;
  laneIndex: number;
  laneCount: number;
}

export interface HandExpression {
  gain: number;
  cutoffHz: number;
  openness: number;
  isFistMuted: boolean;
  isPinchingChord: boolean;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

const SCALE_INTERVALS: Record<Exclude<ScaleMode, "free">, readonly number[]> = {
  pentatonic: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24],
  synthwave: [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 19, 24],
  major: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 24],
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToLabel(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12] ?? "C";
  const oct = Math.floor(rounded / 12) - 1;
  return `${name}${oct}`;
}

export function getScaleNoteLabels(mode: ScaleMode): string[] {
  if (mode === "free") return ["C3", "G3", "C4", "G4", "C5"];
  return SCALE_INTERVALS[mode].map((off) => midiToLabel(48 + off));
}

export function mapXToPitch(nx: number, mode: ScaleMode, octaveShift = 0): PitchMapping {
  const x = Math.max(0, Math.min(1, Number.isFinite(nx) ? nx : 0.5));
  if (mode === "free") {
    const midi = 48 + x * 24 + octaveShift * 12;
    return {
      freqHz: midiToFreq(midi),
      noteLabel: midiToLabel(midi),
      laneIndex: Math.min(4, Math.floor(x * 5)),
      laneCount: 5,
    };
  }

  const steps = SCALE_INTERVALS[mode];
  const laneIndex = Math.min(steps.length - 1, Math.floor(x * steps.length));
  const midi = 48 + (steps[laneIndex] ?? 0) + octaveShift * 12;
  return {
    freqHz: midiToFreq(midi),
    noteLabel: midiToLabel(midi),
    laneIndex,
    laneCount: steps.length,
  };
}

export function mapYToFilterHz(ny: number): number {
  const y = Math.max(0, Math.min(1, Number.isFinite(ny) ? ny : 0.5));
  const normalizedUp = 1 - y;
  return (
    THEREMIN_CONFIG.minFilterHz *
    Math.pow(THEREMIN_CONFIG.maxFilterHz / THEREMIN_CONFIG.minFilterHz, normalizedUp)
  );
}

export function isHandPlayingGate(lm: readonly Landmark[], ny = 0.5): HandExpression {
  const wrist = lm[0];
  const midMcp = lm[9];
  const thumbTip = lm[4];
  const indexTip = lm[8];
  if (!wrist || !midMcp || !thumbTip || !indexTip) {
    return { gain: 0, cutoffHz: mapYToFilterHz(ny), openness: 0, isFistMuted: true, isPinchingChord: false };
  }

  const palm = Math.hypot(wrist.x - midMcp.x, wrist.y - midMcp.y) + 1e-5;
  const tips = [lm[8], lm[12], lm[16], lm[20]].filter((t): t is Landmark => Boolean(t));
  let avgTipWrist = 0;
  for (const t of tips) avgTipWrist += Math.hypot(t.x - wrist.x, t.y - wrist.y) / palm;
  avgTipWrist = tips.length > 0 ? avgTipWrist / tips.length : 1;

  const openness = Math.max(0, Math.min(1, (avgTipWrist - 0.85) / 0.85));
  const isFistMuted = avgTipWrist < 0.96;
  const pinchRatio = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y) / palm;
  const isPinchingChord = !isFistMuted && pinchRatio < 0.34;
  const gain = isFistMuted ? 0 : Math.max(0.08, Math.min(0.42, (1 - Math.max(0, Math.min(1, ny))) * 0.3 + 0.12));

  return {
    gain,
    cutoffHz: mapYToFilterHz(ny),
    openness,
    isFistMuted,
    isPinchingChord,
  };
}
