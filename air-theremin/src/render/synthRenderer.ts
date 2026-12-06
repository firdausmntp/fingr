import type { ScaleMode } from "../config";
import { getScaleNoteLabels, type PitchMapping } from "../math/scales";

export interface SynthCursorVisual {
  x: number;
  y: number;
  pitch: PitchMapping;
  gain: number;
  cutoffHz: number;
  mutedByFist: boolean;
  harmony: boolean;
  skeleton?: readonly { x: number; y: number }[];
}

export function syncStageCanvas(canvas: HTMLCanvasElement): { width: number; height: number; dpr: number } {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const tw = Math.round(width * dpr);
  const th = Math.round(height * dpr);
  if (canvas.width !== tw || canvas.height !== th) {
    canvas.width = tw;
    canvas.height = th;
  }
  return { width, height, dpr };
}

export function renderSynthStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scaleMode: ScaleMode,
  cursors: readonly SynthCursorVisual[],
  waveform: Uint8Array | null,
  cameraActive: boolean,
  nowMs: number,
): void {
  ctx.clearRect(0, 0, width, height);

  if (!cameraActive) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#190d26");
    bg.addColorStop(1, "#0d0614");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }

  const labels = getScaleNoteLabels(scaleMode);
  const laneCount = labels.length;
  const laneW = width / laneCount;
  const activeLaneSet = new Set(cursors.filter((c) => !c.mutedByFist).map((c) => c.pitch.laneIndex));

  for (let i = 0; i < laneCount; i += 1) {
    const x = i * laneW;
    const active = activeLaneSet.has(i);
    if (active) {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, "rgba(190, 242, 100, 0.22)");
      grad.addColorStop(1, "rgba(255, 90, 31, 0.14)");
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, laneW, height);
    }

    ctx.strokeStyle = active ? "rgba(190, 242, 100, 0.45)" : "rgba(190, 242, 100, 0.12)";
    ctx.lineWidth = active ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();

    ctx.font = '700 13px "Silkscreen", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = active ? "#bef264" : "rgba(229, 217, 242, 0.45)";
    ctx.fillText(labels[i]!, x + laneW * 0.5, 34);
  }

  // Oscilloscope ribbon
  ctx.save();
  ctx.beginPath();
  const midY = height * 0.54;
  const samples = waveform ? waveform.length : 64;
  for (let i = 0; i < samples; i += 1) {
    const px = (i / Math.max(1, samples - 1)) * width;
    let amp = 0;
    if (waveform && cursors.some((c) => !c.mutedByFist && c.gain > 0)) {
      amp = (((waveform[i] ?? 128) - 128) / 128) * height * 0.24;
    } else {
      amp = Math.sin(nowMs * 0.003 + i * 0.16) * 4;
    }
    if (i === 0) ctx.moveTo(px, midY + amp);
    else ctx.lineTo(px, midY + amp);
  }
  ctx.strokeStyle = cursors.some((c) => c.harmony) ? "#facc15" : "#22d3ee";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Active hands or pointer cursors
  for (const c of cursors) {
    if (c.skeleton && c.skeleton.length >= 2) {
      ctx.save();
      ctx.strokeStyle = c.mutedByFist ? "#ef4444" : "#bef264";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < c.skeleton.length; i += 1) {
        const pt = c.skeleton[i]!;
        if (i === 0) {
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    const r = c.mutedByFist ? 14 : 26 + c.gain * 55;
    ctx.strokeStyle = c.mutedByFist ? "#ef4444" : c.harmony ? "#facc15" : "#ff5a1f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = c.mutedByFist ? "#ef4444" : "#bef264";
    ctx.beginPath();
    ctx.arc(c.x, c.y, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '700 13px "Silkscreen", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#faf5ff";
    const txt = c.mutedByFist ? "DIAM (KEPAL)" : `${c.pitch.noteLabel} · ${Math.round(c.cutoffHz)}Hz`;
    ctx.fillText(txt, c.x, c.y - r - 10);
    ctx.restore();
  }
}
