import { getStartOrbSpec, type SlicerState, type SlicedHalf, type TargetOrb } from "../math/slicerSim";

export interface BladeTrailPoint { x: number; y: number; tMs: number; }

export interface BladeCursor {
  id: string;
  x: number;
  y: number;
  active: boolean;
  color: string;
  trail: BladeTrailPoint[];
  skeleton?: readonly { x: number; y: number }[];
}

export function syncStageCanvas(canvas: HTMLCanvasElement): { width: number; height: number; dpr: number } {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return { width, height, dpr };
}

function drawStarPath(ctx: CanvasRenderingContext2D, rOuter: number, rInner: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4 - Math.PI * 0.5;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawTarget(ctx: CanvasRenderingContext2D, orb: TargetOrb, nowMs: number): void {
  ctx.save();
  ctx.translate(orb.x, orb.y);
  ctx.rotate(orb.rot);

  if (orb.kind === "bomb") {
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 3;
    for (let s = 0; s < 8; s += 1) {
      const a = (s * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (orb.radius - 2), Math.sin(a) * (orb.radius - 2));
      ctx.lineTo(Math.cos(a) * (orb.radius + 8), Math.sin(a) * (orb.radius + 8));
      ctx.stroke();
    }
    ctx.fillStyle = "#140a1f";
    ctx.beginPath();
    ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const pulse = 0.55 + 0.45 * Math.sin(nowMs * 0.02);
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(0, 0, orb.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(orb.radius * 0.72, -orb.radius * 0.72, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (orb.kind === "prism") {
    ctx.shadowColor = "#facc15";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = 2.5;
    drawStarPath(ctx, orb.radius * 1.15, orb.radius * 0.48);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  const outer = orb.kind === "melon" ? "#bef264" : "#ff5a1f";
  const inner = orb.kind === "melon" ? "#16a34a" : "#facc15";
  ctx.fillStyle = outer;
  ctx.strokeStyle = "#12091a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(0, 0, orb.radius * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.beginPath();
  ctx.arc(-orb.radius * 0.28, -orb.radius * 0.28, orb.radius * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHalf(ctx: CanvasRenderingContext2D, h: SlicedHalf): void {
  const outer = h.kind === "melon" ? "#bef264" : h.kind === "ember" ? "#ff5a1f" : "#facc15";
  const inner = h.kind === "melon" ? "#4ade80" : h.kind === "ember" ? "#fde047" : "#fef08a";
  ctx.save();
  ctx.globalAlpha = Math.max(0, h.life);
  ctx.translate(h.x, h.y);
  ctx.rotate(h.angle);

  ctx.beginPath();
  ctx.arc(0, 0, h.radius, h.side === 1 ? 0 : Math.PI, h.side === 1 ? Math.PI : Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = outer;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, h.radius * 0.74, h.side === 1 ? 0 : Math.PI, h.side === 1 ? Math.PI : Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = inner;
  ctx.fill();
  ctx.restore();
}

function drawBladeCursor(ctx: CanvasRenderingContext2D, cursor: BladeCursor): void {
  if (cursor.skeleton && cursor.skeleton.length >= 2) {
    ctx.save();
    ctx.strokeStyle = cursor.color;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cursor.skeleton[0]!.x, cursor.skeleton[0]!.y);
    for (let i = 1; i < cursor.skeleton.length; i += 1) {
      ctx.lineTo(cursor.skeleton[i]!.x, cursor.skeleton[i]!.y);
    }
    ctx.stroke();
    for (const pt of cursor.skeleton) {
      ctx.fillStyle = "#faf5ff";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (cursor.trail.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < cursor.trail.length; i += 1) {
      const a = cursor.trail[i - 1]!;
      const b = cursor.trail[i]!;
      const t = i / cursor.trail.length;
      ctx.strokeStyle = cursor.color;
      ctx.lineWidth = 3 + t * 13;
      ctx.globalAlpha = t * 0.85;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = "#faf5ff";
      ctx.lineWidth = 1.5 + t * 4.5;
      ctx.globalAlpha = t * 0.98;
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = cursor.color;
  ctx.strokeStyle = "#faf5ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cursor.x, cursor.y, cursor.active ? 11 : 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function renderSlicerScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: SlicerState,
  cursors: readonly BladeCursor[],
  cameraActive: boolean,
  handDetectedCount: number,
  nowMs: number,
): void {
  ctx.clearRect(0, 0, width, height);

  if (!cameraActive) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#190d26");
    bg.addColorStop(1, "#0d0614");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(190, 242, 100, 0.07)";
    ctx.lineWidth = 1;
    const step = 56;
    for (let x = (width % step) * 0.5; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = (height % step) * 0.5; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  for (const half of state.halves) drawHalf(ctx, half);
  for (const orb of state.targets) drawTarget(ctx, orb, nowMs);

  for (const sp of state.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.life);
    ctx.fillStyle = sp.color;
    ctx.fillRect(sp.x - sp.size * 0.5, sp.y - sp.size * 0.5, sp.size, sp.size);
    ctx.restore();
  }

  if (state.phase !== "playing") {
    const cardW = Math.min(430, width - 32);
    const cardH = 112;
    const cx = (width - cardW) * 0.5;
    const cy = Math.max(54, height * 0.5 - 128);

    ctx.save();
    ctx.fillStyle = "rgba(20, 10, 31, 0.9)";
    ctx.fillRect(cx, cy, cardW, cardH);
    ctx.strokeStyle = "#bef264";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx, cy, cardW, cardH);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ff5a1f";
    ctx.font = '400 25px "Bungee", sans-serif';
    ctx.fillText(state.phase === "gameover" ? "RONDE SELESAI!" : "HAND BLADE", width * 0.5, cy + 42);

    ctx.fillStyle = "#f5eff7";
    ctx.font = '700 14px "Chivo", sans-serif';
    ctx.fillText(
      state.phase === "gameover"
        ? `Skor Akhir: ${state.score}   |   Rekor: ${state.bestScore}`
        : "Tebas bola MULAI di bawah memakai jari atau klik layar.",
      width * 0.5,
      cy + 80,
    );

    const startOrb = getStartOrbSpec(width, height);
    drawTarget(
      ctx,
      {
        id: 0,
        kind: "melon",
        x: startOrb.x,
        y: startOrb.y,
        vx: 0,
        vy: 0,
        radius: startOrb.r + Math.sin(nowMs * 0.006) * 3,
        rot: nowMs * 0.002,
        vrot: 0,
        peaked: true,
      },
      nowMs,
    );
    ctx.fillStyle = "#12091a";
    ctx.font = '700 13px "Silkscreen", monospace';
    ctx.fillText("MULAI", startOrb.x, startOrb.y + 5);
    ctx.restore();
  }

  for (const cursor of cursors) drawBladeCursor(ctx, cursor);

  for (const c of state.callouts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.font = '700 18px "Silkscreen", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#12091a";
    ctx.fillText(c.text, c.x + 2, c.y + 2);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
    ctx.restore();
  }

  if (state.flashBomb > 0.01) {
    ctx.fillStyle = `rgba(239, 68, 68, ${(state.flashBomb * 0.42).toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  ctx.font = '700 26px "Silkscreen", monospace';
  ctx.fillStyle = "#bef264";
  ctx.fillText(`${state.score}`, 22, 40);

  if (cameraActive) {
    ctx.textAlign = "center";
    ctx.font = '700 12px "Chivo", sans-serif';
    const guide =
      handDetectedCount > 0
        ? `Pedang Jari Terbaca (${handDetectedCount})`
        : "Mundurkan sedikit telapak tangan agar terlihat utuh di kamera";
    const pillW = Math.min(width - 40, handDetectedCount > 0 ? 190 : 390);
    ctx.fillStyle = "rgba(20, 10, 31, 0.82)";
    ctx.fillRect((width - pillW) * 0.5, 14, pillW, 28);
    ctx.strokeStyle = handDetectedCount > 0 ? "#bef264" : "#facc15";
    ctx.lineWidth = 1.5;
    ctx.strokeRect((width - pillW) * 0.5, 14, pillW, 28);
    ctx.fillStyle = handDetectedCount > 0 ? "#bef264" : "#facc15";
    ctx.fillText(guide, width * 0.5, 32);
  }

  ctx.font = '700 15px "Silkscreen", monospace';
  ctx.textAlign = "right";
  if (state.mode === "zen") {
    ctx.fillStyle = "#22d3ee";
    ctx.fillText(`WAKTU ${Math.ceil(state.timeLeftSec)}d`, width - 22, 36);
  } else {
    const hearts = Array.from({ length: 3 }, (_, idx) => (idx < state.lives ? "[+]" : "[ ]")).join(" ");
    ctx.fillStyle = state.lives === 1 ? "#ef4444" : "#ff5a1f";
    ctx.fillText(`NYAWA ${hearts}`, width - 22, 36);
  }
  ctx.restore();
}
