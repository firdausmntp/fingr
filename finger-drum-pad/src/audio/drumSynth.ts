import type { DrumVoice } from "../config";
import { BackingGroovePlayer, type GrooveId } from "./backingGroove";

export type { GrooveId };

/** Zero-asset Web Audio API synthesizer for 6 drum voices + backing grooves. */
export class DrumSynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private openHatStopFn: (() => void) | null = null;
  private outBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private keepOsc: OscillatorNode | null = null;
  private grooveId: GrooveId = "funk-108";
  private readonly groove = new BackingGroovePlayer(() => {
    const ctx = this.ensureContext();
    return ctx ? { ctx, out: this.ensureBus(ctx) } : null;
  });

  private ensureBus(ctx: AudioContext): AudioNode {
    if (!this.outBus) {
      this.outBus = ctx.createGain();
      this.outBus.connect(ctx.destination);
    }
    return this.outBus;
  }

  getRecordStream(): MediaStream | null {
    const ctx = this.ctx ?? null;
    if (!ctx) return null;
    const bus = this.ensureBus(ctx);
    if (!this.recDest && typeof ctx.createMediaStreamDestination === "function") {
      this.recDest = ctx.createMediaStreamDestination();
      bus.connect(this.recDest);
      const keepOsc = ctx.createOscillator();
      const keepGain = ctx.createGain();
      keepGain.gain.value = 0;
      keepOsc.connect(keepGain);
      keepGain.connect(this.recDest);
      keepOsc.start();
      this.keepOsc = keepOsc;
    }
    return this.recDest?.stream ?? null;
  }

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

  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      await Promise.race([
        ctx.resume().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 150)),
      ]);
    }
    if (this.grooveId !== "off") {
      this.groove.setGroove(this.grooveId);
    }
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

  setGroove(id: GrooveId): void {
    this.grooveId = id;
    this.groove.setGroove(id);
  }

  setMetronomeBpm(bpm: number): void {
    if (bpm <= 0) {
      this.setGroove("off");
    } else if (bpm <= 95) {
      this.setGroove("metro-90");
    } else if (bpm <= 115) {
      this.setGroove("metro-110");
    } else {
      this.setGroove("metro-128");
    }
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
    env.connect(this.ensureBus(ctx));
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
      noiseEnv.connect(this.ensureBus(ctx));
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
    bodyEnv.connect(this.ensureBus(ctx));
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
    env.connect(this.ensureBus(ctx));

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
    env.connect(this.ensureBus(ctx));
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
    env.connect(this.ensureBus(ctx));
    noise.start(now);
    noise.stop(now + 0.74);
  }

  dispose(): void {
    this.groove.stop();
    this.openHatStopFn?.();
    this.openHatStopFn = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    try { this.keepOsc?.stop(); } catch { /* ignore */ }
    this.keepOsc = null;
    this.outBus = null;
    this.recDest = null;
    this.noiseBuffer = null;
  }
}
