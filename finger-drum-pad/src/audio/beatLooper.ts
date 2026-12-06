import type { DrumVoice } from "../config";

export interface RecordedDrumHit {
  voice: DrumVoice;
  velocity: number;
  offsetMs: number;
}

export type LoopState = "idle" | "recording" | "playing";

export function wrapLoopOffset(rawOffsetMs: number, loopLengthMs: number): number {
  if (!Number.isFinite(rawOffsetMs) || !Number.isFinite(loopLengthMs) || loopLengthMs <= 0) {
    return 0;
  }
  return ((rawOffsetMs % loopLengthMs) + loopLengthMs) % loopLengthMs;
}

export class DrumBeatLooper {
  private state: LoopState = "idle";
  private recordStartMs = 0;
  private loopLengthMs = 0;
  private cycleStartedAtMs = 0;
  private lastTickOffsetMs = 0;
  private hits: RecordedDrumHit[] = [];

  getState(): LoopState {
    return this.state;
  }

  getHitCount(): number {
    return this.hits.length;
  }

  getLoopLengthMs(): number {
    return this.loopLengthMs;
  }

  toggle(nowMs: number): LoopState {
    if (this.state === "idle") {
      this.hits = [];
      this.loopLengthMs = 0;
      this.recordStartMs = nowMs;
      this.state = "recording";
      return this.state;
    }

    if (this.state === "recording") {
      const elapsed = nowMs - this.recordStartMs;
      if (this.hits.length === 0 || elapsed < 250) {
        this.clear();
        return this.state;
      }
      this.loopLengthMs = Math.max(400, Math.min(20000, Math.round(elapsed)));
      this.hits.sort((a, b) => a.offsetMs - b.offsetMs);
      this.cycleStartedAtMs = nowMs;
      this.lastTickOffsetMs = 0;
      this.state = "playing";
      return this.state;
    }

    this.clear();
    return this.state;
  }

  clear(): void {
    this.state = "idle";
    this.hits = [];
    this.loopLengthMs = 0;
    this.cycleStartedAtMs = 0;
    this.lastTickOffsetMs = 0;
  }

  recordHit(voice: DrumVoice, velocity: number, nowMs: number): void {
    if (this.hits.length >= 256) return;
    if (this.state === "recording") {
      this.hits.push({
        voice,
        velocity,
        offsetMs: Math.max(0, nowMs - this.recordStartMs),
      });
      return;
    }
    if (this.state === "playing" && this.loopLengthMs > 0) {
      this.hits.push({
        voice,
        velocity,
        offsetMs: wrapLoopOffset(nowMs - this.cycleStartedAtMs, this.loopLengthMs),
      });
      this.hits.sort((a, b) => a.offsetMs - b.offsetMs);
    }
  }

  tick(nowMs: number, onTrigger: (voice: DrumVoice, velocity: number) => void): void {
    if (this.state !== "playing" || this.loopLengthMs <= 0 || this.hits.length === 0) return;

    const prev = this.lastTickOffsetMs;
    const elapsed = Math.max(0, nowMs - this.cycleStartedAtMs);

    if (elapsed >= this.loopLengthMs) {
      for (const hit of this.hits) {
        if (hit.offsetMs >= prev && hit.offsetMs < this.loopLengthMs) {
          onTrigger(hit.voice, hit.velocity);
        }
      }
      const cycles = Math.floor(elapsed / this.loopLengthMs);
      this.cycleStartedAtMs += cycles * this.loopLengthMs;
      const curr = elapsed % this.loopLengthMs;
      for (const hit of this.hits) {
        if (hit.offsetMs >= 0 && hit.offsetMs < curr) {
          onTrigger(hit.voice, hit.velocity);
        }
      }
      this.lastTickOffsetMs = curr;
      return;
    }

    for (const hit of this.hits) {
      if (hit.offsetMs >= prev && hit.offsetMs < elapsed) {
        onTrigger(hit.voice, hit.velocity);
      }
    }
    this.lastTickOffsetMs = elapsed;
  }
}
