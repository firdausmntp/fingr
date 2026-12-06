interface HeartParticle {
  kind: "heart" | "spark";
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  phase: number;
  fill: string;
  outline: string;
}

const HEART_PALETTE: readonly [string, string][] = [
  ["#FFB6CB", "#E6648C"],
  ["#FF8CB4", "#DC4678"],
  ["#FFBEE6", "#E66EAA"],
  ["#FFCDBE", "#EB8778"],
  ["#FFAAD2", "#E15A96"],
];

const DARK_INK = "#321E3C";
const HEART_SAMPLES = 40;
const HEART_UNIT: readonly [number, number][] = Array.from(
  { length: HEART_SAMPLES },
  (_, i) => {
    const t = (i / HEART_SAMPLES) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    return [x / 16, y / 16];
  },
);

function drawCuteHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  outline: string,
): void {
  if (size < 2) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < HEART_UNIT.length; i += 1) {
    const u = HEART_UNIT[i]!;
    const px = cx + u[0] * size;
    const py = cy + u[1] * size;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1, size / 9);
  ctx.strokeStyle = outline;
  ctx.stroke();

  // Top-left gloss highlight
  ctx.beginPath();
  ctx.ellipse(
    cx - size * 0.45,
    cy - size * 0.32,
    Math.max(1, size * 0.19),
    Math.max(1, size * 0.1),
    -0.6,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fill();

  if (size >= 14) {
    const eyeR = Math.max(1.2, size * 0.085);
    const ey = cy + size * 0.08;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * size * 0.52, cy + size * 0.28, size * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 130, 155, 0.78)";
      ctx.fill();

      const ex = cx + sx * size * 0.31;
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
      ctx.fillStyle = DARK_INK;
      ctx.fill();

      if (size >= 22) {
        ctx.beginPath();
        ctx.arc(ex - eyeR * 0.3, ey - eyeR * 0.3, eyeR * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
      }
    }

    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.27, size * 0.1, size * 0.065, 0, 0, Math.PI);
    ctx.lineWidth = Math.max(1, size / 18);
    ctx.strokeStyle = DARK_INK;
    ctx.stroke();
  }

  ctx.restore();
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
): void {
  const k = 0.28;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s * k, cy - s * k);
  ctx.lineTo(cx + s, cy);
  ctx.lineTo(cx + s * k, cy + s * k);
  ctx.lineTo(cx, cy + s);
  ctx.lineTo(cx - s * k, cy + s * k);
  ctx.lineTo(cx - s, cy);
  ctx.lineTo(cx - s * k, cy - s * k);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export class HeartsEffect {
  private particles: HeartParticle[] = [];

  get count(): number {
    return this.particles.length;
  }

  spawn(cx: number, cy: number, count: number, scale: number): void {
    for (let i = 0; i < count; i += 1) {
      const pair = HEART_PALETTE[Math.floor(Math.random() * HEART_PALETTE.length)]!;
      this.particles.push({
        kind: Math.random() < 0.72 ? "heart" : "spark",
        x: cx + (Math.random() * 120 - 60) * scale,
        y: cy + (Math.random() * 120 - 60) * scale,
        vx: (Math.random() * 2.4 - 1.2) * scale,
        vy: -(2 + Math.random() * 2.2) * scale,
        size: (8 + Math.random() * 12) * scale,
        life: 30 + Math.floor(Math.random() * 30),
        phase: Math.random() * Math.PI * 2,
        fill: pair[0],
        outline: pair[1],
      });
    }
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    bigPoints: readonly { x: number; y: number }[],
    scale: number,
    nowSec: number,
    dtFactor: number,
  ): void {
    const alive: HeartParticle[] = [];
    for (const p of this.particles) {
      p.x += (p.vx + Math.sin(p.phase) * 1.2 * scale) * dtFactor;
      p.y += p.vy * dtFactor;
      p.phase += 0.2 * dtFactor;
      p.life -= dtFactor;
      if (p.life > 0) {
        const s = p.size * Math.min(1, p.life / 20);
        if (p.kind === "heart") {
          drawCuteHeart(ctx, p.x, p.y, s, p.fill, p.outline);
        } else {
          const twinkle = 0.6 + 0.4 * Math.sin(p.phase * 2);
          const color = Math.floor(p.phase) % 2 === 0 ? "#FFFFFF" : "#FFF096";
          drawSparkle(ctx, p.x, p.y, s * 0.9 * twinkle, color);
        }
        alive.push(p);
      }
    }
    this.particles = alive;

    for (const pt of bigPoints) {
      const pulse = 1 + 0.12 * Math.sin(nowSec * 9);
      const size = 28 * scale * pulse;
      const cy = pt.y - 65 * scale;
      drawCuteHeart(ctx, pt.x, cy, size, "#FFB6CB", "#E6648C");
      for (let k = 0; k < 2; k += 1) {
        const a = nowSec * 3 + k * Math.PI;
        drawSparkle(
          ctx,
          pt.x + Math.cos(a) * 55 * scale,
          cy + Math.sin(a) * 45 * scale,
          7 * scale,
          "#FFFFFF",
        );
      }
    }
  }

  clear(): void {
    this.particles = [];
  }
}
