const THEMES = {
  fx: { bass: [55, 55, 65.4, 73.4], lead: [220, 261.6, 329.6, 392, 329.6, 261.6, 440, 392], wave: "sawtooth" },
  drum: { bass: [73.4, 0, 73.4, 98, 82.4, 0, 110, 98], lead: [293.7, 349.2, 440, 523.3], wave: "triangle" },
  flappy: { bass: [130.8, 130.8, 164.8, 196], lead: [523.3, 659.3, 784, 659.3, 880, 784, 659.3, 587.3], wave: "square" },
  canvas: { bass: [130.8, 196, 164.8, 146.8], lead: [523.3, 587.3, 659.3, 784, 1046.5, 784, 659.3, 587.3], wave: "sine" },
  ninja: { bass: [65.4, 65.4, 77.8, 87.3], lead: [261.6, 311.1, 392, 466.2, 392, 311.1, 523.3, 392], wave: "sawtooth" },
  sibi: { bass: [146.8, 174.6, 220, 196], lead: [440, 523.3, 587.3, 659.3, 587.3, 523.3, 440, 392], wave: "triangle" },
  synth: { bass: [65.4, 130.8, 55, 110, 87.3, 174.6, 98, 196], lead: [261.6, 329.6, 392, 493.9, 523.3, 493.9, 392, 329.6], wave: "sawtooth" },
  jutsu: { bass: [73.42, 73.42, 77.78, 98.0], lead: [293.66, 311.13, 392.0, 440.0, 523.25, 440.0, 392.0, 311.13], wave: "sawtooth" },
  face: { bass: [65.41, 65.41, 87.31, 98.0], lead: [261.63, 329.63, 392.0, 523.25, 493.88, 392.0, 329.63, 293.66], wave: "triangle" },
};

export function createArcadeBgm() {
  let ctx = null;
  let timerId = null;
  let enabled = false;
  let themeId = "fx";
  let step = 0;

  function ensureCtx() {
    if (!window.AudioContext) return null;
    if (!ctx) ctx = new window.AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  function triggerNote(freq, dur, wave, peak, cutoff = 1600) {
    if (!ctx || ctx.state !== "running" || freq <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function tickStep() {
    if (!enabled || document.hidden || !ctx || ctx.state !== "running") return;
    const theme = THEMES[themeId] || THEMES.fx;
    const bassFreq = theme.bass[Math.floor(step / 2) % theme.bass.length] || 0;
    const leadFreq = theme.lead[step % theme.lead.length] || 0;
    if (step % 2 === 0 && bassFreq > 0) {
      triggerNote(bassFreq, 0.19, "triangle", 0.055, 620);
    }
    if (leadFreq > 0 && (step % 2 === 0 || step % 4 === 3)) {
      triggerNote(leadFreq, 0.14, theme.wave, 0.034, 1900);
    }
    step = (step + 1) % 32;
  }

  function syncLoop() {
    if (enabled && timerId === null) {
      ensureCtx();
      timerId = window.setInterval(tickStep, 125);
    } else if (!enabled && timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  return {
    setEnabled(next) {
      enabled = Boolean(next);
      if (enabled) ensureCtx();
      syncLoop();
    },
    setTheme(nextId) {
      if (THEMES[nextId]) themeId = nextId;
    },
    playTone(kind, freq) {
      if (!enabled || document.hidden) return;
      const ac = ensureCtx();
      if (!ac || ac.state !== "running") return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const env = ac.createGain();
      osc.type = kind === "thunder" ? "sawtooth" : kind === "drum" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (kind === "drum" || kind === "thunder") {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.4), now + 0.12);
      } else {
        osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.08);
      }
      env.gain.setValueAtTime(0.09, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(env);
      env.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    },
    dispose() {
      enabled = false;
      syncLoop();
      if (ctx) {
        void ctx.close();
        ctx = null;
      }
    },
  };
}
