import type { EyeEvoStage } from "../config";
import type { FaceRig, Point2D } from "../math/faceAnchors";

export function drawSharinganEye(
  ctx: CanvasRenderingContext2D,
  c: Point2D,
  r: number,
  stage: EyeEvoStage,
  t: number,
): void {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.9);
  glow.addColorStop(0, stage === "rinnegan" ? "rgba(192,132,252,0.75)" : "rgba(239,68,68,0.85)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = stage === "rinnegan" ? "#a855f7" : "#dc2626";
  ctx.fill(); ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.strokeStyle = "#09090b"; ctx.stroke();

  if (stage === "rinnegan") {
    ctx.strokeStyle = "#18181b"; ctx.lineWidth = Math.max(1, r * 0.09);
    for (const f of [0.34, 0.56, 0.78]) { ctx.beginPath(); ctx.arc(0, 0, r * f, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = "#09090b"; ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); return;
  }

  ctx.rotate(t * (stage === "mangekyo" ? 2.4 : 1.5));
  if (stage === "tomoe") {
    ctx.strokeStyle = "rgba(9,9,11,0.65)"; ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#09090b";
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI * 2) / 3;
      ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.16, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = "#09090b";
    for (let i = 0; i < 3; i += 1) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(r * 0.6, -r * 0.45, r * 0.92, 0);
      ctx.quadraticCurveTo(r * 0.45, r * 0.25, 0, 0); ctx.fill();
    }
  }
  ctx.fillStyle = "#09090b"; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawGojoSixEyes(ctx: CanvasRenderingContext2D, rig: FaceRig, t: number): void {
  if (rig.browUp > 0.35) {
    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.42)"; ctx.fillRect(0, 0, rig.chin.x * 2 + 400, rig.chin.y * 2 + 400);
    ctx.restore();
  }
  for (const eye of [rig.leftEye, rig.rightEye]) {
    ctx.save(); ctx.translate(eye.x, eye.y);
    ctx.globalCompositeOperation = "lighter";
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, rig.eyeRadius * 2.2);
    aura.addColorStop(0, "rgba(224,242,254,0.96)"); aura.addColorStop(0.45, "rgba(56,189,248,0.85)"); aura.addColorStop(1, "rgba(14,165,233,0)");
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, rig.eyeRadius * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(0, 0, rig.eyeRadius * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(-rig.eyeRadius * 0.25, -rig.eyeRadius * 0.25, rig.eyeRadius * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = Math.max(1.5, rig.eyeRadius * 0.14);
    ctx.beginPath(); ctx.arc(0, 0, rig.eyeRadius * (1.2 + Math.sin(t * 6) * 0.08), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export function drawEyeLasers(ctx: CanvasRenderingContext2D, rig: FaceRig, w: number, h: number, t: number): void {
  const firing = rig.jawOpen > 0.24;
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (const eye of [rig.leftEye, rig.rightEye]) {
    const core = ctx.createRadialGradient(eye.x, eye.y, 1, eye.x, eye.y, rig.eyeRadius * 2.1);
    core.addColorStop(0, "#ffffff"); core.addColorStop(0.4, "#ef4444"); core.addColorStop(1, "rgba(239,68,68,0)");
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(eye.x, eye.y, rig.eyeRadius * 2.1, 0, Math.PI * 2); ctx.fill();
    if (!firing) continue;
    const tx = eye.x + (eye.x - rig.noseTip.x) * 3.5;
    const ty = h + 40;
    const beamW = Math.max(6, rig.eyeRadius * (1.1 + Math.sin(t * 28) * 0.2));
    ctx.strokeStyle = "rgba(239,68,68,0.68)"; ctx.lineWidth = beamW * 2.1;
    ctx.beginPath(); ctx.moveTo(eye.x, eye.y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = beamW * 0.72;
    ctx.beginPath(); ctx.moveTo(eye.x, eye.y); ctx.lineTo(tx, ty); ctx.stroke();
  }
  ctx.restore();
  void w;
}
