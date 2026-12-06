interface RainDrop {
  x: number;
  y: number;
  speed: number;
  length: number;
}

type BoltPath = [number, number][];

export class RainEffect {
  private drops: RainDrop[] = [];
  private intensity = 0;
  private nextBoltSec = 0;
  private bolt: BoltPath[] | null = null;
  private boltTimeSec = -10;
  private wasActive = false;

  private jagged(
    x: number,
    y: number,
    steps: number,
    stepH: number,
    spread: number,
    drift = 0,
  ): BoltPath {
    const pts: BoltPath = [[x, y]];
    let cx = x;
    let cy = y;
    for (let i = 0; i < steps; i += 1) {
      cx += (Math.random() * 2 - 1) * spread + drift;
      cy += stepH * (0.6 + Math.random() * 0.6);
      pts.push([cx, cy]);
    }
    return pts;
  }

  private makeBolt(w: number, h: number): BoltPath[] {
    const main = this.jagged(
      w * (0.1 + Math.random() * 0.8),
      0,
      6 + Math.floor(Math.random() * 4),
      h / 8,
      Math.max(4, w * 0.05),
    );
    const paths: BoltPath[] = [main];
    for (let b = 0; b < 2; b += 1) {
      if (main.length < 4) break;
      const idx = 2 + Math.floor(Math.random() * (main.length - 3));
      const anchor = main[idx];
      if (!anchor) continue;
      const dir = Math.random() < 0.5 ? -1 : 1;
      paths.push(
        this.jagged(
          anchor[0],
          anchor[1],
          2 + Math.floor(Math.random() * 3),
          h / 12,
          Math.max(4, w * 0.04),
          dir * w * 0.03,
        ),
      );
    }
    return paths;
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    active: boolean,
    power: number,
    nowSec: number,
    dtFactor: number,
  ): { boltTriggered: boolean } {
    const S = w / 640;
    const pwr = Math.max(1, power);
    this.intensity += ((active ? 1 : 0) - this.intensity) * Math.min(1, 0.12 * dtFactor);

    let boltTriggered = false;
    if (active) {
      if (!this.wasActive) {
        this.nextBoltSec = nowSec + 0.25 + Math.random() * 0.5;
      }
      const spawnCount = Math.round(10 * pwr * dtFactor);
      for (let i = 0; i < spawnCount; i += 1) {
        this.drops.push({
          x: Math.random() * w,
          y: -20,
          speed: (18 + Math.random() * 14) * S,
          length: (15 + Math.random() * 20) * S,
        });
      }
      if (nowSec >= this.nextBoltSec) {
        this.bolt = this.makeBolt(w, h);
        this.boltTimeSec = nowSec;
        this.nextBoltSec = nowSec + (0.7 + Math.random() * 1.3) / pwr;
        boltTriggered = true;
      }
    }
    this.wasActive = active;

    if (this.intensity > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(12, 26, 52, ${(0.48 * this.intensity).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (this.drops.length > 0) {
      ctx.save();
      ctx.strokeStyle = "rgba(170, 215, 255, 0.78)";
      ctx.lineWidth = Math.max(1.2, 2 * S);
      ctx.beginPath();
      const alive: RainDrop[] = [];
      for (const d of this.drops) {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - 3 * S, d.y + d.length);
        d.x -= 2 * S * dtFactor;
        d.y += d.speed * dtFactor;
        if (d.y < h + 40) alive.push(d);
      }
      ctx.stroke();
      ctx.restore();
      this.drops = alive;
    }

    const age = nowSec - this.boltTimeSec;
    if (this.bolt && age < 0.35) {
      if (age < 0.2 && !(age > 0.09 && age < 0.12)) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let idx = 0; idx < this.bolt.length; idx += 1) {
          const pts = this.bolt[idx];
          if (!pts || pts.length < 2) continue;
          const k = idx === 0 ? 1 : 0.6;
          ctx.beginPath();
          ctx.moveTo(pts[0]![0], pts[0]![1]);
          for (let j = 1; j < pts.length; j += 1) {
            ctx.lineTo(pts[j]![0], pts[j]![1]);
          }
          ctx.strokeStyle = "rgba(60, 140, 255, 0.45)";
          ctx.lineWidth = Math.max(2, 12 * S * k);
          ctx.stroke();

          ctx.strokeStyle = "rgba(150, 210, 255, 0.85)";
          ctx.lineWidth = Math.max(1.5, 5 * S * k);
          ctx.stroke();

          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = Math.max(1, 2 * S * k);
          ctx.stroke();
        }
        ctx.restore();
      }

      const flash =
        0.52 * Math.max(0, 1 - age / 0.35) +
        0.24 * Math.max(0, 1 - Math.abs(age - 0.13) / 0.06);
      if (flash > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(235, 245, 255, ${flash.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    return { boltTriggered };
  }

  clear(): void {
    this.drops = [];
    this.intensity = 0;
    this.bolt = null;
    this.wasActive = false;
  }
}
