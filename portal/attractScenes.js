const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const HAND_PTS = [
  [0, 0.34],
  [-0.14, 0.24], [-0.22, 0.12], [-0.28, 0], [-0.32, -0.1],
  [-0.1, 0.04], [-0.12, -0.14], [-0.12, -0.26], [-0.11, -0.36],
  [-0.02, 0.02], [-0.02, -0.18], [-0.01, -0.31], [0, -0.41],
  [0.06, 0.05], [0.08, -0.14], [0.09, -0.26], [0.1, -0.35],
  [0.14, 0.1], [0.18, -0.05], [0.21, -0.15], [0.23, -0.23],
];

export function drawAttractHandRig(ctx, w, h, t, pointer, reduced) {
  const cx = pointer.x * w;
  const cy = pointer.y * h;
  const scale = Math.min(w, h) * 0.56;
  const sway = reduced ? 0 : Math.sin(t * 0.0022) * 0.03;
  const pts = HAND_PTS.map((p, i) => [
    cx + (p[0] + sway * (i > 0 ? 1 : 0)) * scale,
    cy + p[1] * scale,
  ]);

  ctx.strokeStyle = "rgba(248, 250, 252, 0.58)";
  ctx.lineWidth = 2;
  for (const [a, b] of BONES) {
    ctx.beginPath();
    ctx.moveTo(pts[a][0], pts[a][1]);
    ctx.lineTo(pts[b][0], pts[b][1]);
    ctx.stroke();
  }
  for (let i = 0; i < pts.length; i += 1) {
    const tip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
    ctx.beginPath();
    ctx.arc(pts[i][0], pts[i][1], tip ? 4.5 : 2.8, 0, Math.PI * 2);
    ctx.fillStyle = i === 8 ? "#F04418" : tip ? "#38BDF8" : "#FAF7F0";
    ctx.fill();
  }
}

export function renderAttractFx(ctx, w, h, t, dt, pointer, fx, reduced) {
  const beams = ["#22C55E", "#38BDF8", "#EC4899", "#FACC15"];
  const speed = reduced ? 0.0004 : 0.0022;
  ctx.save();
  for (let i = 0; i < beams.length; i += 1) {
    const ox = ((i + 0.5) * w) / beams.length;
    const ang = Math.PI * 0.5 + Math.sin(t * speed + i * 1.4) * 0.55;
    ctx.beginPath();
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox + Math.cos(ang) * h * 1.35, Math.sin(ang) * h * 1.35);
    ctx.strokeStyle = beams[i];
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();

  drawAttractHandRig(ctx, w, h, t, pointer, reduced);

  for (let i = fx.bursts.length - 1; i >= 0; i -= 1) {
    const b = fx.bursts[i];
    b.x += b.vx * dt * 60;
    b.y += b.vy * dt * 60;
    b.life -= dt * 1.25;
    if (b.life <= 0) {
      fx.bursts.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = b.life;
    ctx.fillStyle = "#FB7185";
    ctx.beginPath();
    ctx.arc(b.x * w, b.y * h, b.size * b.life, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (fx.lightningAlpha > 0.01 && fx.boltPts.length > 1) {
    ctx.save();
    ctx.globalAlpha = fx.lightningAlpha;
    ctx.fillStyle = "rgba(186, 230, 253, 0.22)";
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(fx.boltPts[0][0] * w, fx.boltPts[0][1] * h);
    for (let i = 1; i < fx.boltPts.length; i += 1) {
      ctx.lineTo(fx.boltPts[i][0] * w, fx.boltPts[i][1] * h);
    }
    ctx.strokeStyle = "#E0F2FE";
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
    fx.lightningAlpha = Math.max(0, fx.lightningAlpha - dt * 3.5);
  }
}

export function renderAttractMandala(ctx, w, h, dt, trail) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
  ctx.lineWidth = 1;
  for (let s = 0; s < 6; s += 1) {
    const a = (s * Math.PI * 2) / 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * w, cy + Math.sin(a) * w);
    ctx.stroke();
  }

  for (let i = trail.length - 1; i >= 0; i -= 1) {
    const pt = trail[i];
    pt.life -= dt * 0.45;
    if (pt.life <= 0) {
      trail.splice(i, 1);
      continue;
    }
    const dx = pt.x * w - cx;
    const dy = pt.y * h - cy;
    ctx.save();
    ctx.globalAlpha = pt.life;
    ctx.fillStyle = pt.color;
    for (let s = 0; s < 6; s += 1) {
      const a = (s * Math.PI * 2) / 6;
      const rx = cx + dx * Math.cos(a) - dy * Math.sin(a);
      const ry = cy + dx * Math.sin(a) + dy * Math.cos(a);
      ctx.beginPath();
      ctx.arc(rx, ry, 5 * pt.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function hitCircleRect(cx, cy, r, rx, ry, rw, rh) {
  if (rw <= 0 || rh <= 0) return false;
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

export function renderAttractFlappy(ctx, w, h, nowMs, dt, bird, pipes, reduced, onCrash) {
  const floorH = Math.max(26, Math.round(h * 0.11));
  const floorY = h - floorH;
  const bx = w * 0.28;
  const r = 11;
  const pw = Math.max(38, Math.round(w * 0.095));
  const capOver = 4;
  const capH = 16;
  const gapPx = Math.max(96, h * 0.31);
  const speed = reduced ? 0.14 : 0.27;

  if (bird.crashTimer > 0) {
    bird.crashTimer = Math.max(0, bird.crashTimer - dt);
    bird.vy += 2.6 * dt;
    bird.y = Math.min((floorY - r) / h, bird.y + bird.vy * dt);
    if (bird.crashTimer === 0) {
      bird.y = 0.44;
      bird.vy = -0.25;
      bird.score = 0;
      pipes[0].x = 0.72;
      pipes[0].gapY = 0.44;
      pipes[0].passed = false;
      pipes[1].x = 1.26;
      pipes[1].gapY = 0.52;
      pipes[1].passed = false;
    }
  } else {
    bird.scroll = (bird.scroll || 0) + speed * w * dt;
    if (nowMs > bird.manualUntil) {
      const upcoming = pipes.find((p) => p.x * w + pw + capOver > bx - r) || pipes[0];
      const targetY = (upcoming.gapY * floorY) / h;
      if (bird.y > targetY + 0.025 && bird.vy > -0.18) {
        bird.vy = -0.66;
      }
    }
    bird.vy += 2.15 * dt;
    bird.y += bird.vy * dt;

    let hit = bird.y * h + r >= floorY || bird.y * h - r <= 2;

    for (const p of pipes) {
      p.x -= speed * dt;
      if (!p.passed && p.x * w + pw * 0.5 < bx) {
        p.passed = true;
        bird.score += 1;
      }
      if (p.x * w + pw + capOver < -10) {
        const other = pipes.find((o) => o !== p) || p;
        p.x = Math.max(1.06, other.x + 0.54);
        p.gapY = 0.28 + Math.random() * 0.42;
        p.passed = false;
      }

      const px = p.x * w;
      const topH = Math.max(capH + 8, Math.min(floorY - gapPx - capH - 8, p.gapY * floorY - gapPx * 0.5));
      const botY = topH + gapPx;
      const byPx = bird.y * h;
      if (
        hitCircleRect(bx, byPx, r - 1, px, 0, pw, topH - capH) ||
        hitCircleRect(bx, byPx, r - 1, px - capOver, topH - capH, pw + capOver * 2, capH) ||
        hitCircleRect(bx, byPx, r - 1, px - capOver, botY, pw + capOver * 2, capH) ||
        hitCircleRect(bx, byPx, r - 1, px, botY + capH, pw, floorY - (botY + capH))
      ) {
        hit = true;
      }
    }

    if (hit) {
      bird.crashTimer = 0.65;
      bird.vy = 0.2;
      bird.manualUntil = 0;
      onCrash();
    }
  }

  // Draw shaded flanged pipes
  for (const p of pipes) {
    const px = p.x * w;
    const topH = Math.max(capH + 8, Math.min(floorY - gapPx - capH - 8, p.gapY * floorY - gapPx * 0.5));
    const botY = topH + gapPx;
    const grad = ctx.createLinearGradient(px, 0, px + pw, 0);
    grad.addColorStop(0, "#3f6212");
    grad.addColorStop(0.35, "#bef264");
    grad.addColorStop(1, "#365314");

    ctx.fillStyle = grad;
    ctx.strokeStyle = "#12091a";
    ctx.lineWidth = 2;

    ctx.fillRect(px, 0, pw, topH - capH);
    ctx.strokeRect(px, -2, pw, topH - capH + 2);
    ctx.fillRect(px - capOver, topH - capH, pw + capOver * 2, capH);
    ctx.strokeRect(px - capOver, topH - capH, pw + capOver * 2, capH);

    ctx.fillRect(px, botY + capH, pw, floorY - (botY + capH));
    ctx.strokeRect(px, botY + capH, pw, floorY - (botY + capH) + 2);
    ctx.fillRect(px - capOver, botY, pw + capOver * 2, capH);
    ctx.strokeRect(px - capOver, botY, pw + capOver * 2, capH);
  }

  // Scrolling hazard ground
  ctx.fillStyle = "#bef264";
  ctx.fillRect(0, floorY, w, 4);
  ctx.fillStyle = "#1b0f26";
  ctx.fillRect(0, floorY + 4, w, floorH - 4);
  const step = 24;
  const off = (bird.scroll || 0) % step;
  ctx.fillStyle = "#ff5a1f";
  for (let x = -step - off; x < w + step; x += step) {
    ctx.fillRect(x, floorY + 7, 10, 6);
  }

  // Winged cyber-bird
  const byPx = Math.min(floorY - r, Math.max(r, bird.y * h));
  const tilt = bird.crashTimer > 0 ? 1.1 : Math.max(-0.45, Math.min(0.9, bird.vy * 0.9));
  ctx.save();
  ctx.translate(bx, byPx);
  ctx.rotate(tilt);
  ctx.fillStyle = "#ff5a1f";
  ctx.strokeStyle = "#12091a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, r + 2, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.moveTo(r - 1, -3);
  ctx.lineTo(r + 8, 1);
  ctx.lineTo(r - 1, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#faf5ff";
  ctx.beginPath();
  ctx.arc(4, -3, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#12091a";
  ctx.fillRect(4, -4, 2, 2);

  ctx.fillStyle = "#bef264";
  ctx.beginPath();
  ctx.ellipse(-3, 2 + Math.sin(nowMs * 0.018) * 2, 6, 3.8, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (bird.crashTimer > 0.35) {
    ctx.fillStyle = "rgba(255, 90, 31, 0.32)";
    ctx.fillRect(0, 0, w, h);
  }

  ctx.fillStyle = "#bef264";
  ctx.font = '700 28px "Silkscreen", monospace';
  ctx.fillText(String(bird.score), 18, 36);
}
