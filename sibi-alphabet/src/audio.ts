const MARIMBA_LOOP = [523.25, 0, 659.25, 587.33, 440, 0, 523.25, 659.25];

export class SibiSound {
  private ctx: AudioContext | null = null;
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
    if (!val) {
      if (this.bgmTimerId !== null) {
        window.clearInterval(this.bgmTimerId);
        this.bgmTimerId = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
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
      this.bgmTimerId = window.setInterval(() => this.tickStudyBgm(), 240);
    }
  }

  private playMarimbaNote(freq: number, dur: number, peak: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(peak, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(gain);
    gain.connect(this.ensureBus(this.ctx));
    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  private tickStudyBgm(): void {
    if (!this._enabled || document.hidden || !this.ctx || this.ctx.state !== "running") return;
    const step = this.bgmStep;
    const freq = MARIMBA_LOOP[step % MARIMBA_LOOP.length] ?? 0;
    this.bgmStep = (step + 1) % 16;
    if (freq <= 0) return;

    this.playMarimbaNote(freq, 0.18, 0.1);
    if (step % 4 === 0) this.playMarimbaNote(freq * 0.25, 0.34, 0.11);
  }

  speakIndonesian(text: string): void {
    if (!this._enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "id-ID";
      utter.rate = 1.05;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted platforms
    }
  }

  playSignLock(stepIndex = 0): void {
    if (!this._enabled) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const freq = notes[stepIndex % notes.length] ?? 523.25;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.09);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.ensureBus(this.ctx));
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playWordComplete(): void {
    if (!this._enabled) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== "running") return;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ensureBus(this.ctx));
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  dispose(): void {
    if (this.bgmTimerId !== null) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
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
