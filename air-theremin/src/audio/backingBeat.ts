export type SynthBeatMode = "off" | "synthwave" | "lofi" | "arcade";

const BEAT_SPECS: Record<
  Exclude<SynthBeatMode, "off">,
  { stepMs: number; bass: readonly number[]; pad: readonly number[]; wave: OscillatorType }
> = {
  synthwave: {
    stepMs: 136,
    bass: [65.4, 130.8, 65.4, 130.8, 55, 110, 55, 110, 87.3, 174.6, 87.3, 174.6, 98, 196, 98, 196],
    pad: [261.6, 0, 0, 0, 220, 0, 0, 0, 174.6, 0, 0, 0, 196, 0, 0, 0],
    wave: "sawtooth",
  },
  lofi: {
    stepMs: 174,
    bass: [65.4, 0, 0, 98, 55, 0, 0, 82.4, 87.3, 0, 0, 130.8, 73.4, 0, 0, 98],
    pad: [329.6, 0, 0, 0, 261.6, 0, 0, 0, 349.2, 0, 0, 0, 293.7, 0, 0, 0],
    wave: "sine",
  },
  arcade: {
    stepMs: 117,
    bass: [130.8, 0, 130.8, 196, 164.8, 0, 146.8, 130.8, 110, 0, 110, 164.8, 146.8, 0, 196, 146.8],
    pad: [523.3, 0, 659.3, 0, 784, 0, 659.3, 0, 440, 0, 523.3, 0, 587.3, 0, 493.9, 0],
    wave: "square",
  },
};

export class SynthBackingBeat {
  private timerId: number | null = null;
  private mode: SynthBeatMode = "synthwave";
  private muted = false;
  private step = 0;

  constructor(private readonly getAudio: () => { ctx: AudioContext; out: AudioNode } | null) {}

  setConfig(mode: SynthBeatMode, muted: boolean, unlocked: boolean): void {
    const sameActive = !muted && mode !== "off" && unlocked && mode === this.mode && !this.muted && this.timerId !== null;
    if (sameActive) return;
    this.mode = mode;
    this.muted = muted;
    this.stopTimerOnly();
    if (muted || mode === "off" || !unlocked) return;

    const spec = BEAT_SPECS[mode];
    this.timerId = window.setInterval(() => this.tick(spec), spec.stepMs);
  }

  private playKick(ctx: AudioContext, out: AudioNode): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    env.gain.setValueAtTime(0.18, now);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
    osc.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private playTone(
    ctx: AudioContext,
    out: AudioNode,
    freq: number,
    dur: number,
    wave: OscillatorType,
    peak: number,
    cutoff: number,
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(filter);
    filter.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private tick(spec: (typeof BEAT_SPECS)[Exclude<SynthBeatMode, "off">]): void {
    if (document.hidden || this.muted || this.mode === "off") return;
    const target = this.getAudio();
    if (!target || target.ctx.state !== "running") return;
    const { ctx, out } = target;

    const i = this.step % 16;
    if (i % 4 === 0) this.playKick(ctx, out);
    const bassFreq = spec.bass[i] ?? 0;
    if (bassFreq > 0) this.playTone(ctx, out, bassFreq, 0.14, "triangle", 0.14, 580);
    const padFreq = spec.pad[i] ?? 0;
    if (padFreq > 0) this.playTone(ctx, out, padFreq, 0.24, spec.wave, 0.08, 1600);

    this.step = (this.step + 1) % 16;
  }

  private stopTimerOnly(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  stop(): void {
    this.stopTimerOnly();
    this.step = 0;
  }
}
