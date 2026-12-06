import type { FacePowerId } from "../config";
import type { FaceRig } from "../math/faceAnchors";
import { drawEyeLasers, drawGojoSixEyes, drawSharinganEye } from "./eyePowers";
import type { EyeEvoStage } from "../config";

interface BreathEmber { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; hue: number; }

export class AnimeFaceRenderer {
  private breathEmbers: BreathEmber[] = [];

  private drawFallbackAvatar(ctx: CanvasRenderingContext2D, w: number, h: number, rig: FaceRig): void {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#190c26"); bg.addColorStop(1, "#090410");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const cx = rig.noseTip.x; const cy = (rig.forehead.y + rig.chin.y) * 0.5;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rig.rollRad);
    ctx.fillStyle = "#271738"; ctx.strokeStyle = "#6b4f8c"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, rig.faceWidth * 0.5, rig.faceWidth * 0.62, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0f0718";
    ctx.beginPath(); ctx.ellipse(0, rig.mouth.y - cy, rig.faceWidth * 0.14, rig.jawOpen > 0.25 ? rig.faceWidth * 0.11 : 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  private drawKitsuneMask(ctx: CanvasRenderingContext2D, rig: FaceRig): void {
    const cx = rig.noseTip.x; const cy = (rig.forehead.y + rig.chin.y) * 0.5;
    const fw = rig.faceWidth; const fh = fw * 1.15;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rig.rollRad);
    ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = Math.max(2, fw * 0.025);
    ctx.beginPath();
    ctx.moveTo(-fw * 0.45, -fh * 0.42); ctx.lineTo(-fw * 0.36, -fh * 0.72); ctx.lineTo(-fw * 0.14, -fh * 0.48);
    ctx.lineTo(fw * 0.14, -fh * 0.48); ctx.lineTo(fw * 0.36, -fh * 0.72); ctx.lineTo(fw * 0.45, -fh * 0.42);
    ctx.quadraticCurveTo(fw * 0.52, 0, 0, fh * 0.56); ctx.quadraticCurveTo(-fw * 0.52, 0, -fw * 0.45, -fh * 0.42);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ef4444";
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * fw * 0.12, -fh * 0.1); ctx.lineTo(side * fw * 0.38, -fh * 0.22);
      ctx.lineTo(side * fw * 0.32, -fh * 0.02); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#09090b";
    ctx.beginPath(); ctx.ellipse(-fw * 0.22, -fh * 0.08, fw * 0.12, fw * 0.05, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(fw * 0.22, -fh * 0.08, fw * 0.12, fw * 0.05, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  private drawScouter(ctx: CanvasRenderingContext2D, rig: FaceRig, w: number, t: number): void {
    const level = Math.round(9001 + rig.jawOpen * 8500 + rig.browUp * 4200 + Math.abs(Math.sin(t * 7)) * 380);
    const e = rig.leftEye; const r = rig.eyeRadius * 2.2;
    ctx.save();
    ctx.fillStyle = "rgba(34, 197, 94, 0.28)"; ctx.strokeStyle = "#22c55e"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(e.x - r, e.y - r * 0.65, r * 2, r * 1.3, 8); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#86efac"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y, rig.eyeRadius * 0.9, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#4ade80"; ctx.font = '700 14px "Chivo", sans-serif'; ctx.textAlign = "center";
    ctx.fillText(`POWER ${level.toLocaleString("en-US")}`, Math.max(85, Math.min(w - 85, e.x)), e.y - r * 0.95);
    ctx.restore();
  }

  private drawSageNaruto(ctx: CanvasRenderingContext2D, rig: FaceRig, t: number): void {
    const fw = rig.faceWidth;
    ctx.save();
    ctx.translate(rig.forehead.x, rig.forehead.y); ctx.rotate(rig.rollRad);
    ctx.fillStyle = "#1e293b"; ctx.fillRect(-fw * 0.48, -fw * 0.1, fw * 0.96, fw * 0.2);
    ctx.fillStyle = "#cbd5e1"; ctx.fillRect(-fw * 0.22, -fw * 0.075, fw * 0.44, fw * 0.15);
    ctx.restore();

    for (const eye of [rig.leftEye, rig.rightEye]) {
      ctx.save(); ctx.translate(eye.x, eye.y);
      ctx.fillStyle = "rgba(249, 115, 22, 0.55)"; ctx.beginPath(); ctx.ellipse(0, 0, rig.eyeRadius * 1.35, rig.eyeRadius * 0.95, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.arc(0, 0, rig.eyeRadius * 0.85, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#09090b"; ctx.fillRect(-rig.eyeRadius * 0.55, -rig.eyeRadius * 0.14, rig.eyeRadius * 1.1, rig.eyeRadius * 0.28);
      ctx.restore();
    }
    ctx.save(); ctx.strokeStyle = "#0f172a"; ctx.lineWidth = Math.max(2, fw * 0.014);
    for (const [cx, dir] of [[rig.leftCheek.x + fw * 0.16, 1], [rig.rightCheek.x - fw * 0.16, -1]] as const) {
      const cy = rig.noseTip.y + fw * 0.06;
      for (let k = -1; k <= 1; k += 1) {
        ctx.beginPath(); ctx.moveTo(cx, cy + k * fw * 0.06); ctx.lineTo(cx + dir * fw * 0.16, cy + k * fw * 0.08); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(rig.noseTip.x, rig.noseTip.y, fw * 0.3, rig.noseTip.x, rig.noseTip.y, fw * (1 + Math.sin(t * 6) * 0.05));
    glow.addColorStop(0, "rgba(250,204,21,0)"); glow.addColorStop(1, "rgba(250,204,21,0.34)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(rig.noseTip.x, rig.noseTip.y, fw * 1.05, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  render(
    ctx: CanvasRenderingContext2D, w: number, h: number, rig: FaceRig,
    cameraActive: boolean, power: FacePowerId, eyeStage: EyeEvoStage, t: number, dtFactor: number,
  ): void {
    ctx.clearRect(0, 0, w, h);
    if (!cameraActive) this.drawFallbackAvatar(ctx, w, h, rig);

    if (power === "sharingan") {
      drawSharinganEye(ctx, rig.leftEye, rig.eyeRadius, eyeStage, t);
      drawSharinganEye(ctx, rig.rightEye, rig.eyeRadius, eyeStage, t);
    } else if (power === "gojo") drawGojoSixEyes(ctx, rig, t);
    else if (power === "laser") drawEyeLasers(ctx, rig, w, h, t);
    else if (power === "katon" && rig.jawOpen > 0.22) {
      const S = Math.max(0.7, rig.faceWidth / 220);
      for (let i = 0; i < 6; i += 1) {
        const a = Math.PI * 0.5 + (Math.random() - 0.5) * 0.9;
        const spd = (4 + Math.random() * 6) * S;
        const life = 24 + Math.random() * 14;
        this.breathEmbers.push({ x: rig.mouth.x, y: rig.mouth.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: (14 + Math.random() * 18) * S, life, max: life, hue: 10 + Math.random() * 34 });
      }
      if (this.breathEmbers.length > 160) this.breathEmbers.splice(0, this.breathEmbers.length - 160);
    } else if (power === "kitsune") this.drawKitsuneMask(ctx, rig);
    else if (power === "scouter") this.drawScouter(ctx, rig, w, t);
    else if (power === "sage") this.drawSageNaruto(ctx, rig, t);

    if (this.breathEmbers.length > 0) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; const alive: BreathEmber[] = [];
      for (const e of this.breathEmbers) {
        e.x += e.vx * dtFactor; e.y += e.vy * dtFactor; e.life -= dtFactor;
        if (e.life <= 0) continue;
        const k = e.life / e.max;
        ctx.fillStyle = `hsla(${Math.round(e.hue)}, 98%, 58%, ${(k * 0.85).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r * k, 0, Math.PI * 2); ctx.fill(); alive.push(e);
      }
      this.breathEmbers = alive; ctx.restore();
    }
  }

  clear(): void { this.breathEmbers = []; }
}
