import { ThereminSynthEngine, type SynthBeatMode } from "./audio/thereminSynth";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { THEREMIN_CONFIG, type ScaleMode, type SynthPreset } from "./config";
import type { LightMode } from "./lighting";
import { Point2DFilter } from "./math/oneEuroFilter";
import { projectNormalizedPoint } from "./math/projection";
import { isHandPlayingGate, mapXToPitch, mapYToFilterHz, type Landmark } from "./math/scales";
import { renderSynthStage, syncStageCanvas, type SynthCursorVisual } from "./render/synthRenderer";
import { bindStageRecorder } from "./recorder";
import { SynthVisionController } from "./vision";

const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("synth-canvas") as HTMLCanvasElement;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const notePill = document.getElementById("note-pill") as HTMLSpanElement;
const scaleSelect = document.getElementById("scale-mode") as HTMLSelectElement;
const presetSelect = document.getElementById("preset-mode") as HTMLSelectElement;
const beatSelect = document.getElementById("beat-mode") as HTMLSelectElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const muteBtn = document.getElementById("mute-btn") as HTMLButtonElement;
const muteLabel = muteBtn.querySelector(".btn-label") as HTMLSpanElement;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const cameraLabel = cameraBtn.querySelector(".btn-label") as HTMLSpanElement;
const toastEl = document.getElementById("status-toast") as HTMLDivElement;

const ctx = canvasEl.getContext("2d");
if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");
const canvasCtx: CanvasRenderingContext2D = ctx;

const synth = new ThereminSynthEngine();
const handFilter = new Point2DFilter(
  {
    minCutoff: THEREMIN_CONFIG.oneEuroMinCutoff,
    beta: THEREMIN_CONFIG.oneEuroBeta,
    dCutoff: THEREMIN_CONFIG.oneEuroDCutoff,
  },
  THEREMIN_CONFIG.trackingLostResetMs,
);

let scaleMode: ScaleMode = "pentatonic";
let stream: MediaStream | null = null;
let vision: SynthVisionController | null = null;
let cameraActive = false;
let latestHands: Landmark[][] = [];
let lastHandsMs = -Infinity;
let pointerState = { active: false, x: 0, y: 0 };
let rafId: number | null = null;

scaleSelect.addEventListener("change", () => {
  scaleMode = scaleSelect.value as ScaleMode;
});

presetSelect.addEventListener("change", () => {
  synth.setPreset(presetSelect.value as SynthPreset);
});

beatSelect?.addEventListener("change", () => {
  synth.ensureStarted();
  synth.setBeatMode((beatSelect.value as SynthBeatMode) || "synthwave");
});

muteBtn?.addEventListener("click", () => {
  const nextMuted = !synth.muted;
  if (!nextMuted) synth.ensureStarted();
  synth.setMuted(nextMuted);
  muteBtn.classList.toggle("active", !nextMuted);
  muteLabel.textContent = nextMuted ? "Suara: Bisu" : "Suara: Nyala";
});

lightSelect.addEventListener("change", () => {
  vision?.setLightMode(lightSelect.value as LightMode, videoEl);
});

canvasEl.addEventListener("pointerdown", (ev) => {
  synth.ensureStarted();
  const rect = canvasEl.getBoundingClientRect();
  pointerState = { active: true, x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  canvasEl.setPointerCapture(ev.pointerId);
});

canvasEl.addEventListener("pointermove", (ev) => {
  if (!pointerState.active) return;
  const rect = canvasEl.getBoundingClientRect();
  pointerState.x = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
  pointerState.y = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
});

const releasePointer = () => {
  pointerState.active = false;
};
window.addEventListener("pointerup", releasePointer);
window.addEventListener("pointercancel", releasePointer);

async function toggleCamera(): Promise<void> {
  synth.ensureStarted();
  if (cameraActive) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraActive = false;
    latestHands = [];
    handFilter.reset();
    synth.mute();
    videoEl.classList.remove("active");
    vision?.lightEnhancer.reset(videoEl);
    cameraBtn.classList.remove("secondary");
    cameraLabel.textContent = "Mulai Kamera";
    delegatePill.className = "pill pill-muted";
    delegatePill.textContent = "Standby";
    return;
  }

  cameraBtn.disabled = true;
  cameraLabel.textContent = "Memuat...";
  toastEl.textContent = "Mengunduh HandLandmarker dan menyalakan kamera...";

  try {
    if (!vision) {
      vision = await SynthVisionController.create();
      vision.setLightMode(lightSelect.value as LightMode, videoEl);
    }
    stream = await startCamera(videoEl);
    cameraActive = true;
    videoEl.classList.add("active");
    cameraBtn.classList.add("secondary");
    cameraLabel.textContent = "Matikan Kamera";
    delegatePill.className = `pill ${vision.delegate === "GPU" ? "pill-gpu" : "pill-cpu"}`;
    delegatePill.textContent = `${vision.delegate} Aktif`;
    toastEl.textContent = "Kamera siap! Geser tangan ke kiri-kanan untuk nada, naik-turun untuk kecerahan suara, dan kepal untuk diam.";
  } catch (err) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraActive = false;
    cameraLabel.textContent = "Mulai Kamera";
    toastEl.classList.add("error");
    toastEl.textContent = describeCameraError(err);
  } finally {
    cameraBtn.disabled = false;
  }
}

cameraBtn.addEventListener("click", () => void toggleCamera());

function tick(nowMs: number): void {
  const { width, height, dpr } = syncStageCanvas(canvasEl);
  const cursors: SynthCursorVisual[] = [];

  if (cameraActive && vision) {
    const res = vision.detectFrame(videoEl);
    const badge = vision.lightEnhancer.getActiveBadge();
    delegatePill.textContent = `${vision.delegate} Aktif${badge ? ` · ${badge}` : ""}`;
    if (res) {
      if (res.landmarks.length > 0) {
        latestHands = res.landmarks;
        lastHandsMs = nowMs;
      } else if (nowMs - lastHandsMs > THEREMIN_CONFIG.trackingLostResetMs) {
        latestHands = [];
        handFilter.reset();
      }
    }
  }

  let voiced = false;
  if (cameraActive && latestHands[0]) {
    const lm = latestHands[0];
    const palm = lm[9] ?? lm[8] ?? lm[0];
    if (palm) {
      const proj = projectNormalizedPoint(palm.x, palm.y, {
        videoWidth: videoEl.videoWidth || 1280,
        videoHeight: videoEl.videoHeight || 720,
        viewportWidth: width,
        viewportHeight: height,
        fit: "cover",
        mirrored: true,
      });
      if (proj) {
        const smooth = handFilter.filter(proj.x, proj.y, nowMs);
        const nx = Math.max(0, Math.min(1, smooth.x / width));
        const ny = Math.max(0, Math.min(1, smooth.y / height));
        const expr = isHandPlayingGate(lm, ny);
        const secondHandUp = Boolean(latestHands[1]);
        const octaveShift = secondHandUp ? 1 : 0;
        const pitch = mapXToPitch(nx, scaleMode, octaveShift);
        const skeleton = [0, 5, 6, 7, 8]
          .map((i) => lm[i])
          .filter((p): p is Landmark => Boolean(p))
          .map((p) =>
            projectNormalizedPoint(p.x, p.y, {
              videoWidth: videoEl.videoWidth || 1280,
              videoHeight: videoEl.videoHeight || 720,
              viewportWidth: width,
              viewportHeight: height,
              fit: "cover",
              mirrored: true,
            }),
          )
          .filter((p): p is { x: number; y: number } => p !== null);

        cursors.push({
          x: smooth.x,
          y: smooth.y,
          pitch,
          gain: expr.gain,
          cutoffHz: expr.cutoffHz,
          mutedByFist: expr.isFistMuted,
          harmony: expr.isPinchingChord || secondHandUp,
          skeleton,
        });

        if (!expr.isFistMuted) {
          synth.ensureStarted();
          synth.updateVoice(pitch.freqHz, expr.cutoffHz, expr.gain, expr.isPinchingChord || secondHandUp);
          notePill.textContent = `Nada: ${pitch.noteLabel}`;
          voiced = true;
        }
      }
    }
  }

  if (pointerState.active) {
    const nx = Math.max(0, Math.min(1, pointerState.x / width));
    const ny = Math.max(0, Math.min(1, pointerState.y / height));
    const pitch = mapXToPitch(nx, scaleMode);
    const cutoffHz = mapYToFilterHz(ny);
    const gain = Math.max(0.1, Math.min(0.4, (1 - ny) * 0.28 + 0.12));
    synth.updateVoice(pitch.freqHz, cutoffHz, gain, false);
    notePill.textContent = `Nada: ${pitch.noteLabel}`;
    voiced = true;
    cursors.push({
      x: pointerState.x,
      y: pointerState.y,
      pitch,
      gain,
      cutoffHz,
      mutedByFist: false,
      harmony: false,
    });
  }

  if (!voiced) {
    synth.mute();
    notePill.textContent = "Nada: -";
  }

  canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderSynthStage(canvasCtx, width, height, scaleMode, cursors, synth.sampleWaveform(), cameraActive, nowMs);

  rafId = window.requestAnimationFrame(tick);
}

const stageRecorder = bindStageRecorder({
  button: recordBtn,
  snapButton: document.getElementById("snap-btn") as HTMLButtonElement | null,
  filePrefix: "fingr-air-synth",
  video: videoEl,
  layers: [canvasEl],
  isCameraActive: () => cameraActive,
  videoOpacity: 0.84,
  unlockAudio: () => synth.unlock(),
  getAudioStream: () => synth.getRecordStream(),
  onStatus: (msg, isErr) => {
    toastEl.textContent = msg;
    toastEl.classList.toggle("error", Boolean(isErr));
  },
});

rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  rafId = null;
  stageRecorder.dispose();
  window.removeEventListener("pointerup", releasePointer);
  window.removeEventListener("pointercancel", releasePointer);
  stopCamera(videoEl, stream);
  stream = null;
  vision?.close();
  vision = null;
  synth.dispose();
}

window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
