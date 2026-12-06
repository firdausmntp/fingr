import { renderAttractFace, renderAttractJutsu, renderAttractSibi, renderAttractSynth } from "./attractExtra.js";
import { renderAttractNinja } from "./attractNinja.js";
import { renderAttractFlappy, renderAttractFx, renderAttractMandala } from "./attractScenes.js";

export function createAttractPlayer(canvas, coordsEl, onPlayTone) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { setMode() {} };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let mode = "fx";
  let paused = false;
  let rafId = null;
  let lastT = performance.now();
  const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };

  const fx = { bursts: [], lightningAlpha: 0, boltPts: [], toggle: 0 };
  const padFlash = [0, 0, 0, 0, 0, 0];
  const padRipples = [];
  let lastHoveredPad = -1;
  const padFreqs = [340, 220, 480, 170, 95, 580];

  const bird = { y: 0.44, vy: 0, manualUntil: 0, score: 0, crashTimer: 0, scroll: 0 };
  const pipes = [
    { x: 0.72, gapY: 0.44, passed: false },
    { x: 1.26, gapY: 0.52, passed: false },
  ];

  const trail = [];
  const mandalaColors = ["#C084FC", "#22D3EE", "#F04418", "#34D399"];
  let colorIdx = 0;
  const ninja = { orbs: [], halves: [], blade: [], spawnT: 0.2, score: 0, manualUntil: 0 };
  const sibi = { idx: 0, lastSwitchMs: performance.now() };
  let faceStage = 0;

  function triggerFxBurst(nx, ny) {
    fx.toggle = (fx.toggle + 1) % 2;
    if (fx.toggle === 0) {
      fx.lightningAlpha = 1;
      fx.boltPts = [];
      let bx = nx;
      fx.boltPts.push([bx, 0]);
      for (let i = 1; i <= 7; i += 1) {
        bx += (Math.random() - 0.5) * 0.09;
        fx.boltPts.push([bx, i / 7]);
      }
      onPlayTone("thunder", 140);
    } else {
      for (let i = 0; i < 12; i += 1) {
        fx.bursts.push({
          x: nx,
          y: ny,
          vx: (Math.random() - 0.5) * 0.008,
          vy: -0.004 - Math.random() * 0.007,
          life: 1,
          size: 5 + Math.random() * 6,
        });
      }
      onPlayTone("chime", 760);
    }
  }

  function hitDrumPad(idx, x, y) {
    padFlash[idx] = 1;
    padRipples.push({ x, y, r: 10, alpha: 1 });
    onPlayTone("drum", padFreqs[idx] || 180);
  }

  canvas.addEventListener("pointermove", (ev) => {
    const rect = canvas.getBoundingClientRect();
    pointer.tx = Math.max(0.08, Math.min(0.92, (ev.clientX - rect.left) / rect.width));
    pointer.ty = Math.max(0.1, Math.min(0.9, (ev.clientY - rect.top) / rect.height));
    if (mode === "canvas") {
      trail.push({ x: pointer.tx, y: pointer.ty, life: 1, color: mandalaColors[colorIdx] });
      if (trail.length > 90) trail.shift();
    } else if (mode === "ninja") {
      ninja.manualUntil = performance.now() + 2600;
    }
  });

  canvas.addEventListener("pointerdown", (ev) => {
    const rect = canvas.getBoundingClientRect();
    const nx = (ev.clientX - rect.left) / rect.width;
    const ny = (ev.clientY - rect.top) / rect.height;

    if (mode === "fx") {
      triggerFxBurst(nx, ny);
    } else if (mode === "drum") {
      const col = Math.min(2, Math.max(0, Math.floor(nx * 3)));
      const row = Math.min(1, Math.max(0, Math.floor(ny * 2)));
      hitDrumPad(row * 3 + col, nx * rect.width, ny * rect.height);
    } else if (mode === "flappy") {
      if (bird.crashTimer <= 0) {
        bird.vy = -0.68;
        bird.manualUntil = performance.now() + 3500;
        onPlayTone("flap", 440);
      }
    } else if (mode === "canvas") {
      colorIdx = (colorIdx + 1) % mandalaColors.length;
      onPlayTone("chime", 640);
    } else if (mode === "ninja") {
      ninja.manualUntil = performance.now() + 3200;
      onPlayTone("chime", 720);
    } else if (mode === "sibi") {
      sibi.idx = (sibi.idx + 1) % 4;
      sibi.lastSwitchMs = performance.now();
      onPlayTone("chime", 780);
    } else if (mode === "synth") {
      onPlayTone("chime", 260 + nx * 520);
    } else if (mode === "jutsu") {
      onPlayTone("chime", 680);
    } else if (mode === "face") {
      faceStage = (faceStage + 1) % 3;
      onPlayTone("chime", 820);
    }
  });

  function renderDrum(w, h, dt) {
    const colors = ["#F59E0B", "#0EA5E9", "#A855F7", "#F04418", "#10B981", "#EC4899"];
    const gap = 12;
    const padW = (w - gap * 4) / 3;
    const padH = (h - gap * 3) / 2;

    let hitNow = -1;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const idx = r * 3 + c;
        const x = gap + c * (padW + gap);
        const y = gap + r * (padH + gap);
        const inside =
          pointer.x * w >= x &&
          pointer.x * w <= x + padW &&
          pointer.y * h >= y &&
          pointer.y * h <= y + padH;
        if (inside) hitNow = idx;

        padFlash[idx] = Math.max(0, padFlash[idx] - dt * 3.4);
        const glow = padFlash[idx];
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, padW, padH, 10);
        ctx.fillStyle = glow > 0.05 ? `${colors[idx]}44` : "rgba(255, 255, 255, 0.04)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = glow > 0.05 ? colors[idx] : "rgba(148, 163, 184, 0.25)";
        ctx.stroke();
        ctx.restore();
      }
    }
    if (hitNow !== -1 && hitNow !== lastHoveredPad) {
      hitDrumPad(hitNow, pointer.x * w, pointer.y * h);
    }
    lastHoveredPad = hitNow;

    for (let i = padRipples.length - 1; i >= 0; i -= 1) {
      const rp = padRipples[i];
      rp.r += dt * 160;
      rp.alpha -= dt * 2.4;
      if (rp.alpha <= 0) {
        padRipples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = rp.alpha;
      ctx.strokeStyle = "#34D399";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function loop(nowMs) {
    if (document.hidden || paused) {
      rafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastT) / 1000));
    lastT = nowMs;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    pointer.x += (pointer.tx - pointer.x) * 0.16;
    pointer.y += (pointer.ty - pointer.y) * 0.16;
    if (coordsEl) coordsEl.textContent = `${pointer.x.toFixed(2)} / ${pointer.y.toFixed(2)}`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (mode === "fx") renderAttractFx(ctx, w, h, nowMs, dt, pointer, fx, reducedMotion.matches);
    else if (mode === "drum") renderDrum(w, h, dt);
    else if (mode === "flappy") {
      renderAttractFlappy(ctx, w, h, nowMs, dt, bird, pipes, reducedMotion.matches, () =>
        onPlayTone("thunder", 115),
      );
    } else if (mode === "ninja") {
      renderAttractNinja(ctx, w, h, nowMs, dt, pointer, ninja, reducedMotion.matches, () =>
        onPlayTone("chime", 690),
      );
    } else if (mode === "sibi") {
      renderAttractSibi(ctx, w, h, nowMs, sibi);
    } else if (mode === "synth") {
      renderAttractSynth(ctx, w, h, nowMs, pointer);
    } else if (mode === "jutsu") {
      renderAttractJutsu(ctx, w, h, nowMs, pointer);
    } else if (mode === "face") {
      renderAttractFace(ctx, w, h, nowMs, faceStage);
    } else renderAttractMandala(ctx, w, h, dt, trail);

    rafId = window.requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !paused && rafId === null) {
      lastT = performance.now();
      rafId = window.requestAnimationFrame(loop);
    }
  });

  rafId = window.requestAnimationFrame(loop);
  return {
    setMode(nextMode) {
      mode = nextMode;
      if (paused) {
        lastT = performance.now();
        paused = false;
        loop(lastT);
        paused = true;
      }
    },
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (!paused && rafId === null && !document.hidden) {
        lastT = performance.now();
        rafId = window.requestAnimationFrame(loop);
      }
    },
  };
}
