import type { BrushStyle } from "../config";
import { buildSymmetryPoints, type SymmetryMode } from "../math/pinch";
import type { Point2D } from "../math/projection";

export interface HandCursorVisual {
  x: number;
  y: number;
  pinching: boolean;
  ratio: number;
  peaceProgress: number;
}

export interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

export interface CanvasMetrics {
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  resizedPaint: boolean;
}

export function syncDualCanvases(
  paintCanvas: HTMLCanvasElement,
  paintCtx: CanvasRenderingContext2D,
  hudCanvas: HTMLCanvasElement,
): CanvasMetrics {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = hudCanvas.getBoundingClientRect();
  const cssWidth = Math.max(1, rect.width);
  const cssHeight = Math.max(1, rect.height);
  const targetW = Math.max(1, Math.round(cssWidth * dpr));
  const targetH = Math.max(1, Math.round(cssHeight * dpr));

  if (hudCanvas.width !== targetW || hudCanvas.height !== targetH) {
    hudCanvas.width = targetW;
    hudCanvas.height = targetH;
  }

  let resizedPaint = false;
  if (paintCanvas.width !== targetW || paintCanvas.height !== targetH) {
    let tempCanvas: HTMLCanvasElement | null = null;
    if (paintCanvas.width > 0 && paintCanvas.height > 0) {
      tempCanvas = document.createElement("canvas");
      tempCanvas.width = paintCanvas.width;
      tempCanvas.height = paintCanvas.height;
      tempCanvas.getContext("2d")?.drawImage(paintCanvas, 0, 0);
    }

    paintCanvas.width = targetW;
    paintCanvas.height = targetH;
    paintCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (tempCanvas) {
      paintCtx.drawImage(tempCanvas, 0, 0, cssWidth, cssHeight);
    }
    resizedPaint = true;
  }

  return { cssWidth, cssHeight, dpr, resizedPaint };
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.35;
    const a = (i * Math.PI) / 4;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawSymmetryStroke(
  paintCtx: CanvasRenderingContext2D,
  metrics: { cssWidth: number; cssHeight: number; dpr: number },
  from: Point2D,
  to: Point2D,
  color: string,
  size: number,
  symmetryMode: SymmetryMode,
  brushStyle: BrushStyle,
  hueDeg: number,
  sparkles: SparkleParticle[],
): void {
  const center = { x: metrics.cssWidth * 0.5, y: metrics.cssHeight * 0.5 };
  const fromPts = buildSymmetryPoints(from, center, symmetryMode);
  const toPts = buildSymmetryPoints(to, center, symmetryMode);
  const isDot = Math.hypot(to.x - from.x, to.y - from.y) < 0.8;
  const strokeColor =
    brushStyle === "rainbow" ? `hsl(${Math.round(hueDeg) % 360}, 95%, 62%)` : color;

  paintCtx.save();
  paintCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
  paintCtx.lineCap = "round";
  paintCtx.lineJoin = "round";

  if (brushStyle === "eraser") {
    paintCtx.globalCompositeOperation = "destination-out";
    paintCtx.strokeStyle = "rgba(0,0,0,1)";
    paintCtx.fillStyle = "rgba(0,0,0,1)";
    paintCtx.lineWidth = size * 1.8;
    for (let i = 0; i < fromPts.length; i += 1) {
      const a = fromPts[i];
      const b = toPts[i];
      if (!a || !b) continue;
      paintCtx.beginPath();
      if (isDot) paintCtx.arc(a.x, a.y, size * 0.9, 0, Math.PI * 2);
      else {
        paintCtx.moveTo(a.x, a.y);
        paintCtx.lineTo(b.x, b.y);
      }
      if (isDot) paintCtx.fill();
      else paintCtx.stroke();
    }
    paintCtx.restore();
    return;
  }

  // Outer neon glow pass
  paintCtx.strokeStyle = strokeColor;
  paintCtx.fillStyle = strokeColor;
  paintCtx.lineWidth = size;
  paintCtx.shadowColor = strokeColor;
  paintCtx.shadowBlur = Math.min(22, size * 1.15);

  for (let i = 0; i < fromPts.length; i += 1) {
    const a = fromPts[i];
    const b = toPts[i];
    if (!a || !b) continue;
    paintCtx.beginPath();
    if (isDot) {
      paintCtx.arc(a.x, a.y, size * 0.52, 0, Math.PI * 2);
      paintCtx.fill();
    } else {
      paintCtx.moveTo(a.x, a.y);
      paintCtx.lineTo(b.x, b.y);
      paintCtx.stroke();
    }
  }

  // Inner bright core pass for crisp neon tube look
  paintCtx.shadowBlur = 0;
  paintCtx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  paintCtx.fillStyle = "rgba(255, 255, 255, 0.85)";
  paintCtx.lineWidth = Math.max(1.4, size * 0.34);

  for (let i = 0; i < fromPts.length; i += 1) {
    const a = fromPts[i];
    const b = toPts[i];
    if (!a || !b) continue;
    if (isDot) {
      paintCtx.beginPath();
      paintCtx.arc(a.x, a.y, Math.max(1.2, size * 0.22), 0, Math.PI * 2);
      paintCtx.fill();
    } else {
      paintCtx.beginPath();
      paintCtx.moveTo(a.x, a.y);
      paintCtx.lineTo(b.x, b.y);
      paintCtx.stroke();
    }

    if (brushStyle === "star" && (isDot || Math.random() < 0.28)) {
      paintCtx.fillStyle = "#ffffff";
      drawFourPointStar(paintCtx, b.x, b.y, Math.max(5, size * 0.75));
      if (sparkles.length < 96) {
        sparkles.push({
          x: b.x,
          y: b.y,
          vx: (Math.random() - 0.5) * 90,
          vy: (Math.random() - 0.5) * 90 - 20,
          life: 1,
          size: 2.5 + Math.random() * 3,
          color: strokeColor,
        });
      }
    }
  }
  paintCtx.restore();
}

export function renderPinchHud(
  hudCtx: CanvasRenderingContext2D,
  metrics: { cssWidth: number; cssHeight: number; dpr: number },
  dtSec: number,
  symmetryMode: SymmetryMode,
  cursors: readonly HandCursorVisual[],
  hoverPoint: Point2D | null,
  activeColor: string,
  activeSize: number,
  brushStyle: BrushStyle,
  sparkles: SparkleParticle[],
): void {
  hudCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
  hudCtx.clearRect(0, 0, metrics.cssWidth, metrics.cssHeight);

  const center = { x: metrics.cssWidth * 0.5, y: metrics.cssHeight * 0.5 };

  if (symmetryMode !== "off") {
    hudCtx.save();
    hudCtx.strokeStyle = "rgba(190, 242, 100, 0.14)";
    hudCtx.lineWidth = 1;
    hudCtx.setLineDash([4, 7]);
    if (symmetryMode === "mirror") {
      hudCtx.beginPath();
      hudCtx.moveTo(center.x, 0);
      hudCtx.lineTo(center.x, metrics.cssHeight);
      hudCtx.stroke();
    } else {
      const sectors = symmetryMode === "kaleidoscope" ? 12 : 6;
      const radius = Math.max(metrics.cssWidth, metrics.cssHeight);
      for (let i = 0; i < sectors; i += 1) {
        const theta = (i * Math.PI * 2) / sectors;
        hudCtx.beginPath();
        hudCtx.moveTo(center.x, center.y);
        hudCtx.lineTo(center.x + Math.cos(theta) * radius, center.y + Math.sin(theta) * radius);
        hudCtx.stroke();
      }
    }
    hudCtx.beginPath();
    hudCtx.setLineDash([]);
    hudCtx.arc(center.x, center.y, 4, 0, Math.PI * 2);
    hudCtx.fillStyle = "rgba(190, 242, 100, 0.45)";
    hudCtx.fill();
    hudCtx.restore();
  }

  // Live animated sparkles
  for (let i = sparkles.length - 1; i >= 0; i -= 1) {
    const sp = sparkles[i]!;
    sp.x += sp.vx * dtSec;
    sp.y += sp.vy * dtSec;
    sp.life -= dtSec * 1.9;
    if (sp.life <= 0) {
      sparkles.splice(i, 1);
      continue;
    }
    hudCtx.save();
    hudCtx.globalAlpha = sp.life;
    hudCtx.fillStyle = sp.color;
    hudCtx.beginPath();
    hudCtx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
    hudCtx.fill();
    hudCtx.restore();
  }

  // Ghost symmetry preview dots for pointer hover OR camera hands
  const previewAnchors: Point2D[] =
    cursors.length > 0 ? cursors.map((c) => ({ x: c.x, y: c.y })) : hoverPoint ? [hoverPoint] : [];

  for (const anchor of previewAnchors) {
    const ghosts = buildSymmetryPoints(anchor, center, symmetryMode);
    hudCtx.save();
    for (let i = 0; i < ghosts.length; i += 1) {
      const g = ghosts[i]!;
      hudCtx.beginPath();
      hudCtx.arc(g.x, g.y, Math.max(3, activeSize * 0.45), 0, Math.PI * 2);
      if (brushStyle === "eraser") {
        hudCtx.strokeStyle = "rgba(248, 250, 252, 0.7)";
        hudCtx.lineWidth = 1.5;
        hudCtx.stroke();
      } else {
        hudCtx.fillStyle = i === 0 ? activeColor : "rgba(248, 250, 252, 0.38)";
        hudCtx.fill();
      }
    }
    hudCtx.restore();
  }

  for (const cursor of cursors) {
    hudCtx.save();
    const ringRadius = cursor.pinching
      ? Math.max(10, activeSize * 0.75)
      : Math.min(34, Math.max(14, cursor.ratio * 42));

    hudCtx.beginPath();
    hudCtx.arc(cursor.x, cursor.y, ringRadius, 0, Math.PI * 2);
    hudCtx.strokeStyle = cursor.pinching ? activeColor : "rgba(248, 250, 252, 0.8)";
    hudCtx.lineWidth = cursor.pinching ? 3 : 1.75;
    hudCtx.stroke();

    if (cursor.peaceProgress > 0.04) {
      hudCtx.beginPath();
      hudCtx.arc(
        cursor.x,
        cursor.y,
        ringRadius + 6,
        -Math.PI * 0.5,
        -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, cursor.peaceProgress),
      );
      hudCtx.strokeStyle = "#bef264";
      hudCtx.lineWidth = 3;
      hudCtx.stroke();
    }

    hudCtx.beginPath();
    hudCtx.arc(cursor.x, cursor.y, 4, 0, Math.PI * 2);
    hudCtx.fillStyle = cursor.pinching ? "#ffffff" : activeColor;
    hudCtx.fill();
    hudCtx.restore();
  }
}

export function exportArtworkPng(paintCanvas: HTMLCanvasElement): void {
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = paintCanvas.width;
  exportCanvas.height = paintCanvas.height;
  const exCtx = exportCanvas.getContext("2d");
  if (!exCtx) return;

  exCtx.fillStyle = "#12091a";
  exCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  exCtx.drawImage(paintCanvas, 0, 0);

  const link = document.createElement("a");
  link.download = `fingr-pinch-${Date.now()}.png`;
  link.href = exportCanvas.toDataURL("image/png");
  link.click();
}
