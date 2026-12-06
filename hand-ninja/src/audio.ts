export class BladeSound {
  private ctx: AudioContext | null = null;
  private lastWhooshMs = 0;
  private bgmTimerId: number | null = null;
  private bgmPlaying = false;
  private bgmStep = 0;
  private outBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private keepOsc: OscillatorNode | null = null;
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
      const keepOsc = this.ctx.createOscillator();
      const keepGain = this.ctx.createGain();
      keepGain.gain.value = 0;
      keepOsc.connect(keepGain);
      keepGain.connect(this.recDest);
      keepOsc.start();
      this.keepOsc = keepOsc;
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
    this.setBgmPlaying(true);
  }

  setBgmPlaying(playing: boolean): void {
    const active = playing && !this.muted;
    if (active === this.bgmPlaying) return;
    this.bgmPlaying = active;
    if (!active) {
      if (this.bgmTimerId !== null) {
        window.clearInterval(this.bgmTimerId);
        this.bgmTimerId = null;
      }
      return;
    }
    this.unlock();
    this.bgmTimerId = window.setInterval(() => this.tickBgm(), 114);
  }

  private tickBgm(): void {
    if (this.muted || !this.bgmPlaying || document.hidden || !this.ctx || this.ctx.state !== "running") return;
    const bass = [65.4, 65.4, 77.8, 87.3, 65.4, 65.4, 98, 77.8];
    const lead = [261.6, 311.1, 392, 466.2, 392, 311.1, 523.3, 392];
    const i = this.bgmStep % 8;
    const now = this.ctx.currentTime;

    if (i % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(bass[i] ?? 65.4, now);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      osc.connect(g);
      g.connect(this.ensureBus(this.ctx));
      osc.start(now);
      osc.stop(now + 0.17);
    }

    const lo = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    lo.type = "sawtooth";
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1400, now);
    lo.frequency.setValueAtTime(lead[i] ?? 261.6, now);
    lg.gain.setValueAtTime(0.085, now);
    lg.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
    lo.connect(filter);
    filter.connect(lg);
    lg.connect(this.ensureBus(this.ctx));
    lo.start(now);
    lo.stop(now + 0.11);

    this.bgmStep = (this.bgmStep + 1) % 16;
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
    gain.connect(this.ensureBus(this.ctx));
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
    gain.connect(this.ensureBus(this.ctx));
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
    gain.connect(this.ensureBus(this.ctx));
    osc.start(t);
    osc.stop(t + 0.31);
  }

  dispose(): void {
    this.setBgmPlaying(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    try { this.keepOsc?.stop(); } catch { /* ignore */ }
    this.keepOsc = null;
    this.outBus = null;
    this.recDest = null;
  }
}
