import type { DrumVoice } from "../config";

/** Zero-asset Web Audio API synthesizer for 6 drum voices + optional metronome. */
export class DrumSynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private openHatStopFn: (() => void) | null = null;
  private metronomeTimerId: number | null = null;
  private metronomeBeat = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  unlock(): void {
    this.ensureContext();
  }

  trigger(voice: DrumVoice, velocity = 0.85): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const gain = Math.max(0.15, Math.min(1, velocity));
    const now = ctx.currentTime;

    switch (voice) {
      case "kick":
        this.playKick(ctx, now, gain);
        break;
      case "snare":
        this.playSnare(ctx, now, gain);
        break;
      case "hihat-closed":
        this.openHatStopFn?.();
        this.openHatStopFn = null;
        this.playHiHat(ctx, now, gain, 0.055);
        break;
      case "hihat-open":
        this.openHatStopFn?.();
        this.openHatStopFn = this.playHiHat(ctx, now, gain, 0.42);
        break;
      case "tom":
        this.playTom(ctx, now, gain);
        break;
      case "crash":
        this.playCrash(ctx, now, gain);
        break;
    }
  }

  setMetronomeBpm(bpm: number): void {
    if (this.metronomeTimerId !== null) {
      window.clearInterval(this.metronomeTimerId);
      this.metronomeTimerId = null;
    }
    this.metronomeBeat = 0;

    if (bpm <= 0) return;

    this.ensureContext();
    const intervalMs = Math.round((60 / bpm) * 1000);
    this.playMetronomeTick();
    this.metronomeTimerId = window.setInterval(() => {
      this.playMetronomeTick();
    }, intervalMs);
  }

  private playMetronomeTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const accented = this.metronomeBeat % 4 === 0;
    this.metronomeBeat += 1;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(accented ? 1200 : 840, now);
    env.gain.setValueAtTime(accented ? 0.14 : 0.08, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  private playKick(ctx: AudioContext, now: number, velocity: number): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    env.gain.setValueAtTime(0.95 * velocity, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.37);
  }

  private playSnare(ctx: AudioContext, now: number, velocity: number): void {
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(1100, now);
      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(0.65 * velocity, now);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      noise.connect(filter);
      filter.connect(noiseEnv);
      noiseEnv.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.19);
    }

    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(210, now);
    body.frequency.exponentialRampToValueAtTime(115, now + 0.09);
    bodyEnv.gain.setValueAtTime(0.55 * velocity, now);
    bodyEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    body.connect(bodyEnv);
    bodyEnv.connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.13);
  }

  private playHiHat(
    ctx: AudioContext,
    now: number,
    velocity: number,
    durationSec: number,
  ): () => void {
    if (!this.noiseBuffer) return () => {};
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.setValueAtTime(8800, now);
    bandpass.Q.setValueAtTime(1.1, now);

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(6200, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.45 * velocity, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    noise.connect(bandpass);
    bandpass.connect(highpass);
    highpass.connect(env);
    env.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + durationSec + 0.01);

    return () => {
      try {
        env.gain.cancelScheduledValues(ctx.currentTime);
        env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.02);
        noise.stop(ctx.currentTime + 0.025);
      } catch {
        // Ignore already-stopped AudioBufferSourceNode
      }
    };
  }

  private playTom(ctx: AudioContext, now: number, velocity: number): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.22);

    env.gain.setValueAtTime(0.8 * velocity, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  private playCrash(ctx: AudioContext, now: number, velocity: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(4200, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.58 * velocity, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    noise.connect(highpass);
    highpass.connect(env);
    env.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.74);
  }

  dispose(): void {
    this.setMetronomeBpm(0);
    this.openHatStopFn?.();
    this.openHatStopFn = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}
