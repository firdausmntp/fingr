import { FxBgmSequencer, type FxMusicStyle, type FxSceneKind } from "./fxBgm";

export type { FxMusicStyle, FxSceneKind };

export class FxAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastHeartChimeMs = -Infinity;
  private lastDiscoBeatMs = -Infinity;
  private lastJutsuSfxMs = -Infinity;
  private musicStyle: FxMusicStyle = "soundcloud";
  private lastScene: FxSceneKind = "disco";
  private outBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private keepOsc: OscillatorNode | null = null;
  private customBuffer: AudioBuffer | null = null;
  private customSource: AudioBufferSourceNode | null = null;
  private recordingActive = false;
  private recUsedTabAudio = false;
  private scIframePlaying = false;
  private readonly bgm: FxBgmSequencer;
  private readonly recOnlyBgm: FxBgmSequencer;
  public enabled = true;

  constructor() {
    this.bgm = new FxBgmSequencer(
      () => {
        if (!this.enabled) return null;
        const ctx = this.ensureContext();
        return ctx ? { ctx, out: this.ensureBus(ctx) } : null;
      },
      () => this.noiseBuffer,
    );
    this.recOnlyBgm = new FxBgmSequencer(
      () => {
        if (!this.enabled || !this.ctx || !this.recDest) return null;
        return { ctx: this.ctx, out: this.recDest };
      },
      () => this.noiseBuffer,
    );
  }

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
    if (!this.enabled || typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const len = this.ctx.sampleRate * 1.4;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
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
    this.syncMusicRouting();
    this.syncCustomPlayback();
  }

  getMusicStyle(): FxMusicStyle {
    return this.musicStyle;
  }

  setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) void this.unlock();
    else {
      this.bgm.stop();
      this.recOnlyBgm.stop();
      this.syncCustomPlayback();
    }
  }

  setMusicStyle(style: FxMusicStyle): void {
    this.musicStyle = style;
    this.syncMusicRouting();
    this.syncCustomPlayback();
  }

  setRecordingState(recording: boolean, usedTabAudio: boolean, scIframePlaying = false): void {
    this.recordingActive = recording;
    this.recUsedTabAudio = usedTabAudio;
    this.scIframePlaying = scIframePlaying;
    if (recording && this.enabled) {
      this.getRecordStream();
    }
    this.syncMusicRouting();
  }

  private syncMusicRouting(): void {
    if (!this.enabled) {
      this.bgm.stop();
      this.recOnlyBgm.stop();
      return;
    }
    if (this.recordingActive && !this.recUsedTabAudio && this.musicStyle === "soundcloud") {
      if (this.scIframePlaying) {
        this.bgm.stop();
        this.recOnlyBgm.sync("takkan", this.lastScene, true, true);
      } else {
        this.recOnlyBgm.stop();
        this.bgm.sync("takkan", this.lastScene, true, true);
      }
      return;
    }
    this.recOnlyBgm.stop();
    this.bgm.sync(this.musicStyle, this.lastScene, this.enabled, this.recordingActive);
  }

  private syncCustomPlayback(): void {
    if (this.customSource) {
      try { this.customSource.stop(); } catch { /* ignore */ }
      this.customSource.disconnect();
      this.customSource = null;
    }
    if (!this.enabled || this.musicStyle !== "custom" || !this.customBuffer) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.customBuffer;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0.82;
    src.connect(gain);
    gain.connect(this.ensureBus(ctx));
    src.start();
    this.customSource = src;
  }

  async loadCustomAudioFile(file: File): Promise<void> {
    this.enabled = true;
    const ctx = this.ensureContext();
    if (!ctx) throw new Error("Web Audio API tidak tersedia.");
    const raw = await file.arrayBuffer();
    this.customBuffer = await ctx.decodeAudioData(raw);
    this.setMusicStyle("custom");
  }

  syncActiveScene(scene: FxSceneKind): void {
    this.lastScene = scene;
    this.syncMusicRouting();
  }

  playHeartChime(nowMs: number): void {
    if (nowMs - this.lastHeartChimeMs < 240) return;
    this.lastHeartChimeMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    const pitch = 740 + Math.random() * 340;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, now + 0.11);
    env.gain.setValueAtTime(0.08, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(env);
    env.connect(this.ensureBus(ctx));
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playThunder(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 1.1);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.42, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.ensureBus(ctx));
    src.start(now);
    src.stop(now + 1.28);
  }

  playJutsuSfx(kind: "rasengan" | "chidori" | "bunshin" | "kamehameha" | "portal", nowMs: number): void {
    const cooldown = kind === "bunshin" ? 650 : 380;
    if (!this.enabled || nowMs - this.lastJutsuSfxMs < cooldown) return;
    this.lastJutsuSfxMs = nowMs;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bus = this.ensureBus(ctx);
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    if (kind === "chidori") {
      osc.type = "sawtooth"; osc.frequency.setValueAtTime(1480, t); osc.frequency.exponentialRampToValueAtTime(420, t + 0.14);
      env.gain.setValueAtTime(0.11, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    } else if (kind === "rasengan") {
      osc.type = "sine"; osc.frequency.setValueAtTime(190, t); osc.frequency.exponentialRampToValueAtTime(520, t + 0.24);
      env.gain.setValueAtTime(0.14, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    } else if (kind === "bunshin") {
      osc.type = "triangle"; osc.frequency.setValueAtTime(140, t); osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      env.gain.setValueAtTime(0.24, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    } else if (kind === "kamehameha") {
      osc.type = "sawtooth"; osc.frequency.setValueAtTime(110, t); osc.frequency.exponentialRampToValueAtTime(280, t + 0.28);
      env.gain.setValueAtTime(0.14, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    } else {
      osc.type = "triangle"; osc.frequency.setValueAtTime(340, t); osc.frequency.exponentialRampToValueAtTime(680, t + 0.2);
      env.gain.setValueAtTime(0.11, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    }
    osc.connect(env); env.connect(bus); osc.start(t); osc.stop(t + 0.31);
  }

  tickDiscoBeat(nowMs: number): void {
    if (this.musicStyle !== "off") return;
    if (nowMs - this.lastDiscoBeatMs < 460) return;
    this.lastDiscoBeatMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(128, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.12);
    env.gain.setValueAtTime(0.24, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(env);
    env.connect(this.ensureBus(ctx));
    osc.start(now);
    osc.stop(now + 0.19);
  }

  dispose(): void {
    this.bgm.stop();
    this.recOnlyBgm.stop();
    if (this.customSource) {
      try { this.customSource.stop(); } catch { /* ignore */ }
      this.customSource = null;
    }
    this.customBuffer = null;
    try { this.keepOsc?.stop(); } catch { /* ignore */ }
    this.keepOsc = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.outBus = null;
    this.recDest = null;
    this.noiseBuffer = null;
  }
}
