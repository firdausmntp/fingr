import { HAND_CONNECTIONS, type JutsuId } from "../config";
import type { JutsuRecipe, Landmark, SealId } from "../math/jutsuSeals";
import { SEAL_LABELS } from "../math/jutsuSeals";
import { projectNormalizedPoint } from "../math/projection";
import type { PersonMaskFrame } from "../vision";
import {
  BunshinMaskCompositor,
  drawChidoriBolts,
  drawRasenganSphere,
  drawShinraPush,
  drawSusanooAura,
  drawTsukuyomiSky,
  type Point2D,
} from "./jutsuVisuals";

export interface FireEmber { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; hue: number; }

export class JutsuStageRenderer {
  private readonly bunshin = new BunshinMaskCompositor();
  private embers: FireEmber[] = [];

  spawnFireStream(cx: number, cy: number, S: number, count = 8): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.random() - 0.5) * 0.85;
      const spd = (5 + Math.random() * 8) * S;
      const life = 24 + Math.random() * 18;
      this.embers.push({ x: cx, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 1.2 * S, r: (12 + Math.random() * 20) * S, life, max: life, hue: 12 + Math.random() * 34 });
    }
    if (this.embers.length > 180) this.embers.splice(0, this.embers.length - 180);
  }

  render(
    ctx: CanvasRenderingContext2D, w: number, h: number, video: HTMLVideoElement, cameraActive: boolean,
    jutsu: Exclude<JutsuId, "auto">, anchor: Point2D, hands: readonly Landmark[][], mask: PersonMaskFrame | null,
    filterCss: string, nowSec: number, dtFactor: number,
    challenge: { active: boolean; recipe: JutsuRecipe; progress: number; detectedSeal: SealId | null; chakra: number },
  ): void {
    ctx.clearRect(0, 0, w, h);
    if (!cameraActive) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#170b24"); bg.addColorStop(1, "#09040f");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    const S = w / 640;
    if (jutsu === "bunshin") this.bunshin.drawClones(ctx, w, h, S, nowSec, cameraActive ? video : null, mask, filterCss);
    else if (jutsu === "rasengan") drawRasenganSphere(ctx, anchor.x, anchor.y, 46 * S, nowSec, S, false);
    else if (jutsu === "rasenshuriken") drawRasenganSphere(ctx, anchor.x, anchor.y, 42 * S, nowSec, S, true);
    else if (jutsu === "chidori") drawChidoriBolts(ctx, anchor.x, anchor.y, w, h, 96 * S, nowSec, S);
    else if (jutsu === "katon") {
      this.spawnFireStream(anchor.x, anchor.y, S, 4);
      const orb = ctx.createRadialGradient(anchor.x, anchor.y, 4, anchor.x, anchor.y, 68 * S);
      orb.addColorStop(0, "rgba(255,250,210,0.96)"); orb.addColorStop(0.5, "rgba(249,115,22,0.8)"); orb.addColorStop(1, "rgba(220,38,38,0)");
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(anchor.x, anchor.y, 68 * S, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (jutsu === "tsukuyomi") drawTsukuyomiSky(ctx, w, h, nowSec, S);
    else if (jutsu === "susanoo") drawSusanooAura(ctx, w * 0.5, h * 0.56, S, nowSec);
    else if (jutsu === "shinra") drawShinraPush(ctx, anchor.x, anchor.y, w, h, nowSec, S);

    if (this.embers.length > 0) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; const alive: FireEmber[] = [];
      for (const e of this.embers) {
        e.x += e.vx * dtFactor; e.y += e.vy * dtFactor; e.life -= dtFactor;
        if (e.life <= 0) continue;
        const rRatio = e.life / e.max;
        ctx.fillStyle = `hsla(${Math.round(e.hue)}, 98%, 58%, ${(rRatio * 0.85).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r * rRatio, 0, Math.PI * 2); ctx.fill();
        alive.push(e);
      }
      this.embers = alive; ctx.restore();
    }

    if (cameraActive && hands.length > 0 && video.videoWidth > 0) {
      const rect = { videoWidth: video.videoWidth, videoHeight: video.videoHeight, viewportWidth: w, viewportHeight: h, fit: "cover" as const, mirrored: true };
      ctx.save(); ctx.strokeStyle = "rgba(190,242,100,0.75)"; ctx.lineWidth = 2;
      for (const lmList of hands) {
        for (const [a, b] of HAND_CONNECTIONS) {
          const p1 = lmList[a] ? projectNormalizedPoint(lmList[a]!.x, lmList[a]!.y, rect) : null;
          const p2 = lmList[b] ? projectNormalizedPoint(lmList[b]!.x, lmList[b]!.y, rect) : null;
          if (p1 && p2) { ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke(); }
        }
      }
      ctx.restore();
    }

    if (challenge.active) {
      ctx.save();
      const boxW = Math.min(440, w - 32); const bx = (w - boxW) * 0.5; const by = 18;
      ctx.fillStyle = "rgba(18, 9, 28, 0.86)"; ctx.strokeStyle = "#bef264"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(bx, by, boxW, 64, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#faf5ff"; ctx.font = '700 13px "Chivo", sans-serif'; ctx.textAlign = "center";
      const seqText = challenge.recipe.seals.map((s, idx) => `${idx < challenge.progress ? "[OK] " : ""}${SEAL_LABELS[s]}`).join(" -> ");
      ctx.fillText(`Target ${challenge.recipe.label}: ${seqText}`, w * 0.5, by + 26);
      ctx.fillStyle = "#bef264"; ctx.font = '700 12px "Chivo", sans-serif';
      ctx.fillText(`Segel terdeteksi: ${challenge.detectedSeal ? SEAL_LABELS[challenge.detectedSeal] : "Menunggu tangan"} · Chakra: ${challenge.chakra}`, w * 0.5, by + 48);
      ctx.restore();
    }
  }

  clear(): void { this.embers = []; }
}
