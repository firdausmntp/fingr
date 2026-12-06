const SCALE_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export class PaintSynth {
  private ctx: AudioContext | null = null;
  private lastGrainMs = 0;
  public enabled = true;

  unlock(): void {
    if (!this.enabled || typeof window === "undefined" || !window.AudioContext) return;
    if (!this.ctx) this.ctx = new window.AudioContext();
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  playBrushGrain(normY: number, nowMs: number): void {
    if (!this.enabled || nowMs - this.lastGrainMs < 68) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    this.lastGrainMs = nowMs;

    const clamped = Math.max(0, Math.min(1, 1 - normY));
    const idx = Math.min(SCALE_HZ.length - 1, Math.floor(clamped * SCALE_HZ.length));
    const freq = SCALE_HZ[idx] ?? 440;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.03, t + 0.08);
    gain.gain.setValueAtTime(0.035, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  playSwatchSwitch(): void {
    this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(780, t + 0.09);
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
