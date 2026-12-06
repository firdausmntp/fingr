const ANIME_BASS = [65.41, 0, 65.41, 73.42, 87.31, 0, 98.0, 87.31];
const ANIME_LEAD = [261.63, 329.63, 392.0, 523.25, 493.88, 392.0, 329.63, 293.66];

export class AnimeFaceAudio {
  private ctx: AudioContext | null = null;
  private outBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private keepOsc: OscillatorNode | null = null;
  private timerId: number | null = null;
  private step = 0;
  private lastSfxMs = -Infinity;
  public muted = false;

  private ensureBus(ctx: AudioContext): AudioNode {
    if (!this.outBus) {
      this.outBus = ctx.createGain();
      this.outBus.connect(ctx.destination);
    }
    return this.outBus;
  }

  getRecordStream(): MediaStream | null {
    if (!this.ctx) return null;
    const bus = this.ensureBus(this.ctx);
    if (!this.recDest && typeof this.ctx.createMediaStreamDestination === "function") {
      this.recDest = this.ctx.createMediaStreamDestination();
      bus.connect(this.recDest);
      const keep = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      g.gain.value = 0;
      keep.connect(g); g.connect(this.recDest); keep.start();
      this.keepOsc = keep;
    }
    return this.recDest?.stream ?? null;
  }

  async unlock(): Promise<void> {
    if (this.muted || typeof window === "undefined" || !window.AudioContext) return;
    if (!this.ctx) this.ctx = new window.AudioContext();
    if (this.ctx.state === "suspended") {
      await Promise.race([
        this.ctx.resume().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 150)),
      ]);
    }
    if (this.timerId === null) {
      this.timerId = window.setInterval(() => this.tickSynth(), 138);
    }
  }

  private tone(freq: number, dur: number, wave: OscillatorType, peak: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const e = this.ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(freq, t);
    e.gain.setValueAtTime(peak, t); e.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(e); e.connect(this.ensureBus(this.ctx)); o.start(t); o.stop(t + dur + 0.02);
  }

  private tickSynth(): void {
    if (this.muted || document.hidden || !this.ctx || this.ctx.state !== "running") return;
    const i = this.step % 8;
    const b = ANIME_BASS[i] ?? 0;
    if (b > 0) this.tone(b, 0.16, "triangle", 0.13);
    const l = ANIME_LEAD[i] ?? 261.63;
    if (i % 2 === 0 || this.step % 4 === 3) this.tone(l, 0.13, "sawtooth", 0.065);
    this.step = (this.step + 1) % 16;
  }

  playEvoChime(nowMs: number): void {
    if (this.muted || nowMs - this.lastSfxMs < 240) return;
    this.lastSfxMs = nowMs;
    void this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const e = this.ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1040, t + 0.18);
    e.gain.setValueAtTime(0.16, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(e); e.connect(this.ensureBus(this.ctx)); o.start(t); o.stop(t + 0.24);
  }

  playBeamBurst(nowMs: number, pitch = 190): void {
    if (this.muted || nowMs - this.lastSfxMs < 320) return;
    this.lastSfxMs = nowMs;
    void this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    this.tone(pitch, 0.18, "sawtooth", 0.12);
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (!next) void this.unlock();
    else if (this.timerId !== null) { window.clearInterval(this.timerId); this.timerId = null; }
  }

  dispose(): void {
    if (this.timerId !== null) { window.clearInterval(this.timerId); this.timerId = null; }
    try { this.keepOsc?.stop(); } catch { /* ignore */ }
    this.keepOsc = null;
    if (this.ctx) { void this.ctx.close(); this.ctx = null; }
    this.outBus = null; this.recDest = null;
  }
}
