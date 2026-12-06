/** Retro chiptune sound effects + cheerful flight BGM loop using Web Audio API. */
export class RetroSound {
  private ctx: AudioContext | null = null;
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

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      await Promise.race([
        ctx.resume().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 150)),
      ]);
    }
    if (!this.muted) this.setBgmPlaying(true);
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
    this.ensureContext();
    this.bgmTimerId = window.setInterval(() => this.tickBgm(), 123);
  }

  private tickBgm(): void {
    if (this.muted || !this.bgmPlaying || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running") return;

    const lead = [523.3, 659.3, 784, 659.3, 880, 784, 659.3, 587.3, 523.3, 659.3, 784, 1046.5, 880, 784, 659.3, 587.3];
    const bass = [130.8, 130.8, 164.8, 196, 174.6, 174.6, 196, 146.8];
    const now = ctx.currentTime;
    const note = lead[this.bgmStep % lead.length] ?? 523.3;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(note, now);
    env.gain.setValueAtTime(0.09, now);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
    osc.connect(env);
    env.connect(this.ensureBus(ctx));
    osc.start(now);
    osc.stop(now + 0.1);

    if (this.bgmStep % 2 === 0) {
      const bOsc = ctx.createOscillator();
      const bEnv = ctx.createGain();
      bOsc.type = "triangle";
      bOsc.frequency.setValueAtTime(bass[Math.floor(this.bgmStep / 2) % bass.length] ?? 130.8, now);
      bEnv.gain.setValueAtTime(0.14, now);
      bEnv.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      bOsc.connect(bEnv);
      bEnv.connect(this.ensureBus(ctx));
      bOsc.start(now);
      bOsc.stop(now + 0.17);
    }
    this.bgmStep = (this.bgmStep + 1) % 16;
  }

  playFlap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.08);
    env.gain.setValueAtTime(0.18, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(env);
    env.connect(this.ensureBus(ctx));
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playScore(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.06);
    env.gain.setValueAtTime(0.16, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(env);
    env.connect(this.ensureBus(ctx));
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playCrash(): void {
    this.setBgmPlaying(false);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.25);
    env.gain.setValueAtTime(0.22, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    osc.connect(env);
    env.connect(this.ensureBus(ctx));
    osc.start(now);
    osc.stop(now + 0.28);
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
