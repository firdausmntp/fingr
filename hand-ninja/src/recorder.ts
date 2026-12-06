export function computeEvenDimensions(w: number, h: number, maxDim = 1920): { width: number; height: number } {
  const safeW = Number.isFinite(w) && w > 0 ? w : 1280;
  const safeH = Number.isFinite(h) && h > 0 ? h : 720;
  const peak = Math.max(safeW, safeH);
  const scale = peak > maxDim ? maxDim / peak : 1;
  return {
    width: Math.max(2, Math.round(safeW * scale) & ~1),
    height: Math.max(2, Math.round(safeH * scale) & ~1),
  };
}

export function computeRecordingDimensions(w: number, h: number): { width: number; height: number } {
  const safeW = Number.isFinite(w) && w > 0 ? w : 1280;
  const safeH = Number.isFinite(h) && h > 0 ? h : 720;
  return safeH > safeW ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
}

export function pickRecorderMime(
  hasAudio: boolean,
  isSupported?: (mime: string) => boolean,
): { mimeType: string; ext: "mp4" | "webm" } {
  const check = isSupported ?? ((mime: string) =>
    typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(mime));
  const specs: ReadonlyArray<[string, "mp4" | "webm"]> = hasAudio
    ? [["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"], ["video/mp4;codecs=avc1.4d002a,mp4a.40.2", "mp4"], ["video/mp4;codecs=h264,aac", "mp4"], ["video/webm;codecs=vp9,opus", "webm"], ["video/webm;codecs=vp8,opus", "webm"], ["video/webm", "webm"], ["video/mp4", "mp4"]]
    : [["video/mp4;codecs=avc1.42E01E", "mp4"], ["video/mp4;codecs=avc1", "mp4"], ["video/webm;codecs=vp9", "webm"], ["video/webm;codecs=vp8", "webm"], ["video/webm", "webm"], ["video/mp4", "mp4"]];
  for (const [mimeType, ext] of specs) { if (check(mimeType)) return { mimeType, ext }; }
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
  stageFit?: "cover" | "contain";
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
  const vw = video.videoWidth; const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0) return;
  const scale = Math.max(w / vw, h / vh);
  const dw = vw * scale; const dh = vh * scale;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x + w, y); ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  if ("filter" in ctx) ctx.filter = video.style.filter || "none";
  ctx.drawImage(video, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
  ctx.restore();
}

function drawArcadeGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save(); ctx.strokeStyle = "rgba(190, 242, 100, 0.08)"; ctx.lineWidth = 1;
  for (let x = (w % 64) * 0.5; x < w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = (h % 64) * 0.5; y < h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.restore();
}

function renderCompositeFrame(compCtx: CanvasRenderingContext2D, width: number, height: number, opts: StageRecorderOptions): void {
  const pipMode = opts.pipVideo?.() ?? false;
  const fit = opts.stageFit ?? "cover";
  const base = opts.layers[0];
  const stageW = base?.clientWidth || base?.width || width;
  const stageH = base?.clientHeight || base?.height || height;
  compCtx.fillStyle = "#0d0614";
  compCtx.fillRect(0, 0, width, height);
  const camReady = opts.isCameraActive() && opts.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && opts.video.videoWidth > 0;
  const sc = fit === "contain" ? Math.min(width / stageW, height / stageH) : Math.max(width / stageW, height / stageH);
  const dw = stageW * sc; const dh = stageH * sc;
  const dx = (width - dw) * 0.5; const dy = (height - dh) * 0.5;
  if (fit === "contain") {
    if (camReady) {
      drawCoverMirrored(compCtx, opts.video, 0, 0, width, height, pipMode ? 0.28 : (opts.videoOpacity ?? 0.86));
      if (pipMode) { compCtx.fillStyle = "rgba(13, 6, 20, 0.38)"; compCtx.fillRect(0, 0, width, height); }
    } else drawArcadeGrid(compCtx, width, height);
  } else if (!pipMode && camReady) {
    drawCoverMirrored(compCtx, opts.video, dx, dy, dw, dh, opts.videoOpacity ?? 0.86);
  }
  for (const layer of opts.layers) { if (layer.width > 0 && layer.height > 0) compCtx.drawImage(layer, dx, dy, dw, dh); }
  if (pipMode && camReady) {
    const pipW = Math.round(width * 0.24); const pipH = Math.round(pipW * 0.75);
    const px = width - pipW - 20; const py = height - pipH - 20;
    drawCoverMirrored(compCtx, opts.video, px, py, pipW, pipH, 1);
    compCtx.strokeStyle = "#bef264"; compCtx.lineWidth = 3; compCtx.strokeRect(px, py, pipW, pipH);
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

  const getHdSize = (b: HTMLCanvasElement) => computeRecordingDimensions(b.clientWidth || b.width || 1280, b.clientHeight || b.height || 720);
  const resetUi = () => {
    if (!opts.button) return;
    opts.button.classList.remove("recording"); opts.button.textContent = "Rekam"; opts.button.setAttribute("aria-pressed", "false");
  };
  const cleanupStreams = () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (timerId) { window.clearInterval(timerId); timerId = 0; }
    compStream?.getTracks().forEach((t) => t.stop()); compStream = null;
    tabStream?.getTracks().forEach((t) => t.stop()); tabStream = null;
    opts.onRecordingChange?.(false, false);
  };
  const stop = () => {
    if (!active) return;
    active = false; resetUi();
    if (recorder && recorder.state !== "inactive") { try { recorder.stop(); return; } catch { /* fallback */ } }
    cleanupStreams(); recorder = null;
  };
  const saveSnapshot = () => {
    const baseLayer = opts.layers[0];
    if (!baseLayer) return;
    const { width, height } = getHdSize(baseLayer);
    const c = document.createElement("canvas"); c.width = width; c.height = height;
    const g = c.getContext("2d");
    if (!g) { opts.onStatus?.("Konteks kanvas foto tidak tersedia.", true); return; }
    renderCompositeFrame(g, width, height, opts);
    const fn = `${opts.filePrefix}-foto-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.png`;
    if (typeof c.toBlob === "function") {
      c.toBlob((b) => { triggerDownloadUrl(b ? URL.createObjectURL(b) : c.toDataURL("image/png"), fn, !!b); opts.onStatus?.("Foto PNG tersimpan"); }, "image/png");
    } else { triggerDownloadUrl(c.toDataURL("image/png"), fn); opts.onStatus?.("Foto PNG tersimpan"); }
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
      const compCanvas = document.createElement("canvas"); compCanvas.width = width; compCanvas.height = height;
      const compCtx = compCanvas.getContext("2d");
      if (!compCtx) { cleanupStreams(); opts.onStatus?.("Konteks kanvas perekaman tidak tersedia.", true); return; }
      renderCompositeFrame(compCtx, width, height, opts);
      const pump = () => { if (!active) return; renderCompositeFrame(compCtx, width, height, opts); rafId = requestAnimationFrame(pump); };
      const capCanvas = compCanvas as HTMLCanvasElement & { webkitCaptureStream?: (fps?: number) => MediaStream };
      const capFn = compCanvas.captureStream ?? capCanvas.webkitCaptureStream;
      if (typeof capFn !== "function") { cleanupStreams(); opts.onStatus?.("captureStream tidak didukung di browser ini.", true); return; }

      compStream = capFn.call(compCanvas, 30);
      const tabTracks = tabStream ? tabStream.getAudioTracks() : [];
      const usedTabAudio = tabTracks.length > 0;
      opts.onRecordingChange?.(true, usedTabAudio);
      const audioTracks = usedTabAudio ? tabTracks : (opts.getAudioStream()?.getAudioTracks() ?? []);
      const combined = new MediaStream([...compStream.getVideoTracks(), ...audioTracks]);
      let picked = pickRecorderMime(audioTracks.length > 0);
      const chunks: BlobPart[] = [];
      const createStarted = (stream: MediaStream, mediaOpts?: MediaRecorderOptions): MediaRecorder => {
        const inst = mediaOpts ? new MediaRecorder(stream, mediaOpts) : new MediaRecorder(stream);
        inst.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        inst.onstop = () => {
          active = false; cleanupStreams(); resetUi();
          if (chunks.length > 0) {
            const blob = new Blob(chunks, { type: inst.mimeType || "video/webm" });
            const ext = inst.mimeType.includes("mp4") ? "mp4" : picked.ext;
            triggerDownloadUrl(URL.createObjectURL(blob), `${opts.filePrefix}-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.${ext}`, true);
            opts.onStatus?.(`Rekaman tersimpan (${ext.toUpperCase()})`);
          }
          recorder = null;
        };
        inst.start(250); return inst;
      };
      const optBase: MediaRecorderOptions = { videoBitsPerSecond: 8_000_000, ...(audioTracks.length > 0 ? { audioBitsPerSecond: 128_000 } : {}) };
      const attempts: Array<() => MediaRecorder> = [
        () => createStarted(combined, picked.mimeType ? { mimeType: picked.mimeType, ...optBase } : optBase),
        () => createStarted(combined, picked.mimeType ? { mimeType: picked.mimeType } : undefined),
        () => createStarted(combined),
        () => { picked = { mimeType: "", ext: "webm" }; return createStarted(compStream!); },
      ];
      for (const run of attempts) { try { recorder = run(); break; } catch { recorder = null; } }
      if (!recorder) { cleanupStreams(); opts.onStatus?.("Gagal memulai perekaman media pada browser ini.", true); return; }
      active = true; startedAt = performance.now();
      if (opts.button) { opts.button.classList.add("recording"); opts.button.textContent = "Stop 00:00"; opts.button.setAttribute("aria-pressed", "true"); }
      timerId = window.setInterval(() => { if (opts.button && active) opts.button.textContent = `Stop ${formatElapsed(performance.now() - startedAt)}`; }, 500);
      rafId = requestAnimationFrame(pump);
      opts.onStatus?.(usedTabAudio ? "Merekam 1080p + audio tab..." : "Merekam 1080p + audio...");
    } finally { starting = false; }
  };

  const onRecordClick = () => { if (active) stop(); else void start(); };
  const onSnapClick = () => saveSnapshot();

  if (typeof document !== "undefined" && !document.getElementById("fingr-fs-style")) {
    const st = document.createElement("style");
    st.id = "fingr-fs-style";
    st.textContent = ":fullscreen .topbar{padding:var(--space-2xs) var(--space-sm);}";
    document.head?.appendChild(st);
  }
  let createdFsBtn = false;
  let fsBtn: HTMLButtonElement | null = opts.button?.parentElement?.querySelector<HTMLButtonElement>("[data-fs-btn]") ?? null;
  if (!fsBtn && opts.button?.parentElement && typeof document !== "undefined") {
    fsBtn = document.createElement("button");
    fsBtn.type = "button";
    fsBtn.className = "btn-ghost";
    fsBtn.dataset.fsBtn = "1";
    fsBtn.title = "Layar penuh (Tombol F)";
    fsBtn.textContent = "Penuh";
    opts.button.parentElement.insertBefore(fsBtn, opts.button);
    createdFsBtn = true;
  }
  const syncFsUi = () => {
    const full = Boolean(typeof document !== "undefined" && document.fullscreenElement);
    if (fsBtn) { fsBtn.textContent = full ? "Keluar" : "Penuh"; fsBtn.classList.toggle("active", full); fsBtn.setAttribute("aria-pressed", String(full)); }
  };
  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) { void document.exitFullscreen?.().catch(() => undefined); return; }
    void document.documentElement?.requestFullscreen?.().catch(() => { opts.onStatus?.("Layar penuh diblokir oleh peramban.", true); });
  };
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const t = ev.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
    if (ev.code === "KeyR" && opts.enableShortcutR !== false) onRecordClick();
    else if (ev.code === "KeyF") toggleFullscreen();
  };

  opts.button?.addEventListener("click", onRecordClick);
  opts.snapButton?.addEventListener("click", onSnapClick);
  fsBtn?.addEventListener("click", toggleFullscreen);
  if (typeof document !== "undefined") document.addEventListener("fullscreenchange", syncFsUi);
  window.addEventListener("keydown", onKeyDown);
  syncFsUi();

  return {
    isRecording: () => active,
    dispose: () => {
      disposed = true;
      opts.button?.removeEventListener("click", onRecordClick);
      opts.snapButton?.removeEventListener("click", onSnapClick);
      fsBtn?.removeEventListener("click", toggleFullscreen);
      if (createdFsBtn) fsBtn?.remove();
      if (typeof document !== "undefined") document.removeEventListener("fullscreenchange", syncFsUi);
      window.removeEventListener("keydown", onKeyDown);
      stop();
    },
  };
}
