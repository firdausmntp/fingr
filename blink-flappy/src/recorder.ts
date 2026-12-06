export function computeEvenDimensions(w: number, h: number, maxDim = 1280): { width: number; height: number } {
  const safeW = Number.isFinite(w) && w > 0 ? w : 1280;
  const safeH = Number.isFinite(h) && h > 0 ? h : 720;
  const peak = Math.max(safeW, safeH);
  const scale = peak > maxDim ? maxDim / peak : 1;
  return {
    width: Math.max(2, Math.round(safeW * scale) & ~1),
    height: Math.max(2, Math.round(safeH * scale) & ~1),
  };
}

export function pickRecorderMime(
  hasAudio: boolean,
  isSupported?: (mime: string) => boolean,
): { mimeType: string; ext: "mp4" | "webm" } {
  const check =
    isSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function"
        ? MediaRecorder.isTypeSupported(mime)
        : false);

  const candidates: ReadonlyArray<{ mimeType: string; ext: "mp4" | "webm" }> = hasAudio
    ? [
        { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
        { mimeType: "video/mp4;codecs=avc1.4d002a,mp4a.40.2", ext: "mp4" },
        { mimeType: "video/mp4;codecs=h264,aac", ext: "mp4" },
        { mimeType: "video/webm;codecs=vp9,opus", ext: "webm" },
        { mimeType: "video/webm;codecs=vp8,opus", ext: "webm" },
        { mimeType: "video/webm", ext: "webm" },
        { mimeType: "video/mp4", ext: "mp4" },
      ]
    : [
        { mimeType: "video/mp4;codecs=avc1.42E01E", ext: "mp4" },
        { mimeType: "video/mp4;codecs=avc1", ext: "mp4" },
        { mimeType: "video/webm;codecs=vp9", ext: "webm" },
        { mimeType: "video/webm;codecs=vp8", ext: "webm" },
        { mimeType: "video/webm", ext: "webm" },
        { mimeType: "video/mp4", ext: "mp4" },
      ];

  for (const item of candidates) {
    if (check(item.mimeType)) return item;
  }
  return { mimeType: "", ext: "webm" };
}

export interface StageRecorderOptions {
  button: HTMLButtonElement | null;
  snapButton?: HTMLButtonElement | null;
  enableShortcutR?: boolean;
  filePrefix: string;
  video: HTMLVideoElement;
  layers: readonly HTMLCanvasElement[];
  isCameraActive: () => boolean;
  videoOpacity?: number;
  pipVideo?: () => boolean;
  unlockAudio: () => void | Promise<void>;
  getAudioStream: () => MediaStream | null;
  captureTabAudio?: () => Promise<MediaStream | null>;
  onRecordingChange?: (recording: boolean, usedTabAudio: boolean) => void;
  onStatus?: (msg: string, isError?: boolean) => void;
}

function drawCoverMirrored(
  ctx: CanvasRenderingContext2D, video: HTMLVideoElement,
  x: number, y: number, w: number, h: number, alpha: number,
): void {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0) return;
  const scale = Math.max(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + w, y);
  ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  if ("filter" in ctx) ctx.filter = video.style.filter || "none";
  ctx.drawImage(video, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
  ctx.restore();
}

function renderCompositeFrame(compCtx: CanvasRenderingContext2D, width: number, height: number, opts: StageRecorderOptions): void {
  const pipMode = opts.pipVideo?.() ?? false;
  compCtx.fillStyle = "#0d0614";
  compCtx.fillRect(0, 0, width, height);
  const camReady = opts.isCameraActive() && opts.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && opts.video.videoWidth > 0;
  if (!pipMode && camReady) drawCoverMirrored(compCtx, opts.video, 0, 0, width, height, opts.videoOpacity ?? 0.86);
  for (const layer of opts.layers) {
    if (layer.width > 0 && layer.height > 0) compCtx.drawImage(layer, 0, 0, width, height);
  }
  if (pipMode && camReady) {
    const pipW = Math.round(width * 0.25);
    const pipH = Math.round(pipW * 0.75);
    const px = width - pipW - 12;
    const py = height - pipH - 12;
    drawCoverMirrored(compCtx, opts.video, px, py, pipW, pipH, 1);
    compCtx.strokeStyle = "#bef264";
    compCtx.lineWidth = 2;
    compCtx.strokeRect(px, py, pipW, pipH);
  }
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(totalSec / 60)).padStart(2, "0")}:${String(totalSec % 60).padStart(2, "0")}`;
}

function triggerDownloadUrl(url: string, filename: string, revokeObjectUrl = false): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (revokeObjectUrl) window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function bindStageRecorder(opts: StageRecorderOptions): {
  isRecording: () => boolean;
  dispose: () => void;
} {
  let recorder: MediaRecorder | null = null;
  let compStream: MediaStream | null = null;
  let tabStream: MediaStream | null = null;
  let rafId = 0;
  let timerId = 0;
  let startedAt = 0;
  let active = false;
  let starting = false;
  let disposed = false;

  if (opts.button && !opts.button.title) {
    opts.button.title = "Mulai atau hentikan rekaman (Tombol R)";
  }

  const getHdSize = (baseLayer: HTMLCanvasElement) => {
    const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
    const cssW = baseLayer.clientWidth || baseLayer.width || 1280;
    const cssH = baseLayer.clientHeight || baseLayer.height || 720;
    return computeEvenDimensions(cssW * dpr, cssH * dpr, 1280);
  };

  const resetUi = () => {
    if (opts.button) {
      opts.button.classList.remove("recording");
      opts.button.textContent = "Rekam";
      opts.button.setAttribute("aria-pressed", "false");
    }
  };

  const cleanupStreams = () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (timerId) { window.clearInterval(timerId); timerId = 0; }
    compStream?.getTracks().forEach((t) => t.stop());
    compStream = null;
    tabStream?.getTracks().forEach((t) => t.stop());
    tabStream = null;
    opts.onRecordingChange?.(false, false);
  };

  const stop = () => {
    if (!active) return;
    active = false;
    resetUi();
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); return; } catch { /* fallback to cleanup */ }
    }
    cleanupStreams();
    recorder = null;
  };

  const saveSnapshot = () => {
    const baseLayer = opts.layers[0];
    if (!baseLayer) return;
    const { width, height } = getHdSize(baseLayer);
    const snapCanvas = document.createElement("canvas");
    snapCanvas.width = width;
    snapCanvas.height = height;
    const snapCtx = snapCanvas.getContext("2d");
    if (!snapCtx) { opts.onStatus?.("Konteks kanvas foto tidak tersedia.", true); return; }
    renderCompositeFrame(snapCtx, width, height, opts);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const filename = `${opts.filePrefix}-foto-${stamp}.png`;
    if (typeof snapCanvas.toBlob === "function") {
      snapCanvas.toBlob((blob) => {
        triggerDownloadUrl(blob ? URL.createObjectURL(blob) : snapCanvas.toDataURL("image/png"), filename, !!blob);
        opts.onStatus?.("Foto PNG tersimpan");
      }, "image/png");
    } else {
      triggerDownloadUrl(snapCanvas.toDataURL("image/png"), filename);
      opts.onStatus?.("Foto PNG tersimpan");
    }
  };

  const start = async () => {
    if (active || starting) return;
    if (typeof MediaRecorder === "undefined" || !opts.layers[0]) {
      opts.onStatus?.("Browser ini belum mendukung rekaman layar canvas.", true);
      return;
    }
    starting = true;
    try {
      await Promise.resolve(opts.unlockAudio());
      if (disposed) return;

      tabStream = opts.captureTabAudio ? await opts.captureTabAudio().catch(() => null) : null;
      if (disposed) {
        tabStream?.getTracks().forEach((t) => t.stop());
        tabStream = null;
        return;
      }

      const { width, height } = getHdSize(opts.layers[0]);
      const compCanvas = document.createElement("canvas");
      compCanvas.width = width;
      compCanvas.height = height;
      const compCtx = compCanvas.getContext("2d");
      if (!compCtx) {
        cleanupStreams();
        opts.onStatus?.("Konteks kanvas perekaman tidak tersedia.", true);
        return;
      }

      renderCompositeFrame(compCtx, width, height, opts);
      const pump = () => {
        if (!active) return;
        renderCompositeFrame(compCtx, width, height, opts);
        rafId = requestAnimationFrame(pump);
      };

      const capCanvas = compCanvas as HTMLCanvasElement & { webkitCaptureStream?: (fps?: number) => MediaStream };
      const capFn = compCanvas.captureStream ?? capCanvas.webkitCaptureStream;
      if (typeof capFn !== "function") {
        cleanupStreams();
        opts.onStatus?.("captureStream tidak didukung di browser ini.", true);
        return;
      }

      compStream = capFn.call(compCanvas, 30);
      const tabTracks = tabStream ? tabStream.getAudioTracks() : [];
      const usedTabAudio = tabTracks.length > 0;
      opts.onRecordingChange?.(true, usedTabAudio);
      const synthTracks = opts.getAudioStream()?.getAudioTracks() ?? [];
      const audioTracks = usedTabAudio ? tabTracks : synthTracks;
      const combined = new MediaStream([...compStream.getVideoTracks(), ...audioTracks]);

      let picked = pickRecorderMime(audioTracks.length > 0);
      const chunks: BlobPart[] = [];

      const createStarted = (stream: MediaStream, mediaOpts?: MediaRecorderOptions): MediaRecorder => {
        const instance = mediaOpts ? new MediaRecorder(stream, mediaOpts) : new MediaRecorder(stream);
        instance.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        instance.onstop = () => {
          active = false;
          cleanupStreams();
          resetUi();
          if (chunks.length > 0) {
            const blob = new Blob(chunks, { type: instance.mimeType || "video/webm" });
            const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
            const ext = instance.mimeType.includes("mp4") ? "mp4" : picked.ext;
            triggerDownloadUrl(URL.createObjectURL(blob), `${opts.filePrefix}-${stamp}.${ext}`, true);
            opts.onStatus?.(`Rekaman tersimpan (${ext.toUpperCase()})`);
          }
          recorder = null;
        };
        instance.start(250);
        return instance;
      };

      const optBase: MediaRecorderOptions = {
        videoBitsPerSecond: 5_000_000,
        ...(audioTracks.length > 0 ? { audioBitsPerSecond: 128_000 } : {}),
      };
      const attempts: Array<() => MediaRecorder> = [
        () => createStarted(combined, picked.mimeType ? { mimeType: picked.mimeType, ...optBase } : optBase),
        () => createStarted(combined, picked.mimeType ? { mimeType: picked.mimeType } : undefined),
        () => createStarted(combined),
        () => { picked = { mimeType: "", ext: "webm" }; return createStarted(compStream!); },
      ];
      for (const run of attempts) {
        try { recorder = run(); break; } catch { recorder = null; }
      }
      if (!recorder) {
        cleanupStreams();
        opts.onStatus?.("Gagal memulai perekaman media pada browser ini.", true);
        return;
      }

      active = true;
      startedAt = performance.now();
      if (opts.button) {
        opts.button.classList.add("recording");
        opts.button.textContent = "Stop 00:00";
        opts.button.setAttribute("aria-pressed", "true");
      }
      timerId = window.setInterval(() => {
        if (opts.button && active) opts.button.textContent = `Stop ${formatElapsed(performance.now() - startedAt)}`;
      }, 500);
      rafId = requestAnimationFrame(pump);
      opts.onStatus?.(usedTabAudio ? "Merekam video + audio tab..." : "Merekam video + audio...");
    } finally {
      starting = false;
    }
  };

  const onRecordClick = () => {
    if (active) stop();
    else void start();
  };
  const onSnapClick = () => saveSnapshot();
  const onKeyDown = (ev: KeyboardEvent) => {
    if (opts.enableShortcutR === false || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.code !== "KeyR") return;
    const t = ev.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
    onRecordClick();
  };

  opts.button?.addEventListener("click", onRecordClick);
  opts.snapButton?.addEventListener("click", onSnapClick);
  window.addEventListener("keydown", onKeyDown);

  return {
    isRecording: () => active,
    dispose: () => {
      disposed = true;
      opts.button?.removeEventListener("click", onRecordClick);
      opts.snapButton?.removeEventListener("click", onSnapClick);
      window.removeEventListener("keydown", onKeyDown);
      stop();
    },
  };
}
