import { DrumBeatLooper } from "./audio/beatLooper";
import { DrumSynth, type GrooveId } from "./audio/drumSynth";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { DRUM_PADS, type DrumPadSpec, type DrumVoice } from "./config";
import { DrumHandTracker } from "./drumHandTracker";
import { type LightMode } from "./lighting";
import { computePadPixelRects, type PadPixelRect } from "./math/drumTrigger";
import { bindStageRecorder } from "./recorder";
import {
  renderDrumStage,
  syncStageCanvasSize,
  type PadFlash,
  type Ripple,
  type StickVisual,
} from "./render/stageRenderer";
import { HandVisionController } from "./vision";

document.documentElement.classList.add("js");
const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("overlay") as HTMLCanvasElement;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const loopBtn = document.getElementById("loop-btn") as HTMLButtonElement | null;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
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
const beatLooper = new DrumBeatLooper();
const padFlashes = new Map<DrumVoice, PadFlash>();
for (const pad of DRUM_PADS) {
  padFlashes.set(pad.id, { intensity: 0, lastVelocity: 0 });
}

const ripples: Ripple[] = [];
const handTracker = new DrumHandTracker();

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

function triggerPad(pad: DrumPadSpec, velocity: number, x: number, y: number, fromLoop = false): void {
  synth.trigger(pad.id, velocity);
  if (!fromLoop) beatLooper.recordHit(pad.id, velocity, performance.now());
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
  activeSticks = handTracker.process(
    result,
    videoEl.videoWidth,
    videoEl.videoHeight,
    viewportWidth,
    viewportHeight,
    nowMs,
    sticksPerHand,
    padRects,
    triggerPad,
  );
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

  beatLooper.tick(nowMs, (voice, vel) => {
    const spec = DRUM_PADS.find((p) => p.id === voice);
    if (spec) triggerPad(spec, vel, (spec.x + spec.w * 0.5) * width, (spec.y + spec.h * 0.5) * height, true);
  });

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
  handTracker.reset();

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

const stageRecorder = bindStageRecorder({
  button: recordBtn,
  snapButton: document.getElementById("snap-btn") as HTMLButtonElement | null,
  filePrefix: "fingr-drum-pad",
  video: videoEl,
  layers: [canvasEl],
  isCameraActive: () => cameraRunning,
  videoOpacity: 0.86,
  unlockAudio: () => synth.unlock(),
  getAudioStream: () => synth.getRecordStream(),
  onStatus: (msg, isErr) => setBanner(isErr ? "Gagal Rekam" : "Perekaman Drum", msg, isErr),
});

loopBtn?.addEventListener("click", () => {
  synth.unlock();
  const state = beatLooper.toggle(performance.now());
  loopBtn.classList.toggle("recording", state === "recording");
  loopBtn.classList.toggle("active", state === "playing");
  if (state === "recording") {
    loopBtn.textContent = "Stop Loop";
    setBanner("Merekam Beat Loop", "Pukul pad drum atau tekan tombol D F L J Space K, lalu klik Stop Loop.");
  } else if (state === "playing") {
    loopBtn.textContent = "Loop Aktif";
    setBanner("Beat Loop Berjalan", "Ketuk pad tambahan untuk overdub, atau klik Loop Aktif lagi untuk menghentikan.");
  } else {
    loopBtn.textContent = "Loop Beat";
    setBanner("Beat Loop Berhenti", "Klik Loop Beat kapan saja untuk merekam ritme baru.");
  }
});

cameraBtn.addEventListener("click", () => {
  void handleToggleCamera();
});

stickModeSelect.addEventListener("change", () => {
  sticksPerHand = stickModeSelect.value === "4" ? 4 : 2;
  handTracker.reset();
});

metronomeSelect.addEventListener("change", () => {
  synth.unlock();
  synth.setGroove((metronomeSelect.value as GrooveId) || "off");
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
  stageRecorder.dispose();
  beatLooper.clear();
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
