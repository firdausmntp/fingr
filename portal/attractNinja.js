export function renderAttractNinja(ctx, w, h, nowMs, dt, pointer, ninja, reduced, onSlice) {
  ninja.spawnT -= dt;
  if (ninja.spawnT <= 0) {
    ninja.spawnT = reduced ? 1.2 : 0.72;
    const colors = ["#bef264", "#ff5a1f", "#facc15"];
    const rx = 0.2 + Math.random() * 0.6;
    ninja.orbs.push({
      x: rx * w,
      y: h + 24,
      vx: (w * 0.5 - rx * w) * 0.45 + (Math.random() - 0.5) * 60,
      vy: -Math.sqrt(2 * 520 * (h * (0.58 + Math.random() * 0.24))),
      r: 20,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }

  const autoBladeX = w * (0.5 + Math.sin(nowMs * 0.0038) * 0.34);
  const autoBladeY = h * (0.44 + Math.cos(nowMs * 0.0052) * 0.24);
  const usePointer = nowMs < ninja.manualUntil;
  const bx = usePointer ? pointer.x * w : autoBladeX;
  const by = usePointer ? pointer.y * h : autoBladeY;

  ninja.blade.push({ x: bx, y: by, life: 1 });
  if (ninja.blade.length > 14) ninja.blade.shift();
  for (let i = ninja.blade.length - 1; i >= 0; i -= 1) {
    ninja.blade[i].life -= dt * 5.2;
    if (ninja.blade[i].life <= 0) ninja.blade.splice(i, 1);
  }

  for (let i = ninja.orbs.length - 1; i >= 0; i -= 1) {
    const o = ninja.orbs[i];
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.vy += 520 * dt;

    const dx = o.x - bx;
    const dy = o.y - by;
    if (dx * dx + dy * dy <= (o.r + 16) * (o.r + 16)) {
      ninja.orbs.splice(i, 1);
      ninja.score += 10;
      onSlice();
      for (const side of [-1, 1]) {
        ninja.halves.push({
          x: o.x + side * 6,
          y: o.y,
          vx: o.vx + side * 95,
          vy: -90,
          r: o.r,
          side,
          ang: 0.4 * side,
          color: o.color,
          life: 1,
        });
      }
      continue;
    }
    if (o.y > h + 50 && o.vy > 0) ninja.orbs.splice(i, 1);
  }

  for (let i = ninja.halves.length - 1; i >= 0; i -= 1) {
    const hf = ninja.halves[i];
    hf.x += hf.vx * dt;
    hf.y += hf.vy * dt;
    hf.vy += 520 * dt;
    hf.ang += hf.side * 4 * dt;
    hf.life -= dt * 1.4;
    if (hf.life <= 0) {
      ninja.halves.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = hf.life;
    ctx.translate(hf.x, hf.y);
    ctx.rotate(hf.ang);
    ctx.fillStyle = hf.color;
    ctx.beginPath();
    ctx.arc(0, 0, hf.r, hf.side === 1 ? 0 : Math.PI, hf.side === 1 ? Math.PI : Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  for (const o of ninja.orbs) {
    ctx.save();
    ctx.fillStyle = o.color;
    ctx.strokeStyle = "#12091a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.arc(o.x - 5, o.y - 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (ninja.blade.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 1; i < ninja.blade.length; i += 1) {
      const a = ninja.blade[i - 1];
      const b = ninja.blade[i];
      const t = i / ninja.blade.length;
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2 + t * 9;
      ctx.globalAlpha = t * 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.fillStyle = "#bef264";
  ctx.font = '700 26px "Silkscreen", monospace';
  ctx.fillText(String(ninja.score), 18, 36);
}
