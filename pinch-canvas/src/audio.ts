const SCALE_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
const AMBIENT_PAD_HZ = [261.63, 329.63, 392.0, 493.88, 220.0, 329.63, 392.0, 523.25];

export class PaintSynth {
  private ctx: AudioContext | null = null;
  private lastGrainMs = 0;
  private bgmTimerId: number | null = null;
  private bgmStep = 0;
  private outBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private keepOsc: OscillatorNode | null = null;
  private _enabled = true;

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

  get enabled(): boolean {
    return this._enabled;
  }

  set enabled(val: boolean) {
    this._enabled = val;
    if (!val && this.bgmTimerId !== null) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
  }

  async unlock(): Promise<void> {
    if (!this._enabled || typeof window === "undefined" || !window.AudioContext) return;
    if (!this.ctx) this.ctx = new window.AudioContext();
    if (this.ctx.state === "suspended") {
      await Promise.race([
        this.ctx.resume().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 150)),
      ]);
    }
    if (this.bgmTimerId === null) {
      this.bgmTimerId = window.setInterval(() => this.tickAmbient(), 250);
    }
  }

  private playPadTone(freq: number, dur: number, wave: OscillatorType, peak: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    osc.connect(env);
    env.connect(this.ensureBus(this.ctx));
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private tickAmbient(): void {
    if (!this._enabled || document.hidden || !this.ctx || this.ctx.state !== "running") return;
    const step = this.bgmStep;
    const freq = AMBIENT_PAD_HZ[step % AMBIENT_PAD_HZ.length] ?? 261.63;
    this.bgmStep = (step + 1) % 16;
    this.playPadTone(freq, 0.55, "sine", 0.085);
    if (step % 2 === 0) this.playPadTone(freq * 0.5, 0.48, "triangle", 0.11);
  }

  playBrushGrain(normY: number, nowMs: number): void {
    if (!this._enabled || nowMs - this.lastGrainMs < 68) return;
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
    gain.connect(this.ensureBus(this.ctx));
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
    gain.connect(this.ensureBus(this.ctx));
    osc.start(t);
    osc.stop(t + 0.11);
  }

  dispose(): void {
    if (this.bgmTimerId !== null) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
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
