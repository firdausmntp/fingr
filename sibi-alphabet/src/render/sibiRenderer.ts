import { HAND_CONNECTIONS } from "../config";
import type { Landmark } from "../math/sibiClassifier";
import { projectNormalizedPoint } from "../math/projection";
import type { FingerDiagramState, SibiCode, SibiSignSpec } from "../math/sibiSigns";

export interface SibiHudState {
  targetSign: SibiSignSpec;
  matchScore: number;
  holdProgress: number;
  detectedCode: SibiCode | null;
  lockedFlash: number;
  quizLeftSec: number;
  mode: "learn" | "spell" | "quiz";
  word: string;
  wordIndex: number;
  score: number;
  spelledLog: string;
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

function drawFingerDiagram(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  diagram: readonly FingerDiagramState[],
): void {
  const offsetsX = [-36, -18, 0, 18, 34];
  const labels = ["J", "T", "M", "N", "K"];
  ctx.save();
  ctx.fillStyle = "#1d102a";
  ctx.strokeStyle = "#523c69";
  ctx.lineWidth = 2;
  ctx.fillRect(cx - 38, cy, 80, 32);
  ctx.strokeRect(cx - 38, cy, 80, 32);

  for (let i = 0; i < 5; i += 1) {
    const state = diagram[i]!;
    const bx = cx + offsetsX[i]!;
    const by = i === 0 ? cy + 20 : cy;
    ctx.strokeStyle = state === "folded" ? "#6d5983" : state === "touch" ? "#facc15" : "#bef264";
    ctx.lineWidth = state === "folded" ? 4 : 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(i === 0 ? cx - 24 : bx, by);

    if (state === "folded") {
      ctx.lineTo(i === 0 ? cx - 6 : bx, by + (i === 0 ? 4 : 12));
    } else if (state === "side") {
      ctx.lineTo(bx - 22, by - 16);
    } else if (state === "curved") {
      ctx.quadraticCurveTo(bx - 10, by - 26, bx + 8, by - 20);
    } else if (state === "touch") {
      ctx.quadraticCurveTo(bx - 6, by - 22, cx - 10, cy - 12);
    } else {
      ctx.lineTo(i === 0 ? cx - 34 : bx, by - (i === 0 ? 28 : 34));
    }
    ctx.stroke();

    ctx.fillStyle = state === "folded" ? "#9d8ab3" : "#faf5ff";
    ctx.font = '700 10px "Chivo", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(labels[i]!, i === 0 ? cx - 32 : bx, cy + 21);
  }
  ctx.restore();
}

export function renderSibiScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  video: HTMLVideoElement,
  cameraActive: boolean,
  landmarks: readonly Landmark[] | null,
  hud: SibiHudState,
): void {
  ctx.clearRect(0, 0, width, height);

  if (!cameraActive) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#190d26");
    bg.addColorStop(1, "#0d0614");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(190, 242, 100, 0.06)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = (width % step) * 0.5; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = (height % step) * 0.5; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  // Hand skeleton + palm lock ring
  if (cameraActive && landmarks && video.videoWidth > 0) {
    const rect = {
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      viewportWidth: width,
      viewportHeight: height,
      fit: "cover" as const,
      mirrored: true,
    };
    const isHit = hud.matchScore >= 0.76;
    ctx.save();
    ctx.strokeStyle = isHit ? "#bef264" : "#22d3ee";
    ctx.lineWidth = 3;
    for (const [aIdx, bIdx] of HAND_CONNECTIONS) {
      const a = landmarks[aIdx];
      const b = landmarks[bIdx];
      if (!a || !b) continue;
      const pa = projectNormalizedPoint(a.x, a.y, rect);
      const pb = projectNormalizedPoint(b.x, b.y, rect);
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    for (let i = 0; i < landmarks.length; i += 1) {
      const pt = landmarks[i];
      if (!pt) continue;
      const p = projectNormalizedPoint(pt.x, pt.y, rect);
      if (!p) continue;
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? "#ff5a1f" : "#faf5ff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, isTip ? 5.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const palm = landmarks[9];
    const pPalm = palm ? projectNormalizedPoint(palm.x, palm.y, rect) : null;
    if (pPalm && hud.holdProgress > 0.02) {
      ctx.strokeStyle = "#bef264";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(pPalm.x, pPalm.y, 44, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * hud.holdProgress);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Target guide card in upper-left/center stage
  const cardW = Math.min(340, width - 24);
  const cardH = 192;
  const cx = 16;
  const cy = 16;
  ctx.save();
  ctx.fillStyle = "rgba(18, 9, 28, 0.88)";
  ctx.fillRect(cx, cy, cardW, cardH);
  ctx.strokeStyle = hud.lockedFlash > 0.05 ? "#bef264" : "#ff5a1f";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(cx, cy, cardW, cardH);

  ctx.fillStyle = "#ff5a1f";
  ctx.font = '400 40px "Bungee", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(hud.targetSign.badge, cx + 18, cy + 54);

  ctx.fillStyle = "#faf5ff";
  ctx.font = '700 15px "Chivo", sans-serif';
  ctx.fillText(hud.targetSign.title, cx + 18, cy + 80);

  drawFingerDiagram(ctx, cx + cardW - 68, cy + 54, hud.targetSign.fingerDiagram);

  // Similarity meter bar
  const barX = cx + 18;
  const barY = cy + 104;
  const barW = cardW - 36;
  ctx.fillStyle = "#2b193d";
  ctx.fillRect(barX, barY, barW, 12);
  ctx.fillStyle = hud.matchScore >= 0.76 ? "#bef264" : "#22d3ee";
  ctx.fillRect(barX, barY, Math.round(barW * hud.matchScore), 12);
  ctx.fillStyle = "#faf5ff";
  ctx.fillRect(barX + Math.round(barW * 0.76), barY - 2, 2, 16);

  ctx.font = '700 11px "Chivo", sans-serif';
  ctx.fillStyle = "#c9badb";
  const words = hud.targetSign.hint.split(" ");
  let line1 = "";
  let line2 = "";
  for (const w of words) {
    if ((line1 + " " + w).trim().length <= 42) line1 = (line1 + " " + w).trim();
    else line2 = (line2 + " " + w).trim();
  }
  ctx.fillText(line1, cx + 18, cy + 140);
  if (line2) ctx.fillText(line2, cx + 18, cy + 157);

  ctx.fillStyle = "#bef264";
  ctx.font = '700 12px "Silkscreen", monospace';
  const liveLabel = hud.detectedCode ? `TERBACA: ${hud.detectedCode} (${Math.round(hud.matchScore * 100)}%)` : "KLIK KARTU ATAU TUNJUKKAN JARI";
  ctx.fillText(liveLabel, cx + 18, cy + 178);
  ctx.restore();

  // Mode header pill (Spell word or Quiz timer)
  if (hud.mode === "spell") {
    const stacked = width < 700;
    const wBoxW = stacked ? cardW : Math.min(300, width - cardW - 44);
    const wx = stacked ? cx : width - wBoxW - 16;
    const wy = stacked ? cy + cardH + 12 : 16;
    ctx.save();
    ctx.fillStyle = "rgba(18, 9, 28, 0.9)";
    ctx.fillRect(wx, wy, wBoxW, 74);
    ctx.strokeStyle = "#bef264";
    ctx.lineWidth = 2;
    ctx.strokeRect(wx, wy, wBoxW, 74);
    ctx.font = '700 12px "Chivo", sans-serif';
    ctx.fillStyle = "#c9badb";
    ctx.fillText(`EJA KATA SIBI (SKOR ${hud.score})`, wx + 14, wy + 24);
    for (let i = 0; i < hud.word.length; i += 1) {
      const ch = hud.word[i]!;
      const done = i < hud.wordIndex;
      const curr = i === hud.wordIndex;
      ctx.font = '700 24px "Silkscreen", monospace';
      ctx.fillStyle = done ? "#bef264" : curr ? "#ff5a1f" : "#6d5983";
      ctx.fillText(ch, wx + 16 + i * 32, wy + 58);
    }
    ctx.restore();
  } else if (hud.mode === "quiz") {
    ctx.save();
    ctx.textAlign = "right";
    ctx.font = '700 20px "Silkscreen", monospace';
    ctx.fillStyle = "#bef264";
    ctx.fillText(`SKOR ${hud.score} | ${Math.ceil(hud.quizLeftSec)}d`, width - 18, 42);
    ctx.restore();
  } else if (hud.spelledLog) {
    ctx.save();
    ctx.textAlign = "right";
    ctx.font = '700 18px "Silkscreen", monospace';
    ctx.fillStyle = "#22d3ee";
    ctx.fillText(`RIWAYAT: ${hud.spelledLog.slice(-10)}`, width - 18, 42);
    ctx.restore();
  }
}
