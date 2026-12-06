export class BladeSound {
  private ctx: AudioContext | null = null;
  private lastWhooshMs = 0;
  public muted = false;

  unlock(): void {
    if (this.muted || typeof window === "undefined" || !window.AudioContext) return;
    if (!this.ctx) this.ctx = new window.AudioContext();
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  playWhoosh(nowMs: number): void {
    if (this.muted || nowMs - this.lastWhooshMs < 140) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    this.lastWhooshMs = nowMs;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.07);
    gain.gain.setValueAtTime(0.04, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.085);
  }

  playSlice(combo: number, isPrism = false): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;

    const t = this.ctx.currentTime;
    const base = (isPrism ? 660 : 480) + Math.min(6, combo) * 65;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isPrism ? "sine" : "triangle";
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.12);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.145);
  }

  playBomb(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.28);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.31);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
