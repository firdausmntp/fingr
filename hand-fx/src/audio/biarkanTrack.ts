export const TAKKAN_STEP_MS = 109;
export const TAKKAN_TOTAL_STEPS = 128;
export const AKULUPA_STEP_MS = 116;
export const AKULUPA_TOTAL_STEPS = 64;

export type TakkanPhase = "build" | "riser" | "drop";

const BAR_D = [880, 0, 739.99, 0, 739.99, 0, 739.99, 0, 659.25, 0, 739.99, 0, 783.99, 0, 739.99, 0] as const;
const BAR_BM = [739.99, 0, 587.33, 0, 587.33, 0, 587.33, 0, 554.37, 0, 587.33, 0, 659.25, 0, 587.33, 0] as const;
const BAR_GD = [587.33, 0, 587.33, 0, 493.88, 0, 587.33, 0, 783.99, 0, 739.99, 0, 659.25, 0, 0, 0] as const;
const BAR_BUILD = [659.25, 0, 659.25, 0, 554.37, 0, 587.33, 0, 659.25, 0, 0, 0, 739.99, 0, 880, 0] as const;
const BAR_RESOLVE = [659.25, 0, 739.99, 0, 659.25, 0, 554.37, 0, 587.33, 0, 0, 0, 587.33, 0, 0, 0] as const;

const TAKKAN_LEAD: readonly number[] = [...BAR_D, ...BAR_BM, ...BAR_GD, ...BAR_BUILD, ...BAR_D, ...BAR_BM, ...BAR_GD, ...BAR_RESOLVE];

const AKULUPA_LEAD: readonly number[] = [
  587.33, 0, 698.46, 0, 783.99, 0, 698.46, 0, 659.25, 0, 587.33, 0, 523.25, 0, 0, 0,
  523.25, 0, 659.25, 0, 659.25, 0, 587.33, 0, 523.25, 0, 493.88, 0, 440, 0, 0, 0,
  587.33, 0, 659.25, 0, 659.25, 0, 587.33, 0, 523.25, 0, 587.33, 0, 493.88, 0, 0, 0,
  523.25, 0, 587.33, 0, 587.33, 0, 523.25, 0, 493.88, 0, 523.25, 0, 587.33, 0, 0, 0,
];

const CHORD_D = [293.66, 369.99, 440] as const;
const CHORD_BM = [246.94, 293.66, 369.99] as const;
const CHORD_G = [196, 246.94, 293.66] as const;
const CHORD_EM = [246.94, 329.63, 392] as const;
const CHORD_A = [220, 277.18, 329.63] as const;
const CHORD_F = [349.23, 440, 523.25] as const;
const CHORD_AM = [220, 261.63, 329.63] as const;
const CHORD_DM = [293.66, 349.23, 440] as const;

function measureHold(notes: readonly number[], step: number): number {
  const leadHz = notes[step] ?? 0;
  if (leadHz <= 0) return 0;
  let hold = 1;
  while (step + hold < notes.length && notes[step + hold] === 0 && hold < 4) hold += 1;
  return hold;
}

function resolveHarmony(step: number): { bassHz: number; chordHz: readonly number[] } {
  const bar = Math.floor(step / 16);
  const inBar = step % 16;
  if (bar === 0 || bar === 4) return { bassHz: 73.42, chordHz: CHORD_D };
  if (bar === 1 || bar === 5) return { bassHz: 61.74, chordHz: CHORD_BM };
  if (bar === 2 || bar === 6) return inBar < 8 ? { bassHz: 98.0, chordHz: CHORD_G } : { bassHz: 73.42, chordHz: CHORD_D };
  if (bar === 3) return inBar < 8 ? { bassHz: 82.41, chordHz: CHORD_EM } : { bassHz: 110.0, chordHz: CHORD_A };
  if (inBar < 4) return { bassHz: 82.41, chordHz: CHORD_EM };
  if (inBar < 8) return { bassHz: 110.0, chordHz: CHORD_A };
  return { bassHz: 73.42, chordHz: CHORD_D };
}

export interface TakkanStepSpec {
  step: number;
  phase: TakkanPhase;
  leadHz: number;
  holdSteps: number;
  bassHz: number;
  chordHz: readonly number[];
  kick: boolean;
  offbeatDonk: boolean;
  clap: boolean;
  hat: boolean;
}

export function getTakkanStepSpec(rawStep: number): TakkanStepSpec {
  const step = ((Math.trunc(rawStep) % TAKKAN_TOTAL_STEPS) + TAKKAN_TOTAL_STEPS) % TAKKAN_TOTAL_STEPS;
  const phase: TakkanPhase = step < 48 ? "build" : step < 64 ? "riser" : "drop";
  const leadHz = TAKKAN_LEAD[step] ?? 0;
  const holdSteps = measureHold(TAKKAN_LEAD, step);
  const { bassHz, chordHz } = resolveHarmony(step);

  if (phase === "build") {
    return {
      step, phase, leadHz, holdSteps, bassHz, chordHz,
      kick: step % 8 === 0,
      offbeatDonk: false,
      clap: false,
      hat: step % 4 === 2,
    };
  }
  if (phase === "riser") {
    return {
      step, phase, leadHz, holdSteps, bassHz, chordHz,
      kick: step < 56 ? step % 2 === 0 : true,
      offbeatDonk: false,
      clap: step >= 56,
      hat: true,
    };
  }
  return {
    step, phase, leadHz, holdSteps, bassHz, chordHz,
    kick: step % 4 === 0 || step % 16 === 11 || step % 16 === 14,
    offbeatDonk: step % 4 === 2 && step < 124,
    clap: step % 8 === 4 || (step >= 124 && step % 2 === 0),
    hat: true,
  };
}

function playNoiseHit(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, type: BiquadFilterType, freq: number, dur: number, peak: number): void {
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, now);
  const env = ctx.createGain();
  env.gain.setValueAtTime(peak, now);
  env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  src.connect(filter);
  filter.connect(env);
  env.connect(out);
  src.start(now);
  src.stop(now + dur + 0.015);
}

function playKick(ctx: AudioContext, out: AudioNode, peak: number): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
  env.gain.setValueAtTime(peak, now);
  env.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
  osc.connect(env);
  env.connect(out);
  osc.start(now);
  osc.stop(now + 0.16);
}

function playDonkBass(ctx: AudioContext, out: AudioNode, bassHz: number, peak: number): void {
  const now = ctx.currentTime;
  const sub = ctx.createOscillator();
  const punch = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  sub.type = "sawtooth";
  punch.type = "triangle";
  sub.frequency.setValueAtTime(bassHz, now);
  punch.frequency.setValueAtTime(bassHz * 2, now);
  filter.type = "lowpass";
  filter.Q.setValueAtTime(4.0, now);
  filter.frequency.setValueAtTime(1120, now);
  filter.frequency.exponentialRampToValueAtTime(175, now + 0.12);
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(peak, now + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
  sub.connect(filter);
  punch.connect(filter);
  filter.connect(env);
  env.connect(out);
  sub.start(now);
  punch.start(now);
  sub.stop(now + 0.14);
  punch.stop(now + 0.14);
}

function playChords(ctx: AudioContext, out: AudioNode, chordHz: readonly number[], peak: number, dur: number): void {
  const now = ctx.currentTime;
  for (const freq of chordHz) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }
}

export function playTakkanStep(ctx: AudioContext, out: AudioNode, noise: AudioBuffer | null, rawStep: number, boosted: boolean): void {
  const s = getTakkanStepSpec(rawStep);
  const now = ctx.currentTime;

  if (s.kick) playKick(ctx, out, s.phase === "drop" ? (boosted ? 0.26 : 0.21) : 0.13);
  if (s.offbeatDonk) playDonkBass(ctx, out, s.bassHz, boosted ? 0.16 : 0.125);
  if (noise) {
    if (s.clap) playNoiseHit(ctx, out, noise, "bandpass", 1850, 0.075, s.phase === "riser" ? 0.08 : 0.12);
    if (s.hat) playNoiseHit(ctx, out, noise, "highpass", 7500, 0.032, s.phase === "drop" ? 0.04 : 0.022);
  }
  if (s.phase === "riser" && s.step % 2 === 0) {
    const sw = ctx.createOscillator();
    const swEnv = ctx.createGain();
    sw.type = "sawtooth";
    sw.frequency.setValueAtTime(220 + (s.step - 48) * 38, now);
    swEnv.gain.setValueAtTime(0.03, now);
    swEnv.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
    sw.connect(swEnv);
    swEnv.connect(out);
    sw.start(now);
    sw.stop(now + 0.1);
  }
  if (s.phase === "build" && s.step % 8 === 0) playChords(ctx, out, s.chordHz, 0.024, 0.26);
  else if (s.phase === "drop" && (s.step % 8 === 0 || s.step % 8 === 3)) playChords(ctx, out, s.chordHz, 0.032, 0.12);

  if (s.leadHz > 0) {
    const dur = Math.max(0.11, s.holdSteps * 0.105);
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    if (s.phase === "drop") {
      const oSub = ctx.createOscillator();
      o1.type = "sawtooth";
      o2.type = "triangle";
      oSub.type = "sawtooth";
      o1.frequency.setValueAtTime(s.leadHz, now);
      o2.frequency.setValueAtTime(s.leadHz, now);
      o2.detune.setValueAtTime(11, now);
      oSub.frequency.setValueAtTime(s.leadHz * 0.5, now);
      oSub.connect(filter);
      oSub.start(now);
      oSub.stop(now + dur + 0.02);
    } else {
      o1.type = "triangle";
      o2.type = "sine";
      o1.frequency.setValueAtTime(s.leadHz, now);
      o2.frequency.setValueAtTime(s.leadHz * 2, now);
    }
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(s.phase === "drop" ? 3100 : 2100, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(s.phase === "drop" ? (boosted ? 0.095 : 0.078) : 0.062, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    o1.connect(filter);
    o2.connect(filter);
    filter.connect(env);
    env.connect(out);
    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.02);
    o2.stop(now + dur + 0.02);
  }
}

export function playAkuLupaStep(ctx: AudioContext, out: AudioNode, noise: AudioBuffer | null, rawStep: number, boosted: boolean): void {
  const step = ((Math.trunc(rawStep) % AKULUPA_TOTAL_STEPS) + AKULUPA_TOTAL_STEPS) % AKULUPA_TOTAL_STEPS;
  const bar = Math.floor(step / 16);
  const bassTable = [87.31, 110.0, 98.0, 73.42] as const;
  const chords = [CHORD_F, CHORD_AM, CHORD_G, CHORD_DM] as const;
  const bassHz = bassTable[bar] ?? 87.31;
  const chordHz = chords[bar] ?? CHORD_F;
  const leadHz = AKULUPA_LEAD[step] ?? 0;

  if (step % 4 === 0) playKick(ctx, out, boosted ? 0.24 : 0.19);
  if (step % 4 === 2) playDonkBass(ctx, out, bassHz, boosted ? 0.16 : 0.125);
  if (noise && step % 8 === 4) playNoiseHit(ctx, out, noise, "bandpass", 1750, 0.08, 0.1);
  if (step % 8 === 0) playChords(ctx, out, chordHz, 0.025, 0.22);

  if (leadHz > 0) {
    const hold = measureHold(AKULUPA_LEAD, step);
    const dur = Math.max(0.11, hold * 0.11);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(leadHz, now);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(boosted ? 0.092 : 0.074, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(filter);
    filter.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}
