import {
  AKULUPA_STEP_MS,
  AKULUPA_TOTAL_STEPS,
  TAKKAN_STEP_MS,
  TAKKAN_TOTAL_STEPS,
  playAkuLupaStep,
  playTakkanStep,
} from "./biarkanTrack";

export type FxMusicStyle = "soundcloud" | "custom" | "takkan" | "akulupa" | "auto" | "edm" | "kawaii" | "synthwave" | "lofi" | "off";
export type FxSceneKind = "jutsu" | "disco" | "hearts" | "aura" | "confetti" | "rain" | "idle";

interface PatternSpec {
  stepMs: number;
  bass: readonly number[];
  lead: readonly number[];
  wave: OscillatorType;
  kickEvery4: boolean;
}

const PATTERNS: Record<Exclude<FxMusicStyle, "soundcloud" | "custom" | "takkan" | "akulupa" | "auto" | "off">, PatternSpec> = {
  edm: {
    stepMs: 119,
    bass: [55, 0, 55, 65.4, 55, 0, 73.4, 65.4],
    lead: [220, 0, 329.6, 261.6, 392, 0, 329.6, 440],
    wave: "sawtooth",
    kickEvery4: true,
  },
  kawaii: {
    stepMs: 127,
    bass: [130.8, 0, 164.8, 0, 146.8, 0, 196, 0],
    lead: [523.3, 659.3, 784, 659.3, 880, 784, 659.3, 587.3],
    wave: "triangle",
    kickEvery4: true,
  },
  synthwave: {
    stepMs: 121,
    bass: [65.4, 130.8, 65.4, 130.8, 55, 110, 55, 110],
    lead: [261.6, 329.6, 392, 523.3, 392, 329.6, 440, 392],
    wave: "sawtooth",
    kickEvery4: true,
  },
  lofi: {
    stepMs: 174,
    bass: [110, 0, 0, 130.8, 98, 0, 0, 110],
    lead: [329.6, 392, 440, 0, 392, 349.2, 329.6, 0],
    wave: "sine",
    kickEvery4: false,
  },
};

export class FxBgmSequencer {
  private timerId: number | null = null;
  private activeKind: Exclude<FxMusicStyle, "soundcloud" | "custom" | "auto" | "off"> | null = null;
  private currentScene: FxSceneKind = "disco";
  private step = 0;

  constructor(
    private readonly getAudio: () => { ctx: AudioContext; out: AudioNode } | null,
    private readonly getNoise: () => AudioBuffer | null = () => null,
  ) {}

  sync(style: FxMusicStyle, scene: FxSceneKind, enabled: boolean, forcePlayWhenIdle = false): void {
    this.currentScene = scene;
    const target = this.resolveKind(style, scene, forcePlayWhenIdle);
    if (!enabled || !target) {
      this.stop();
      return;
    }
    if (this.activeKind === target && this.timerId !== null) return;
    this.stop();
    this.activeKind = target;
    this.step = 0;
    if (target === "takkan") {
      this.timerId = window.setInterval(() => this.tickTakkan(), TAKKAN_STEP_MS);
      return;
    }
    if (target === "akulupa") {
      this.timerId = window.setInterval(() => this.tickAkuLupa(), AKULUPA_STEP_MS);
      return;
    }
    const spec = PATTERNS[target];
    this.timerId = window.setInterval(() => this.tick(spec), spec.stepMs);
  }

  private resolveKind(
    style: FxMusicStyle,
    scene: FxSceneKind,
    forcePlayWhenIdle = false,
  ): Exclude<FxMusicStyle, "soundcloud" | "custom" | "auto" | "off"> | null {
    if (style === "off" || style === "soundcloud" || style === "custom") return null;
    if (style === "takkan" || style === "akulupa") return style;
    if (style !== "auto") return style;
    switch (scene) {
      case "jutsu":
      case "disco":
        return "edm";
      case "hearts":
        return "kawaii";
      case "aura":
      case "confetti":
        return "synthwave";
      case "rain":
        return "lofi";
      case "idle":
        return forcePlayWhenIdle ? "edm" : null;
    }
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
    env.gain.linearRampToValueAtTime(peak, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(filter);
    filter.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playKick(ctx: AudioContext, out: AudioNode, peak: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    env.gain.setValueAtTime(peak, now);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
    osc.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private tickTakkan(): void {
    if (document.hidden) return;
    const target = this.getAudio();
    if (!target || target.ctx.state !== "running") return;
    playTakkanStep(target.ctx, target.out, this.getNoise(), this.step, this.currentScene !== "idle");
    this.step = (this.step + 1) % TAKKAN_TOTAL_STEPS;
  }

  private tickAkuLupa(): void {
    if (document.hidden) return;
    const target = this.getAudio();
    if (!target || target.ctx.state !== "running") return;
    playAkuLupaStep(target.ctx, target.out, this.getNoise(), this.step, this.currentScene !== "idle");
    this.step = (this.step + 1) % AKULUPA_TOTAL_STEPS;
  }

  private tick(spec: PatternSpec): void {
    if (document.hidden) return;
    const target = this.getAudio();
    if (!target || target.ctx.state !== "running") return;
    const { ctx, out } = target;

    const i = this.step % 8;
    if (spec.kickEvery4 && i % 4 === 0) {
      this.playKick(ctx, out, 0.16);
    } else if (!spec.kickEvery4 && i === 0) {
      this.playKick(ctx, out, 0.12);
    }
    const bassFreq = spec.bass[i] ?? 0;
    if (bassFreq > 0) this.playTone(ctx, out, bassFreq, 0.15, "triangle", 0.12, 650);

    const leadFreq = spec.lead[i] ?? 0;
    if (leadFreq > 0) this.playTone(ctx, out, leadFreq, 0.13, spec.wave, 0.085, 2100);

    this.step = (this.step + 1) % 16;
  }

  stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.activeKind = null;
  }
}
