import type { JutsuId } from "./config";

// Japanese In-sen pentatonic scale (D4, Eb4, G4, A4, C5, D5)
const INSEN_BASS = [73.42, 0, 73.42, 77.78, 98.0, 0, 110.0, 98.0];
const INSEN_SHAMISEN = [293.66, 311.13, 392.0, 440.0, 523.25, 440.0, 392.0, 311.13];

export class JutsuAudioEngine {
  private ctx: AudioContext | null = null;
  private outBus: GainNode | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private keepOsc: OscillatorNode | null = null;
  private bgmTimerId: number | null = null;
  private step = 0;
  private lastCastMs = -Infinity;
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
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      keep.connect(gain); gain.connect(this.recDest); keep.start();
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
    if (this.bgmTimerId === null) {
      this.bgmTimerId = window.setInterval(() => this.tickTaikoShamisen(), 155);
    }
  }

  private playTone(freq: number, dur: number, wave: OscillatorType, peak: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = wave; osc.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(peak, t);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(env); env.connect(this.ensureBus(this.ctx));
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  private tickTaikoShamisen(): void {
    if (this.muted || document.hidden || !this.ctx || this.ctx.state !== "running") return;
    const i = this.step % 8;
    const bass = INSEN_BASS[i] ?? 0;
    if (i % 4 === 0) {
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
      g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(this.ensureBus(this.ctx)); o.start(t); o.stop(t + 0.19);
    }
    if (bass > 0) this.playTone(bass, 0.16, "triangle", 0.14);
    const note = INSEN_SHAMISEN[this.step % INSEN_SHAMISEN.length] ?? 293.66;
    if (i % 2 === 0 || this.step % 4 === 3) this.playTone(note, 0.13, "sawtooth", 0.065);
    this.step = (this.step + 1) % 16;
  }

  playSealChime(stepIdx = 0): void {
    if (this.muted) return;
    void this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    this.playTone(440 * Math.pow(1.12, stepIdx), 0.14, "triangle", 0.14);
  }

  playJutsuCast(id: Exclude<JutsuId, "auto">, nowMs: number, force = false): void {
    if (this.muted || (!force && nowMs - this.lastCastMs < 460)) return;
    this.lastCastMs = nowMs;
    void this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    if (id === "chidori") {
      osc.type = "sawtooth"; osc.frequency.setValueAtTime(1600, t); osc.frequency.exponentialRampToValueAtTime(440, t + 0.16);
      env.gain.setValueAtTime(0.14, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    } else if (id === "tsukuyomi" || id === "susanoo") {
      osc.type = "sine"; osc.frequency.setValueAtTime(88, t); osc.frequency.exponentialRampToValueAtTime(220, t + 0.34);
      env.gain.setValueAtTime(0.18, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    } else if (id === "shinra") {
      osc.type = "triangle"; osc.frequency.setValueAtTime(190, t); osc.frequency.exponentialRampToValueAtTime(36, t + 0.32);
      env.gain.setValueAtTime(0.28, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    } else if (id === "katon" || id === "rasenshuriken") {
      osc.type = "sawtooth"; osc.frequency.setValueAtTime(150, t); osc.frequency.exponentialRampToValueAtTime(360, t + 0.25);
      env.gain.setValueAtTime(0.15, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
    } else {
      osc.type = "sine"; osc.frequency.setValueAtTime(220, t); osc.frequency.exponentialRampToValueAtTime(540, t + 0.22);
      env.gain.setValueAtTime(0.16, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    }
    osc.connect(env); env.connect(this.ensureBus(this.ctx)); osc.start(t); osc.stop(t + 0.37);
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (!next) void this.unlock();
    else if (this.bgmTimerId !== null) { window.clearInterval(this.bgmTimerId); this.bgmTimerId = null; }
  }

  dispose(): void {
    if (this.bgmTimerId !== null) { window.clearInterval(this.bgmTimerId); this.bgmTimerId = null; }
    try { this.keepOsc?.stop(); } catch { /* ignore */ }
    this.keepOsc = null;
    if (this.ctx) { void this.ctx.close(); this.ctx = null; }
    this.outBus = null; this.recDest = null;
  }
}
