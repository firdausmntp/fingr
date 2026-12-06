export type GrooveId =
  | "off"
  | "funk-108"
  | "hiphop-92"
  | "techno-126"
  | "metro-90"
  | "metro-110"
  | "metro-128";

const GROOVE_PATTERNS: Record<
  "funk-108" | "hiphop-92" | "techno-126",
  { stepMs: number; bass: readonly number[]; chord: readonly number[]; wave: OscillatorType }
> = {
  "funk-108": {
    stepMs: 139,
    bass: [73.4, 0, 73.4, 110, 0, 98, 73.4, 87.3],
    chord: [293.7, 0, 0, 349.2, 0, 0, 440, 0],
    wave: "sawtooth",
  },
  "hiphop-92": {
    stepMs: 163,
    bass: [55, 0, 0, 65.4, 0, 73.4, 0, 65.4],
    chord: [220, 0, 0, 0, 261.6, 0, 329.6, 0],
    wave: "triangle",
  },
  "techno-126": {
    stepMs: 119,
    bass: [65.4, 130.8, 65.4, 130.8, 77.8, 155.6, 87.3, 174.6],
    chord: [0, 392, 0, 392, 0, 466.2, 0, 523.3],
    wave: "sawtooth",
  },
};

export class BackingGroovePlayer {
  private timerId: number | null = null;
  private activeId: GrooveId = "off";
  private step = 0;

  constructor(private readonly getAudio: () => { ctx: AudioContext; out: AudioNode } | null) {}

  setGroove(id: GrooveId): void {
    if (id === this.activeId && (id === "off" || this.timerId !== null)) return;
    this.stop();
    if (id === "off") return;

    const target = this.getAudio();
    if (!target) return;
    this.activeId = id;
    this.step = 0;

    if (id.startsWith("metro-")) {
      const bpm = Number(id.split("-")[1]) || 110;
      const ms = Math.round((60 / bpm) * 1000);
      this.playMetronomeTick();
      this.timerId = window.setInterval(() => this.playMetronomeTick(), ms);
      return;
    }

    const pattern = GROOVE_PATTERNS[id as keyof typeof GROOVE_PATTERNS];
    if (!pattern) return;
    this.tickPattern(pattern);
    this.timerId = window.setInterval(() => this.tickPattern(pattern), pattern.stepMs);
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

  private playMetronomeTick(): void {
    if (document.hidden) return;
    const target = this.getAudio();
    if (!target || target.ctx.state !== "running") return;
    const accented = this.step % 4 === 0;
    this.step += 1;
    this.playTone(target.ctx, target.out, accented ? 1200 : 840, 0.045, "triangle", accented ? 0.14 : 0.08, 2400);
  }

  private tickPattern(spec: (typeof GROOVE_PATTERNS)[keyof typeof GROOVE_PATTERNS]): void {
    if (document.hidden) return;
    const target = this.getAudio();
    if (!target || target.ctx.state !== "running") return;
    const { ctx, out } = target;

    const idx = this.step % 8;
    const bassFreq = spec.bass[idx] ?? 0;
    if (bassFreq > 0) this.playTone(ctx, out, bassFreq, 0.17, "triangle", 0.15, 580);

    const chordFreq = spec.chord[idx] ?? 0;
    if (chordFreq > 0) this.playTone(ctx, out, chordFreq, 0.13, spec.wave, 0.095, 1650);

    if (idx % 2 === 1) {
      this.playTone(ctx, out, 1850, 0.025, "square", 0.04, 2400);
    }
    this.step = (this.step + 1) % 16;
  }

  stop(): void {
    this.activeId = "off";
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.step = 0;
  }
}
