import { HAND_CONNECTIONS } from "../config";
import type { GestureFrameSummary, Landmark } from "../math/gestures";
import { projectNormalizedPoint } from "../math/projection";

export function drawHandSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  video: HTMLVideoElement,
  hands: readonly Landmark[][],
  summary: GestureFrameSummary | null,
): void {
  if (video.videoWidth <= 0) return;

  const rect = {
    videoWidth: video.videoWidth,
    videoHeight: video.videoHeight,
    viewportWidth: w,
    viewportHeight: h,
    fit: "cover" as const,
    mirrored: true,
  };

  for (let hi = 0; hi < hands.length; hi += 1) {
    const lmList = hands[hi];
    if (!lmList) continue;

    ctx.save();
    ctx.strokeStyle = "rgba(248, 250, 252, 0.72)";
    ctx.lineWidth = 2;
    for (const [aIdx, bIdx] of HAND_CONNECTIONS) {
      const a = lmList[aIdx];
      const b = lmList[bIdx];
      if (!a || !b) continue;
      const pa = projectNormalizedPoint(a.x, a.y, rect);
      const pb = projectNormalizedPoint(b.x, b.y, rect);
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    for (let i = 0; i < lmList.length; i += 1) {
      const lm = lmList[i];
      if (!lm) continue;
      const p = projectNormalizedPoint(lm.x, lm.y, rect);
      if (!p) continue;
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isTip ? 5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? "#F04418" : "#38BDF8";
      ctx.fill();
    }

    const dbg = summary?.hands[hi];
    if (dbg) {
      const anchor = projectNormalizedPoint(dbg.wristNx, dbg.wristNy, rect);
      if (anchor) {
        const label = dbg.gestureLabel
          ? `${dbg.sideLabel}: ${dbg.fingerCount} jari · ${dbg.gestureLabel}`
          : `${dbg.sideLabel}: ${dbg.fingerCount} jari`;
        ctx.font = "700 13px ui-sans-serif, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#4ADE80";
        ctx.fillText(label, anchor.x, anchor.y + 34);
        if (dbg.activeFingerNames.length > 0) {
          ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif";
          ctx.fillStyle = "#FDE047";
          ctx.fillText(dbg.activeFingerNames.join(", "), anchor.x, anchor.y + 52);
        }
      }
    }
    ctx.restore();
  }
}

export function saveFxSnapshotPng(
  fxCanvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  cameraRunning: boolean,
  w: number,
  h: number,
  dpr: number,
): void {
  const out = document.createElement("canvas");
  out.width = Math.round(w * dpr);
  out.height = Math.round(h * dpr);
  const outCtx = out.getContext("2d");
  if (!outCtx) return;

  outCtx.fillStyle = "#070b14";
  outCtx.fillRect(0, 0, out.width, out.height);

  if (cameraRunning && video.videoWidth > 0) {
    const rect = {
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      viewportWidth: out.width,
      viewportHeight: out.height,
      fit: "cover" as const,
      mirrored: false,
    };
    const tl = projectNormalizedPoint(0, 0, rect);
    const br = projectNormalizedPoint(1, 1, rect);
    if (tl && br) {
      outCtx.save();
      outCtx.translate(out.width, 0);
      outCtx.scale(-1, 1);
      outCtx.drawImage(video, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      outCtx.restore();
    }
  }

  outCtx.drawImage(fxCanvas, 0, 0);
  const link = document.createElement("a");
  link.download = `fingr-hand-fx-${Date.now()}.png`;
  link.href = out.toDataURL("image/png");
  link.click();
}
