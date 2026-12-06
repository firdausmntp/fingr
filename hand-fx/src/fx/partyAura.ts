interface AuraEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hue: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  color: string;
  life: number;
}

const CONFETTI_COLORS = ["#FF5A1F", "#BEF264", "#22D3EE", "#FACC15", "#EC4899", "#F8FAFC"] as const;

export class PartyAuraEffect {
  private embers: AuraEmber[] = [];
  private confetti: ConfettiPiece[] = [];
  private auraIntensity = 0;

  spawnAuraBurst(cx: number, cy: number, count: number, scale: number): void {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.2 + Math.random() * 2.8) * scale;
      const life = 24 + Math.random() * 24;
      this.embers.push({
        x: cx + (Math.random() - 0.5) * 44 * scale,
        y: cy + (Math.random() - 0.5) * 28 * scale,
        vx: Math.cos(ang) * spd * 0.7,
        vy: -(2.4 + Math.random() * 3.6) * scale,
        size: (7 + Math.random() * 14) * scale,
        life,
        maxLife: life,
        hue: 16 + Math.random() * 34,
      });
    }
    if (this.embers.length > 140) this.embers.splice(0, this.embers.length - 140);
  }

  spawnConfettiBurst(cx: number, cy: number, count: number, scale: number): void {
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.4;
      const spd = (4 + Math.random() * 8) * scale;
      this.confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2 * scale,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.32,
        w: (7 + Math.random() * 6) * scale,
        h: (4 + Math.random() * 4) * scale,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]!,
        life: 62 + Math.random() * 35,
      });
    }
    if (this.confetti.length > 160) this.confetti.splice(0, this.confetti.length - 160);
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    auraActive: boolean,
    confettiActive: boolean,
    auraPoints: readonly { x: number; y: number }[],
    confettiPoints: readonly { x: number; y: number }[],
    power: number,
    scale: number,
    nowSec: number,
    dtFactor: number,
  ): void {
    this.auraIntensity += ((auraActive ? 1 : 0) - this.auraIntensity) * Math.min(1, 0.16 * dtFactor);

    if (auraActive) {
      const targets = auraPoints.length > 0 ? auraPoints : [{ x: w * 0.5, y: h * 0.62 }];
      for (const pt of targets) {
        this.spawnAuraBurst(pt.x, pt.y, Math.max(1, Math.round(2 * power * dtFactor)), scale);
      }
    }

    if (confettiActive && Math.random() < Math.min(0.9, 0.25 * power * dtFactor)) {
      const targets = confettiPoints.length > 0 ? confettiPoints : [{ x: w * 0.5, y: h * 0.35 }];
      for (const pt of targets) {
        this.spawnConfettiBurst(pt.x, pt.y, 4 * power, scale);
      }
    }

    if (this.auraIntensity > 0.03) {
      const targets = auraPoints.length > 0 ? auraPoints : [{ x: w * 0.5, y: h * 0.62 }];
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const pt of targets) {
        const ringR = (38 + Math.sin(nowSec * 8) * 6) * scale * power * 0.8;
        const grad = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, ringR * 1.9);
        grad.addColorStop(0, `rgba(254, 240, 138, ${(0.55 * this.auraIntensity).toFixed(2)})`);
        grad.addColorStop(0.5, `rgba(255, 90, 31, ${(0.38 * this.auraIntensity).toFixed(2)})`);
        grad.addColorStop(1, "rgba(255, 90, 31, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(34, 211, 238, ${(0.65 * this.auraIntensity).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.5, 2.5 * scale);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.embers.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const alive: AuraEmber[] = [];
      for (const e of this.embers) {
        e.x += e.vx * dtFactor;
        e.y += e.vy * dtFactor;
        e.life -= dtFactor;
        if (e.life <= 0) continue;
        const ratio = e.life / e.maxLife;
        ctx.globalAlpha = Math.max(0, ratio * 0.9);
        ctx.fillStyle = `hsl(${Math.round(e.hue)}, 98%, ${Math.round(54 + ratio * 22)}%)`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, Math.max(1.5, e.size * ratio), 0, Math.PI * 2);
        ctx.fill();
        alive.push(e);
      }
      this.embers = alive;
      ctx.restore();
    }

    if (this.confetti.length > 0) {
      ctx.save();
      const aliveC: ConfettiPiece[] = [];
      for (const c of this.confetti) {
        c.x += c.vx * dtFactor;
        c.y += c.vy * dtFactor;
        c.vy += 0.22 * scale * dtFactor;
        c.vx *= 0.985;
        c.rot += c.vrot * dtFactor;
        c.life -= dtFactor;
        if (c.life <= 0 || c.y > h + 40) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, c.life / 20);
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
        ctx.restore();
        aliveC.push(c);
      }
      this.confetti = aliveC;
      ctx.restore();
    }
  }

  clear(): void {
    this.embers = [];
    this.confetti = [];
    this.auraIntensity = 0;
  }
}
