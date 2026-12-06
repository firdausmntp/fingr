import type { SynthPreset } from "../config";
import { SynthBackingBeat, type SynthBeatMode } from "./backingBeat";

export type { SynthBeatMode };

export class ThereminSynthEngine {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private subGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private waveData = new Uint8Array(256);
  private preset: SynthPreset = "lead";
  private beatMode: SynthBeatMode = "synthwave";
  private outBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private keepOsc: OscillatorNode | null = null;
  public muted = false;
  private unlocked = false;
  private readonly beat = new SynthBackingBeat(() => {
    if (this.muted || !this.ctx) return null;
    return { ctx: this.ctx, out: this.ensureBus(this.ctx) };
  });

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

  ensureStarted(): boolean {
    if (typeof window === "undefined" || !window.AudioContext) return false;
    if (!this.ctx) {
      const ctx = new window.AudioContext();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const master = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      osc1.type = "sawtooth";
      osc2.type = "triangle";
      osc2.detune.value = 10;
      subOsc.type = "sine";
      subGain.gain.value = 0;

      filter.type = "lowpass";
      filter.Q.value = 3.2;
      filter.frequency.value = 900;
      master.gain.value = 0;

      osc1.connect(filter);
      osc2.connect(filter);
      subOsc.connect(subGain);
      subGain.connect(filter);
      filter.connect(master);
      master.connect(analyser);
      analyser.connect(this.ensureBus(ctx));

      osc1.start();
      osc2.start();
      subOsc.start();

      this.ctx = ctx;
      this.osc1 = osc1;
      this.osc2 = osc2;
      this.subOsc = subOsc;
      this.subGain = subGain;
      this.filter = filter;
      this.masterGain = master;
      this.analyser = analyser;
      this.applyPreset(this.preset);
    }

    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.unlocked = true;
    this.beat.setConfig(this.beatMode, this.muted, true);
    return this.ctx.state === "running";
  }

  async unlock(): Promise<void> {
    this.ensureStarted();
    if (this.ctx && this.ctx.state === "suspended") {
      await Promise.race([
        this.ctx.resume().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 150)),
      ]);
    }
    this.beat.setConfig(this.beatMode, this.muted, true);
  }

  setBeatMode(mode: SynthBeatMode): void {
    this.beatMode = mode;
    this.beat.setConfig(this.beatMode, this.muted, this.unlocked);
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (nextMuted) this.mute();
    this.beat.setConfig(this.beatMode, this.muted, this.unlocked);
  }

  setPreset(preset: SynthPreset): void {
    this.preset = preset;
    this.applyPreset(preset);
  }

  private applyPreset(preset: SynthPreset): void {
    if (!this.osc1 || !this.osc2 || !this.filter) return;
    if (preset === "lead") {
      this.osc1.type = "sawtooth";
      this.osc2.type = "triangle";
      this.osc2.detune.value = 11;
      this.filter.Q.value = 3.6;
    } else if (preset === "pad") {
      this.osc1.type = "triangle";
      this.osc2.type = "sine";
      this.osc2.detune.value = 18;
      this.filter.Q.value = 1.8;
    } else {
      this.osc1.type = "square";
      this.osc2.type = "square";
      this.osc2.detune.value = 5;
      this.filter.Q.value = 2.2;
    }
  }

  updateVoice(freqHz: number, cutoffHz: number, gain: number, chordHarmony = false): void {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    if (!this.osc1 || !this.osc2 || !this.subOsc || !this.subGain || !this.filter || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const safeFreq = Math.max(55, Math.min(2000, freqHz));
    const safeCut = Math.max(120, Math.min(8000, cutoffHz));
    const safeGain = Math.max(0, Math.min(0.45, gain));

    this.osc1.frequency.setTargetAtTime(safeFreq, now, 0.025);
    this.osc2.frequency.setTargetAtTime(chordHarmony ? safeFreq * 1.498 : safeFreq, now, 0.025);
    this.subOsc.frequency.setTargetAtTime(safeFreq * 0.5, now, 0.03);
    this.subGain.gain.setTargetAtTime(chordHarmony ? 0.35 : 0.14, now, 0.04);
    this.filter.frequency.setTargetAtTime(safeCut, now, 0.03);
    this.masterGain.gain.setTargetAtTime(safeGain, now, 0.035);
  }

  mute(): void {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
  }

  sampleWaveform(): Uint8Array | null {
    if (!this.analyser) return null;
    this.analyser.getByteTimeDomainData(this.waveData);
    return this.waveData;
  }

  dispose(): void {
    this.beat.stop();
    this.mute();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.osc1 = null;
    this.osc2 = null;
    this.subOsc = null;
    this.subGain = null;
    this.filter = null;
    this.masterGain = null;
    this.analyser = null;
    try { this.keepOsc?.stop(); } catch { /* ignore */ }
    this.keepOsc = null;
    this.outBus = null;
    this.recDest = null;
  }
}
