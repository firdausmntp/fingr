import type { BladeGameMode } from "../config";

export type TargetKind = "melon" | "ember" | "prism" | "bomb";
export type SlicerPhase = "ready" | "playing" | "gameover";

export interface BladeSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speedPxPerSec: number;
}

export interface TargetOrb {
  id: number;
  kind: TargetKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rot: number;
  vrot: number;
  peaked: boolean;
}

export interface SlicedHalf {
  kind: Exclude<TargetKind, "bomb">;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  vrot: number;
  side: -1 | 1;
  life: number;
}

export interface SlashSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  size: number;
}

export interface FloatingCallout {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
}

export interface SlicerStepEvents {
  slicedCount: number;
  prismSliced: boolean;
  bombHit: boolean;
  comboTriggered: number;
  lifeLost: boolean;
}

export interface SlicerState {
  phase: SlicerPhase;
  mode: BladeGameMode;
  score: number;
  bestScore: number;
  lives: number;
  timeLeftSec: number;
  comboCount: number;
  comboTimerSec: number;
  flashBomb: number;
  targets: TargetOrb[];
  halves: SlicedHalf[];
  sparks: SlashSpark[];
  callouts: FloatingCallout[];
  spawnTimerSec: number;
  nextId: number;
}
