import { DrumSynth } from "./audio/drumSynth";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import {
  DRUM_PADS,
  STRIKE_PHYSICS,
  type DrumPadSpec,
  type DrumVoice,
} from "./config";
import {
  computePadPixelRects,
  createStickState,
  stepStickAgainstPads,
  type PadPixelRect,
  type StickState,
} from "./math/drumTrigger";
import { Point2DFilter } from "./math/oneEuroFilter";
import { projectNormalizedPoint } from "./math/projection";
import {
  renderDrumStage,
  syncStageCanvasSize,
  type PadFlash,
  type Ripple,
  type StickVisual,
} from "./render/stageRenderer";
import { type LightMode } from "./lighting";
import { HandVisionController } from "./vision";

document.documentElement.classList.add("js");
const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("overlay") as HTMLCanvasElement;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const fpsPill = document.getElementById("fps-pill") as HTMLSpanElement;
const stickModeSelect = document.getElementById("stick-mode") as HTMLSelectElement;
const metronomeSelect = document.getElementById("metronome-bpm") as HTMLSelectElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const bannerEl = document.getElementById("banner") as HTMLDivElement;

const ctx = canvasEl.getContext("2d");
if (!ctx) {
  throw new Error("Canvas 2D context tidak tersedia di browser ini.");
}

const synth = new DrumSynth();
const padFlashes = new Map<DrumVoice, PadFlash>();
for (const pad of DRUM_PADS) {
  padFlashes.set(pad.id, { intensity: 0, lastVelocity: 0 });
}

const ripples: Ripple[] = [];
const stickFilters = new Map<string, Point2DFilter>();
const stickStates = new Map<string, StickState>();

const keyMap = new Map<string, DrumPadSpec>();
for (const pad of DRUM_PADS) {
  for (const code of pad.keys) {
    keyMap.set(code, pad);
  }
}

let stream: MediaStream | null = null;
let vision: HandVisionController | null = null;
let cameraRunning = false;
let isLoading = false;
let rafId: number | null = null;
let lastFrameTimeMs = performance.now();
let fpsAccMs = 0;
let fpsFrames = 0;
let sticksPerHand: 2 | 4 = 2;
let activeSticks: StickVisual[] = [];

function setBanner(title: string, detail: string, isError = false): void {
  bannerEl.classList.toggle("error", isError);
  bannerEl.replaceChildren();
  const strong = document.createElement("strong");
  strong.textContent = title;
  const span = document.createElement("span");
  span.textContent = detail;
  bannerEl.append(strong, span);
}

function getFilter(key: string): Point2DFilter {
  const existing = stickFilters.get(key);
  if (existing) return existing;
  const created = new Point2DFilter(
    {
      minCutoff: STRIKE_PHYSICS.oneEuroMinCutoff,
      beta: STRIKE_PHYSICS.oneEuroBeta,
      dCutoff: STRIKE_PHYSICS.oneEuroDCutoff,
    },
    STRIKE_PHYSICS.trackingLostResetMs,
  );
  stickFilters.set(key, created);
  return created;
}

function getStickState(key: string): StickState {
  const existing = stickStates.get(key);
  if (existing) return existing;
  const created = createStickState();
  stickStates.set(key, created);
  return created;
}

function triggerPad(pad: DrumPadSpec, velocity: number, x: number, y: number): void {
  synth.trigger(pad.id, velocity);
  padFlashes.set(pad.id, { intensity: 1, lastVelocity: velocity });
  ripples.push({ x, y, color: pad.color, ageSec: 0 });
}

function processHandTracking(
  viewportWidth: number,
  viewportHeight: number,
  nowMs: number,
  padRects: readonly PadPixelRect[],
): void {
  if (!cameraRunning || !vision) {
    activeSticks = [];
    return;
  }
  const result = vision.detectFrame(videoEl);
  if (!result) return;

  const seenKeys = new Set<string>();
  const visuals: StickVisual[] = [];
  const tipIndices = sticksPerHand === 4 ? [8, 12] : [8];

  for (let handIdx = 0; handIdx < result.landmarks.length; handIdx += 1) {
    const hand = result.landmarks[handIdx];
    if (!hand) continue;
    for (const tipIdx of tipIndices) {
      const lm = hand[tipIdx];
      if (!lm) continue;
      const projected = projectNormalizedPoint(lm.x, lm.y, {
        videoWidth: videoEl.videoWidth,
        videoHeight: videoEl.videoHeight,
        viewportWidth,
        viewportHeight,
        fit: "cover",
        mirrored: true,
      });
      if (!projected) continue;

      const key = `${handIdx}:${tipIdx}`;
      seenKeys.add(key);
      const smoothed = getFilter(key).filter(projected.x, projected.y, nowMs);
      const hit = stepStickAgainstPads(
        getStickState(key),
        smoothed.x,
        smoothed.y,
        nowMs,
        padRects,
        STRIKE_PHYSICS,
      );
      if (hit) {
        const padSpec = DRUM_PADS.find((p) => p.id === hit.padId);
        if (padSpec) triggerPad(padSpec, hit.velocity, hit.x, hit.y);
      }
      visuals.push({
        x: smoothed.x,
        y: smoothed.y,
        handIndex: handIdx,
        fingerLabel: tipIdx === 8 ? "IDX" : "MID",
      });
    }
  }

  for (const [key, filter] of stickFilters) {
    if (!seenKeys.has(key)) filter.reset();
  }
  activeSticks = visuals;
}

function tick(nowMs: number): void {
  const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameTimeMs) / 1000));
  lastFrameTimeMs = nowMs;

  fpsAccMs += dtSec * 1000;
  fpsFrames += 1;
  if (fpsAccMs >= 450) {
    const fps = Math.round((fpsFrames * 1000) / fpsAccMs);
    fpsPill.textContent = `${fps} FPS`;
    fpsAccMs = 0;
    fpsFrames = 0;
  }

  const { width, height, dpr } = syncStageCanvasSize(canvasEl);
  const padRects = computePadPixelRects(DRUM_PADS, width, height);

  processHandTracking(width, height, nowMs, padRects);
  renderDrumStage(
    ctx!,
    width,
    height,
    dpr,
    dtSec,
    padRects,
    padFlashes,
    ripples,
    activeSticks,
  );

  rafId = window.requestAnimationFrame(tick);
}

function setBtnLabel(btn: HTMLButtonElement, text: string): void {
  const span = btn.querySelector(".btn-label");
  if (span) span.textContent = text;
  else btn.textContent = text;
}

async function handleToggleCamera(): Promise<void> {
  if (isLoading) return;
  synth.unlock();

  if (cameraRunning) {
    stopActiveCamera();
    return;
  }

  isLoading = true;
  cameraBtn.disabled = true;
  setBtnLabel(cameraBtn, "Memuat model...");
  setBanner("Menyiapkan Kamera & Model", "Mengunduh model HandLandmarker dan menginisialisasi WASM...");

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
    cameraBtn.classList.add("btn-secondary");
    setBanner("Kamera Aktif", "Arahkan tangan di depan kamera lalu pukul ke bawah di atas pad. Ubah Cahaya ke Malam bila ruangan gelap.");
  } catch (err) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraRunning = false;
    videoEl.classList.remove("active");
    setBtnLabel(cameraBtn, "Mulai Kamera");
    cameraBtn.classList.remove("btn-secondary");
    setBanner("Tidak Dapat Memulai Kamera", describeCameraError(err), true);
  } finally {
    isLoading = false;
    cameraBtn.disabled = false;
  }
}

function stopActiveCamera(): void {
  stopCamera(videoEl, stream);
  stream = null;
  cameraRunning = false;
  activeSticks = [];
  videoEl.classList.remove("active");
  for (const filter of stickFilters.values()) filter.reset();
  stickStates.clear();

  setBtnLabel(cameraBtn, "Mulai Kamera");
  cameraBtn.classList.remove("btn-secondary");
  vision?.lightEnhancer.reset(videoEl);
  delegatePill.textContent = "Standby";
  delegatePill.className = "pill pill-muted";
  setBanner("Mode Standby, Siap Dimainkan", "Klik pad di layar atau tekan tombol D F L J Space K untuk memukul tanpa kamera.");
}

const onPointerDown = (ev: PointerEvent) => {
  synth.unlock();
  const rect = canvasEl.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const padRects = computePadPixelRects(DRUM_PADS, rect.width, rect.height);

  for (let i = 0; i < padRects.length; i += 1) {
    const r = padRects[i];
    const spec = DRUM_PADS[i];
    if (!r || !spec) continue;
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
      triggerPad(spec, 0.92, x, y);
      break;
    }
  }
};

const onKeyDown = (ev: KeyboardEvent) => {
  if (ev.repeat) return;
  const pad = keyMap.get(ev.code);
  if (!pad) return;
  if (ev.code === "Space") ev.preventDefault();

  synth.unlock();
  const rect = canvasEl.getBoundingClientRect();
  const cx = (pad.x + pad.w * 0.5) * rect.width;
  const cy = (pad.y + pad.h * 0.5) * rect.height;
  triggerPad(pad, 0.9, cx, cy);
};

cameraBtn.addEventListener("click", () => {
  void handleToggleCamera();
});

stickModeSelect.addEventListener("change", () => {
  sticksPerHand = stickModeSelect.value === "4" ? 4 : 2;
  stickFilters.clear();
  stickStates.clear();
});

metronomeSelect.addEventListener("change", () => {
  synth.setMetronomeBpm(Number(metronomeSelect.value) || 0);
});

lightSelect?.addEventListener("change", () => {
  vision?.setLightMode((lightSelect.value as LightMode) || "auto", videoEl);
});

canvasEl.addEventListener("pointerdown", onPointerDown);
window.addEventListener("keydown", onKeyDown);

rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  canvasEl.removeEventListener("pointerdown", onPointerDown);
  window.removeEventListener("keydown", onKeyDown);
  stopCamera(videoEl, stream);
  stream = null;
  vision?.close();
  vision = null;
  synth.dispose();
}

window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
