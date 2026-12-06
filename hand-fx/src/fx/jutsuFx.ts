import { projectNormalizedPoint } from "../math/projection";
import type { PersonMaskFrame } from "../vision";

export type JutsuKind = "rasengan" | "chidori" | "bunshin" | "kamehameha" | "portal";

interface SmokePuff { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; hue: number; size: number; }

export class JutsuFxEffect {
  private puffs: SmokePuff[] = [];
  private sparks: Spark[] = [];
  private personCanvas: HTMLCanvasElement | null = null;
  private personCtx: CanvasRenderingContext2D | null = null;
  private maskCanvas: HTMLCanvasElement | null = null;
  private maskCtx: CanvasRenderingContext2D | null = null;
  private maskData: ImageData | null = null;
  private lastBunshinBurstMs = -1e6;

  spawnClickBurst(kind: JutsuKind, x: number, y: number, scale: number): void {
    if (kind === "bunshin") { this.spawnSmoke(x, y, 14, scale); return; }
    const hue = kind === "portal" ? 36 : kind === "chidori" ? 205 : kind === "kamehameha" ? 215 : 196;
    for (let i = 0; i < 24; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (3 + Math.random() * 8) * scale;
      this.sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 28 + Math.random() * 18, hue, size: (2 + Math.random() * 3) * scale });
    }
    if (this.sparks.length > 220) this.sparks.splice(0, this.sparks.length - 220);
  }

  private spawnSmoke(cx: number, cy: number, count: number, S: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (1.2 + Math.random() * 3.8) * S;
      const life = 26 + Math.random() * 20;
      this.puffs.push({ x: cx + (Math.random() - 0.5) * 32 * S, y: cy + (Math.random() - 0.5) * 28 * S, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 0.6 * S, r: (14 + Math.random() * 22) * S, life, max: life });
    }
    if (this.puffs.length > 140) this.puffs.splice(0, this.puffs.length - 140);
  }

  private drawRasengan(ctx: CanvasRenderingContext2D, x: number, y: number, pwr: number, S: number, t: number): void {
    const r = (44 + Math.sin(t * 14) * 3) * S * (pwr >= 2 ? 1.55 : 1);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(x, y, 2, x, y, r * 2.2);
    glow.addColorStop(0, "rgba(240, 253, 255, 0.96)");
    glow.addColorStop(0.28, "rgba(56, 189, 248, 0.85)");
    glow.addColorStop(0.62, "rgba(14, 165, 233, 0.32)");
    glow.addColorStop(1, "rgba(14, 165, 233, 0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 12; i += 1) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (9 + (i % 3) * 4) * (i % 2 === 0 ? 1 : -1) + i * 0.52);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (0.45 + (i % 4) * 0.14), r * (0.18 + ((i + 1) % 3) * 0.11), 0, 0, Math.PI * 1.45);
      ctx.strokeStyle = i % 3 === 0 ? "rgba(255,255,255,0.92)" : "rgba(56,189,248,0.86)";
      ctx.lineWidth = Math.max(1.5, (3.2 - (i % 3) * 0.6) * S); ctx.stroke(); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.fill();
    ctx.restore();
  }

  private drawChidori(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pwr: number, S: number, t: number): void {
    const bolts = pwr >= 2 ? 16 : 10;
    const reach = (85 + Math.sin(t * 24) * 14) * S * (pwr >= 2 ? 1.45 : 1);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(x, y, 2, x, y, reach * 1.15);
    glow.addColorStop(0, "rgba(255,255,255,0.95)"); glow.addColorStop(0.35, "rgba(96,165,250,0.75)"); glow.addColorStop(1, "rgba(37,99,235,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, reach * 1.15, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < bolts; i += 1) {
      let cx = x; let cy = y;
      const baseAng = (i / bolts) * Math.PI * 2 + Math.sin(t * 17 + i) * 0.35;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      for (let seg = 1; seg <= 6; seg += 1) {
        const stepLen = (reach / 6) * (0.8 + Math.random() * 0.5);
        const jit = baseAng + (Math.random() - 0.5) * 1.25;
        cx = Math.max(0, Math.min(w, cx + Math.cos(jit) * stepLen));
        cy = Math.max(0, Math.min(h, cy + Math.sin(jit) * stepLen));
        ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = i % 2 === 0 ? "#e0f2fe" : "#38bdf8";
      ctx.lineWidth = Math.max(1.5, (i % 3 === 0 ? 3.5 : 2) * S); ctx.stroke();
    }
    ctx.restore();
  }

  private drawBunshin(
    ctx: CanvasRenderingContext2D, w: number, h: number, S: number, nowMs: number,
    video: HTMLVideoElement | null, mask: PersonMaskFrame | null, filterCss: string,
  ): void {
    if (nowMs - this.lastBunshinBurstMs > 950) {
      this.lastBunshinBurstMs = nowMs;
      for (const frac of [0.22, 0.37, 0.63, 0.78]) this.spawnSmoke(w * frac, h * 0.62, 6, S);
    }
    if (video && mask && video.videoWidth > 0 && video.videoHeight > 0) {
      if (!this.personCanvas) { this.personCanvas = document.createElement("canvas"); this.personCtx = this.personCanvas.getContext("2d"); }
      if (!this.maskCanvas) { this.maskCanvas = document.createElement("canvas"); this.maskCtx = this.maskCanvas.getContext("2d"); }
      const iw = Math.max(1, Math.round(w)); const ih = Math.max(1, Math.round(h));
      if (this.personCanvas.width !== iw || this.personCanvas.height !== ih) { this.personCanvas.width = iw; this.personCanvas.height = ih; }
      if (this.maskCanvas.width !== mask.width || this.maskCanvas.height !== mask.height) {
        this.maskCanvas.width = mask.width; this.maskCanvas.height = mask.height;
        this.maskData = this.maskCtx?.createImageData(mask.width, mask.height) ?? null;
      }
      if (this.personCtx && this.maskCtx && this.maskData) {
        const px = this.maskData.data;
        for (let i = 0; i < mask.data.length; i += 1) {
          const c = mask.data[i] ?? 0; const p = i * 4;
          px[p] = 255; px[p + 1] = 255; px[p + 2] = 255;
          px[p + 3] = c > 0.35 ? Math.min(255, Math.round(((c - 0.35) / 0.45) * 255)) : 0;
        }
        this.maskCtx.putImageData(this.maskData, 0, 0);
        const rect = { videoWidth: video.videoWidth, videoHeight: video.videoHeight, viewportWidth: w, viewportHeight: h, fit: "cover" as const, mirrored: false };
        const tl = projectNormalizedPoint(0, 0, rect); const br = projectNormalizedPoint(1, 1, rect);
        if (tl && br) {
          const pc = this.personCtx;
          pc.save(); pc.clearRect(0, 0, iw, ih);
          pc.filter = filterCss !== "none" && filterCss ? filterCss : "none";
          pc.translate(iw, 0); pc.scale(-1, 1);
          pc.drawImage(video, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
          pc.filter = "none"; pc.globalCompositeOperation = "destination-in";
          pc.drawImage(this.maskCanvas, tl.x, tl.y, br.x - tl.x, br.y - tl.y); pc.restore();
          ctx.save();
          for (const [ox, oy, a] of [[-0.27, 0.03, 0.56], [0.27, 0.03, 0.56], [-0.14, 0.015, 0.78], [0.14, 0.015, 0.78]] as const) {
            ctx.globalAlpha = a; ctx.drawImage(this.personCanvas, ox * w, oy * h, w, h);
          }
          ctx.globalAlpha = 1; ctx.drawImage(this.personCanvas, 0, 0, w, h);
          ctx.restore();
          return;
        }
      }
    }
    ctx.save();
    for (const [fx, fy, sc, al] of [[0.2, 0.62, 0.76, 0.52], [0.8, 0.62, 0.76, 0.52], [0.35, 0.58, 0.9, 0.75], [0.65, 0.58, 0.9, 0.75], [0.5, 0.55, 1.05, 0.96]] as const) {
      const cx = w * fx; const cy = h * fy; const r = 46 * S * sc;
      ctx.globalAlpha = al; ctx.fillStyle = "#1e293b"; ctx.strokeStyle = "#f97316"; ctx.lineWidth = Math.max(2, 3 * S);
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.9, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(cx - r * 0.52, cy - r * 0.45, r * 1.04, r * 1.25, 14 * S); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e2e8f0"; ctx.fillRect(cx - r * 0.36, cy - r * 1.15, r * 0.72, r * 0.16);
    }
    ctx.restore();
  }

  private drawKamehameha(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, w: number, pwr: number, S: number, t: number): void {
    const cx = (ax + bx) * 0.5; const cy = (ay + by) * 0.5;
    const r = (36 + Math.sin(t * 16) * 5) * S * (pwr >= 2 ? 1.35 : 1);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const beamH = r * 1.15;
    const grad = ctx.createLinearGradient(0, cy - beamH, 0, cy + beamH);
    grad.addColorStop(0, "rgba(56,189,248,0)"); grad.addColorStop(0.28, "rgba(56,189,248,0.68)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.96)"); grad.addColorStop(0.72, "rgba(56,189,248,0.68)"); grad.addColorStop(1, "rgba(56,189,248,0)");
    ctx.fillStyle = grad; ctx.fillRect(cx, cy - beamH, w - cx + 40, beamH * 2);
    const orb = ctx.createRadialGradient(cx, cy, 3, cx, cy, r * 2.1);
    orb.addColorStop(0, "rgba(255,255,255,0.98)"); orb.addColorStop(0.4, "rgba(56,189,248,0.85)"); orb.addColorStop(1, "rgba(14,165,233,0)");
    ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 4; k += 1) {
      const rx = cx + ((t * 480 + k * 150) % Math.max(120, w - cx));
      ctx.strokeStyle = "rgba(186,230,253,0.75)"; ctx.lineWidth = Math.max(2, 3 * S);
      ctx.beginPath(); ctx.ellipse(rx, cy, 14 * S, beamH * 0.85, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  private drawPortal(ctx: CanvasRenderingContext2D, x: number, y: number, pwr: number, S: number, t: number): void {
    const r = (74 + Math.sin(t * 7) * 4) * S * (pwr >= 2 ? 1.4 : 1);
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(x, y);
    for (const [mult, rot, col, dash] of [[1, t * 2.2, "#fb923c", [16, 8]], [0.78, -t * 3.1, "#fde047", [8, 6]], [0.56, t * 4.4, "#f97316", []]] as const) {
      ctx.save(); ctx.rotate(rot); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, 3.2 * S);
      ctx.setLineDash(dash.map((v) => v * S));
      ctx.beginPath(); ctx.arc(0, 0, r * mult, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeRect(-r * mult * 0.68, -r * mult * 0.68, r * mult * 1.36, r * mult * 1.36);
      ctx.restore();
    }
    ctx.restore();
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D, w: number, h: number, S: number, nowSec: number, dtFactor: number, nowMs: number,
    active: { rasengan: boolean; chidori: boolean; bunshin: boolean; kamehameha: boolean; portal: boolean },
    anchors: { rasengan: readonly { x: number; y: number }[]; chidori: readonly { x: number; y: number }[]; portal: readonly { x: number; y: number }[]; beam: readonly { x: number; y: number }[] },
    powers: { rasengan: number; chidori: number; bunshin: number; kamehameha: number; portal: number },
    video: HTMLVideoElement | null, mask: PersonMaskFrame | null, videoFilterCss = "none",
  ): void {
    if (active.bunshin) this.drawBunshin(ctx, w, h, S, nowMs, video, mask, videoFilterCss);
    if (active.portal) {
      const pts = anchors.portal.length > 0 ? anchors.portal : [{ x: w * 0.5, y: h * 0.5 }];
      for (const pt of pts) this.drawPortal(ctx, pt.x, pt.y, powers.portal, S, nowSec);
    }
    if (active.rasengan) {
      const pts = anchors.rasengan.length > 0 ? anchors.rasengan : [{ x: w * 0.5, y: h * 0.55 }];
      for (const pt of pts) this.drawRasengan(ctx, pt.x, pt.y, powers.rasengan, S, nowSec);
    }
    if (active.chidori) {
      const pts = anchors.chidori.length > 0 ? anchors.chidori : [{ x: w * 0.5, y: h * 0.55 }];
      for (const pt of pts) this.drawChidori(ctx, pt.x, pt.y, w, h, powers.chidori, S, nowSec);
    }
    if (active.kamehameha) {
      const a = anchors.beam[0] ?? { x: w * 0.25, y: h * 0.55 };
      const b = anchors.beam[1] ?? { x: w * 0.31, y: h * 0.55 };
      this.drawKamehameha(ctx, a.x, a.y, b.x, b.y, w, powers.kamehameha, S, nowSec);
    }
    if (this.puffs.length > 0) {
      ctx.save(); const alive: SmokePuff[] = [];
      for (const p of this.puffs) {
        p.x += p.vx * dtFactor; p.y += p.vy * dtFactor; p.life -= dtFactor;
        if (p.life <= 0) continue;
        ctx.globalAlpha = (p.life / p.max) * 0.85; ctx.fillStyle = "#f8fafc";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.2 - 0.3 * (p.life / p.max)), 0, Math.PI * 2); ctx.fill();
        alive.push(p);
      }
      this.puffs = alive; ctx.restore();
    }
    if (this.sparks.length > 0) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; const aliveS: Spark[] = [];
      for (const s of this.sparks) {
        s.x += s.vx * dtFactor; s.y += s.vy * dtFactor; s.life -= dtFactor;
        if (s.life <= 0) continue;
        ctx.fillStyle = `hsla(${s.hue}, 96%, 68%, ${(s.life / 46).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill(); aliveS.push(s);
      }
      this.sparks = aliveS; ctx.restore();
    }
  }

  clear(): void { this.puffs = []; this.sparks = []; }
}
