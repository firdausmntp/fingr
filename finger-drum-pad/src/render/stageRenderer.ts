import { DRUM_PADS, type DrumVoice } from "../config";
import type { PadPixelRect } from "../math/drumTrigger";

export interface PadFlash {
  intensity: number;
  lastVelocity: number;
}

export interface Ripple {
  x: number;
  y: number;
  color: string;
  ageSec: number;
}

export interface StickVisual {
  x: number;
  y: number;
  handIndex: number;
  fingerLabel: string;
}

export function syncStageCanvasSize(
  canvas: HTMLCanvasElement,
): { width: number; height: number; dpr: number } {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(1, rect.width);
  const cssH = Math.max(1, rect.height);
  const targetW = Math.max(1, Math.round(cssW * dpr));
  const targetH = Math.max(1, Math.round(cssH * dpr));

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return { width: cssW, height: cssH, dpr };
}

export function renderDrumStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  dtSec: number,
  padRects: readonly PadPixelRect[],
  padFlashes: Map<DrumVoice, PadFlash>,
  ripples: Ripple[],
  activeSticks: readonly StickVisual[],
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  for (let i = 0; i < DRUM_PADS.length; i += 1) {
    const spec = DRUM_PADS[i];
    const rect = padRects[i];
    if (!spec || !rect) continue;

    const flash = padFlashes.get(spec.id);
    if (flash && flash.intensity > 0) {
      flash.intensity = Math.max(0, flash.intensity - dtSec * 4.5);
    }
    const glow = flash?.intensity ?? 0;

    const padW = rect.right - rect.left;
    const padH = rect.bottom - rect.top;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.left, rect.top, padW, padH, 16);
    ctx.fillStyle = glow > 0.02
      ? `${spec.color}${Math.round((0.16 + glow * 0.34) * 255)
          .toString(16)
          .padStart(2, "0")}`
      : "rgba(15, 23, 42, 0.72)";
    ctx.fill();

    ctx.lineWidth = 2 + glow * 3;
    ctx.strokeStyle = glow > 0.05 ? spec.color : "rgba(148, 163, 184, 0.35)";
    ctx.stroke();

    ctx.fillStyle = spec.color;
    ctx.fillRect(rect.left + 16, rect.top + 10, Math.min(48, padW - 32), 4);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 18px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(spec.label, rect.left + padW * 0.5, rect.top + padH * 0.46);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(
      `[${spec.keyHint}]`,
      rect.left + padW * 0.5,
      rect.top + padH * 0.68,
    );
    ctx.restore();
  }

  for (let i = ripples.length - 1; i >= 0; i -= 1) {
    const r = ripples[i];
    if (!r) continue;
    r.ageSec += dtSec;
    if (r.ageSec >= 0.38) {
      ripples.splice(i, 1);
      continue;
    }
    const p = r.ageSec / 0.38;
    ctx.save();
    ctx.beginPath();
    ctx.arc(r.x, r.y, 18 + p * 68, 0, Math.PI * 2);
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = 1 - p;
    ctx.lineWidth = 3 * (1 - p);
    ctx.stroke();
    ctx.restore();
  }

  for (const stick of activeSticks) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(stick.x, stick.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = stick.handIndex === 0 ? "#F04418" : "#38BDF8";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 10px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText(stick.fingerLabel, stick.x, stick.y - 19);
    ctx.restore();
  }
}
