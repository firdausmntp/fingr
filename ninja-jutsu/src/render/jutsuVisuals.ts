import { projectNormalizedPoint } from "../math/projection";
import type { PersonMaskFrame } from "../vision";

export interface Point2D { x: number; y: number; }

export class BunshinMaskCompositor {
  private personCanvas: HTMLCanvasElement | null = null;
  private personCtx: CanvasRenderingContext2D | null = null;
  private maskCanvas: HTMLCanvasElement | null = null;
  private maskCtx: CanvasRenderingContext2D | null = null;
  private maskData: ImageData | null = null;

  drawClones(
    ctx: CanvasRenderingContext2D, w: number, h: number, S: number, t: number,
    video: HTMLVideoElement | null, mask: PersonMaskFrame | null, filterCss: string,
  ): void {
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
          for (const [ox, oy, al] of [[-0.28, 0.03, 0.54], [0.28, 0.03, 0.54], [-0.14, 0.015, 0.78], [0.14, 0.015, 0.78]] as const) {
            ctx.globalAlpha = al; ctx.drawImage(this.personCanvas, ox * w, oy * h, w, h);
          }
          ctx.globalAlpha = 1; ctx.drawImage(this.personCanvas, 0, 0, w, h); ctx.restore();
          return;
        }
      }
    }
    ctx.save();
    for (const [fx, fy, sc, al] of [[0.18, 0.62, 0.74, 0.52], [0.82, 0.62, 0.74, 0.52], [0.34, 0.58, 0.88, 0.76], [0.66, 0.58, 0.88, 0.76], [0.5, 0.55, 1.05, 0.96]] as const) {
      const cx = w * fx; const cy = h * fy + Math.sin(t * 4 + fx * 10) * 6 * S; const r = 46 * S * sc;
      ctx.globalAlpha = al; ctx.fillStyle = "#1e293b"; ctx.strokeStyle = "#f97316"; ctx.lineWidth = Math.max(2, 3 * S);
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.9, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(cx - r * 0.52, cy - r * 0.45, r * 1.04, r * 1.25, 14 * S); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e2e8f0"; ctx.fillRect(cx - r * 0.35, cy - r * 1.12, r * 0.7, r * 0.14);
    }
    ctx.restore();
  }
}

export function drawRasenganSphere(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, S: number, shuriken = false): void {
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(x, y, 2, x, y, r * 2.2);
  glow.addColorStop(0, "rgba(255,255,255,0.96)"); glow.addColorStop(0.35, "rgba(56,189,248,0.85)"); glow.addColorStop(1, "rgba(14,165,233,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
  if (shuriken) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 14);
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI * 0.5);
      ctx.beginPath(); ctx.moveTo(0, -r * 0.25); ctx.quadraticCurveTo(r * 1.35, -r * 0.95, r * 2.15, 0);
      ctx.quadraticCurveTo(r * 1.15, r * 0.55, 0, r * 0.25); ctx.closePath();
      ctx.fillStyle = "rgba(186,230,253,0.72)"; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = Math.max(1.5, 2.5 * S); ctx.stroke();
    }
    ctx.restore();
  }
  for (let i = 0; i < 12; i += 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * (10 + (i % 3) * 4) * (i % 2 === 0 ? 1 : -1) + i * 0.5);
    ctx.beginPath(); ctx.ellipse(0, 0, r * (0.45 + (i % 4) * 0.14), r * (0.2 + ((i + 1) % 3) * 0.1), 0, 0, Math.PI * 1.45);
    ctx.strokeStyle = i % 3 === 0 ? "#ffffff" : "#38bdf8"; ctx.lineWidth = Math.max(1.5, 2.8 * S); ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.restore();
}

export function drawChidoriBolts(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, reach: number, t: number, S: number): void {
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(x, y, 2, x, y, reach * 1.2);
  glow.addColorStop(0, "rgba(255,255,255,0.96)"); glow.addColorStop(0.35, "rgba(96,165,250,0.75)"); glow.addColorStop(1, "rgba(37,99,235,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, reach * 1.2, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 14; i += 1) {
    let cx = x; let cy = y; const base = (i / 14) * Math.PI * 2 + Math.sin(t * 16 + i) * 0.4;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    for (let s = 1; s <= 6; s += 1) {
      const ang = base + (Math.random() - 0.5) * 1.3;
      cx = Math.max(0, Math.min(w, cx + Math.cos(ang) * (reach / 6) * 1.1));
      cy = Math.max(0, Math.min(h, cy + Math.sin(ang) * (reach / 6) * 1.1));
      ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = i % 2 === 0 ? "#f0f9ff" : "#38bdf8"; ctx.lineWidth = Math.max(1.5, 2.6 * S); ctx.stroke();
  }
  ctx.restore();
}

export function drawTsukuyomiSky(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, S: number): void {
  ctx.save();
  ctx.fillStyle = "rgba(69, 10, 18, 0.58)"; ctx.fillRect(0, 0, w, h);
  const cx = w * 0.5; const cy = h * 0.34; const r = 74 * S;
  ctx.translate(cx, cy);
  ctx.fillStyle = "#dc2626"; ctx.strokeStyle = "#111827"; ctx.lineWidth = 4 * S;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.rotate(t * 1.6);
  ctx.fillStyle = "#09090b";
  for (let i = 0; i < 3; i += 1) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(r * 0.65, -r * 0.5, r * 0.92, 0);
    ctx.quadraticCurveTo(r * 0.45, r * 0.25, 0, 0); ctx.fill();
  }
  ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawSusanooAura(ctx: CanvasRenderingContext2D, cx: number, cy: number, S: number, t: number): void {
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const r = 135 * S;
  const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.45);
  g.addColorStop(0, "rgba(168,85,247,0.14)"); g.addColorStop(0.6, "rgba(139,92,246,0.44)"); g.addColorStop(1, "rgba(109,40,217,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(216,180,254,0.85)"; ctx.lineWidth = Math.max(3, 6 * S);
  ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.9); ctx.lineTo(cx, cy + r * 0.9); ctx.stroke();
  for (let i = -2; i <= 2; i += 1) {
    const ry = cy + i * 28 * S + Math.sin(t * 5 + i) * 3 * S;
    ctx.beginPath(); ctx.ellipse(cx, ry, r * (0.95 - Math.abs(i) * 0.12), 20 * S, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

export function drawShinraPush(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, S: number): void {
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const maxR = Math.hypot(w, h) * 0.65;
  for (let k = 0; k < 4; k += 1) {
    const phase = ((t * 0.95 + k * 0.25) % 1);
    const r = 24 * S + phase * maxR;
    ctx.strokeStyle = `rgba(192, 132, 252, ${(1 - phase) * 0.78})`;
    ctx.lineWidth = Math.max(2, (12 * (1 - phase) + 2) * S);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 10; i += 1) {
    const ang = i * 0.63 + t * 0.8;
    const dist = (60 + ((t * 220 + i * 38) % (maxR * 0.6))) * S;
    const rx = x + Math.cos(ang) * dist; const ry = y + Math.sin(ang) * dist;
    ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
    ctx.fillRect(rx - 8 * S, ry - 8 * S, 16 * S, 16 * S);
  }
  ctx.restore();
}
