import { PaintSynth } from "./audio";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { BRUSH_PALETTE, BRUSH_SIZES, MAX_UNDO_STEPS, type BrushStyle } from "./config";
import { PinchHandEngine } from "./handEngine";
import { type LightMode } from "./lighting";
import type { SymmetryMode } from "./math/pinch";
import type { Point2D } from "./math/projection";
import {
  drawSymmetryStroke, exportArtworkPng, renderPinchHud, syncDualCanvases,
  type HandCursorVisual, type SparkleParticle,
} from "./render/canvasRenderer";
import { bindStageRecorder } from "./recorder";
import { HandVisionController } from "./vision";

document.documentElement.classList.add("js");
const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const paintCanvas = document.getElementById("paint-canvas") as HTMLCanvasElement;
const hudCanvas = document.getElementById("hud-canvas") as HTMLCanvasElement;
const swatchesWrap = document.getElementById("color-swatches") as HTMLDivElement;
const brushStyleSelect = document.getElementById("brush-style") as HTMLSelectElement;
const brushSizeSelect = document.getElementById("brush-size") as HTMLSelectElement;
const symmetrySelect = document.getElementById("symmetry-mode") as HTMLSelectElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const sfxBtn = document.getElementById("sfx-btn") as HTMLButtonElement;
const undoBtn = document.getElementById("undo-btn") as HTMLButtonElement;
const clearBtn = document.getElementById("clear-btn") as HTMLButtonElement;
const exportBtn = document.getElementById("export-btn") as HTMLButtonElement;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const toastEl = document.getElementById("status-toast") as HTMLDivElement;

const paintCtx = paintCanvas.getContext("2d");
const hudCtx = hudCanvas.getContext("2d");
if (!paintCtx || !hudCtx) throw new Error("Canvas 2D context tidak tersedia.");

const synth = new PaintSynth();
const handEngine = new PinchHandEngine();
let activeSwatchIdx = 0;
let activeColor: string = BRUSH_PALETTE[0].hex;
let activeSize: number = BRUSH_SIZES[1];
let brushStyle: BrushStyle = "neon";
let symmetryMode: SymmetryMode = "mandala";
let rainbowHue = 0;
let stream: MediaStream | null = null;
let vision: HandVisionController | null = null;
let cameraRunning = false;
let isLoading = false;
let rafId: number | null = null;
let lastFrameMs = performance.now();

const undoStack: ImageData[] = [];
const sparkles: SparkleParticle[] = [];
let activeCursors: HandCursorVisual[] = [];
let hoverPoint: Point2D | null = null;

let pointerDrawing = false;
let pointerLastPoint: Point2D | null = null;
const initM = syncDualCanvases(paintCanvas, paintCtx, hudCanvas);
let lastKnownDpr = initM.dpr;
let cssWidth = initM.cssWidth;
let cssHeight = initM.cssHeight;

initToolbar();

function selectSwatch(idx: number, playChime = false): void {
  const safe = ((idx % BRUSH_PALETTE.length) + BRUSH_PALETTE.length) % BRUSH_PALETTE.length;
  const chosen = BRUSH_PALETTE[safe];
  if (!chosen) return;
  activeSwatchIdx = safe;
  activeColor = chosen.hex;
  if (brushStyle === "eraser") {
    brushStyle = "neon";
    brushStyleSelect.value = "neon";
  }
  swatchesWrap.querySelectorAll(".swatch").forEach((el, i) => el.classList.toggle("active", i === safe));
  if (playChime) synth.playSwatchSwitch();
}

function initToolbar(): void {
  BRUSH_PALETTE.forEach((swatch, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `swatch${i === 0 ? " active" : ""}`;
    btn.style.backgroundColor = swatch.hex;
    btn.title = swatch.name;
    btn.setAttribute("aria-label", swatch.name);
    btn.addEventListener("click", () => selectSwatch(i, true));
    swatchesWrap.appendChild(btn);
  });

  for (const size of BRUSH_SIZES) {
    const opt = document.createElement("option");
    opt.value = String(size);
    opt.textContent = `${size} px`;
    if (size === activeSize) opt.selected = true;
    brushSizeSelect.appendChild(opt);
  }
}

function setToast(message: string, isError = false): void {
  toastEl.textContent = message;
  toastEl.classList.toggle("error", isError);
}

function pushUndoSnapshot(): void {
  if (paintCanvas.width <= 0 || paintCanvas.height <= 0) return;
  undoStack.push(paintCtx!.getImageData(0, 0, paintCanvas.width, paintCanvas.height));
  if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
  undoBtn.disabled = undoStack.length === 0;
}

function paintSegment(from: Point2D, to: Point2D, nowMs: number): void {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  rainbowHue = (rainbowHue + Math.max(1.5, dist * 0.45)) % 360;
  drawSymmetryStroke(
    paintCtx!,
    { cssWidth, cssHeight, dpr: lastKnownDpr },
    from,
    to,
    activeColor,
    activeSize,
    symmetryMode,
    brushStyle,
    rainbowHue,
    sparkles,
  );
  if (brushStyle !== "eraser") {
    synth.playBrushGrain(to.y / Math.max(1, cssHeight), nowMs);
  }
}

function tick(nowMs: number): void {
  const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  const m = syncDualCanvases(paintCanvas, paintCtx!, hudCanvas);
  cssWidth = m.cssWidth;
  cssHeight = m.cssHeight;
  lastKnownDpr = m.dpr;
  if (m.resizedPaint) {
    undoStack.length = 0;
    undoBtn.disabled = true;
  }

  if (cameraRunning && vision) {
    const next = handEngine.processFrame(vision, videoEl, cssWidth, cssHeight, nowMs, {
      onStrokeStart: pushUndoSnapshot,
      onPaintSegment: paintSegment,
      onNextColor: () => selectSwatch(activeSwatchIdx + 1, true),
    });
    if (next) activeCursors = next;
  } else {
    activeCursors = [];
  }

  renderPinchHud(
    hudCtx!,
    m,
    dtSec,
    symmetryMode,
    activeCursors,
    hoverPoint,
    activeColor,
    activeSize,
    brushStyle,
    sparkles,
  );
  rafId = window.requestAnimationFrame(tick);
}

function setBtnLabel(btn: HTMLButtonElement, text: string): void {
  const span = btn.querySelector(".btn-label");
  if (span) span.textContent = text;
  else btn.textContent = text;
}

async function handleCameraToggle(): Promise<void> {
  if (isLoading) return;
  synth.unlock();
  if (cameraRunning) {
    stopActiveCamera();
    return;
  }

  isLoading = true;
  cameraBtn.disabled = true;
  setBtnLabel(cameraBtn, "Memuat model...");
  setToast("Mengunduh HandLandmarker + WASM dan menyalakan kamera...");

  try {
    const [mediaStream, controller] = await Promise.all([
      startCamera(videoEl),
      vision ? Promise.resolve(vision) : HandVisionController.create(),
    ]);
    stream = mediaStream;
    vision = controller;
    controller.setLightMode((lightSelect?.value as LightMode) || "auto", videoEl);
    cameraRunning = true;
    videoEl.classList.add("active");

    delegatePill.textContent = `Delegate: ${controller.delegate}`;
    delegatePill.className = `pill ${controller.delegate === "GPU" ? "pill-gpu" : "pill-cpu"}`;
    setBtnLabel(cameraBtn, "Matikan Kamera");
    cameraBtn.classList.add("secondary");
    setToast("Kamera aktif: Cubit ibu jari dan telunjuk untuk melukis, tahan gestur 2 jari (Peace) untuk ganti warna.");
  } catch (err) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraRunning = false;
    videoEl.classList.remove("active");
    setBtnLabel(cameraBtn, "Mulai Kamera");
    cameraBtn.classList.remove("secondary");
    setToast(describeCameraError(err), true);
  } finally {
    isLoading = false;
    cameraBtn.disabled = false;
  }
}

function stopActiveCamera(): void {
  stopCamera(videoEl, stream);
  stream = null;
  cameraRunning = false;
  activeCursors = [];
  handEngine.clear();
  videoEl.classList.remove("active");
  vision?.lightEnhancer.reset(videoEl);
  delegatePill.textContent = "Standby";
  delegatePill.className = "pill pill-muted";
  setBtnLabel(cameraBtn, "Mulai Kamera");
  cameraBtn.classList.remove("secondary");
  setToast("Kamera mati: Klik atau seret tetikus dan layar sentuh untuk tetap melukis.");
}

function getPointerPoint(ev: PointerEvent): Point2D {
  const rect = hudCanvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

const onPointerDown = (ev: PointerEvent) => {
  if (ev.button !== 0 && ev.pointerType === "mouse") return;
  synth.unlock();
  const m = syncDualCanvases(paintCanvas, paintCtx, hudCanvas);
  cssWidth = m.cssWidth;
  cssHeight = m.cssHeight;
  lastKnownDpr = m.dpr;
  hudCanvas.setPointerCapture(ev.pointerId);
  pushUndoSnapshot();
  pointerDrawing = true;
  const pt = getPointerPoint(ev);
  hoverPoint = pt;
  pointerLastPoint = pt;
  paintSegment(pt, pt, performance.now());
};

const onPointerMove = (ev: PointerEvent) => {
  const pt = getPointerPoint(ev);
  hoverPoint = pt;
  if (!pointerDrawing || !pointerLastPoint) return;
  paintSegment(pointerLastPoint, pt, performance.now());
  pointerLastPoint = pt;
};

const onPointerUp = () => {
  pointerDrawing = false;
  pointerLastPoint = null;
};

const onPointerLeave = () => {
  if (!pointerDrawing) hoverPoint = null;
};

const onKeyDown = (ev: KeyboardEvent) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
    ev.preventDefault();
    undoBtn.click();
  }
};

brushStyleSelect.addEventListener("change", () => { brushStyle = brushStyleSelect.value as BrushStyle; });
brushSizeSelect.addEventListener("change", () => { activeSize = Number(brushSizeSelect.value) || BRUSH_SIZES[1]; });
symmetrySelect.addEventListener("change", () => { symmetryMode = symmetrySelect.value as SymmetryMode; });
lightSelect?.addEventListener("change", () => { vision?.setLightMode((lightSelect.value as LightMode) || "auto", videoEl); });
sfxBtn?.addEventListener("click", () => {
  synth.enabled = !synth.enabled;
  if (synth.enabled) synth.unlock();
  sfxBtn.classList.toggle("active", synth.enabled);
});
undoBtn.addEventListener("click", () => {
  const prev = undoStack.pop();
  if (prev) paintCtx.putImageData(prev, 0, 0);
  undoBtn.disabled = undoStack.length === 0;
});
clearBtn.addEventListener("click", () => {
  pushUndoSnapshot();
  paintCtx.save();
  paintCtx.setTransform(1, 0, 0, 1, 0, 0);
  paintCtx.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
  paintCtx.restore();
});
exportBtn.addEventListener("click", () => exportArtworkPng(paintCanvas));
const stageRecorder = bindStageRecorder({
  button: recordBtn,
  filePrefix: "fingr-pinch-canvas",
  video: videoEl,
  layers: [paintCanvas, hudCanvas],
  isCameraActive: () => cameraRunning,
  videoOpacity: 0.78,
  unlockAudio: () => synth.unlock(),
  getAudioStream: () => synth.getRecordStream(),
  onStatus: (msg, isErr) => setToast(msg, isErr),
});
cameraBtn.addEventListener("click", () => void handleCameraToggle());

const pointerEvents = [
  ["pointerdown", onPointerDown],
  ["pointermove", onPointerMove],
  ["pointerup", onPointerUp],
  ["pointercancel", onPointerUp],
  ["pointerleave", onPointerLeave],
] as const;
for (const [ev, fn] of pointerEvents) hudCanvas.addEventListener(ev, fn as EventListener);
window.addEventListener("keydown", onKeyDown);

rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  rafId = null;
  stageRecorder.dispose();
  for (const [ev, fn] of pointerEvents) hudCanvas.removeEventListener(ev, fn as EventListener);
  window.removeEventListener("keydown", onKeyDown);
  stopCamera(videoEl, stream);
  stream = null;
  vision?.close();
  vision = null;
  synth.dispose();
}

window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
