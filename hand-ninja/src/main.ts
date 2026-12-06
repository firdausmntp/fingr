import { BladeSound } from "./audio";
import { appendBladePoint, HandBladeTracker, trimBladeTrail } from "./bladeTracker";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { BEST_SCORE_STORAGE_KEY, type BladeGameMode } from "./config";
import type { LightMode } from "./lighting";
import {
  checkStartOrbSlice,
  createSlicerState,
  getStartOrbSpec,
  startSlicerRound,
  stepSlicerSim,
  type BladeSegment,
} from "./math/slicerSim";
import {
  renderSlicerScene,
  syncStageCanvas,
  type BladeCursor,
  type BladeTrailPoint,
} from "./render/slicerRenderer";
import { bindStageRecorder } from "./recorder";
import { HandVisionController } from "./vision";

const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("blade-canvas") as HTMLCanvasElement;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const bestPill = document.getElementById("best-pill") as HTMLSpanElement;
const modeSelect = document.getElementById("game-mode") as HTMLSelectElement;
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

function readSavedBest(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBest(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(score));
  } catch {
    // Ignore private mode quota errors
  }
}

const sound = new BladeSound();
const simState = createSlicerState("arcade", readSavedBest());
bestPill.textContent = `Best: ${simState.bestScore}`;

const bladeTracker = new HandBladeTracker();
const pointerTrail: BladeTrailPoint[] = [];
let pointerPos = { x: -100, y: -100, down: false, seenMs: 0 };
let lastGameOverMs = 0;

let stream: MediaStream | null = null;
let vision: HandVisionController | null = null;
let cameraActive = false;
let currentLightMode: LightMode = "auto";
let rafId: number | null = null;
let lastFrameMs = performance.now();

function setToast(title: string, detail: string, isError = false): void {
  toastEl.classList.toggle("error", isError);
  toastEl.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
}

function beginRoundWithBurst(width: number, height: number, nowMs: number): void {
  if (simState.phase === "playing") return;
  if (simState.phase === "gameover" && nowMs - lastGameOverMs < 650) return;
  sound.unlock();
  const orb = getStartOrbSpec(width, height);
  startSlicerRound(simState, modeSelect.value as BladeGameMode, { x: orb.x, y: orb.y });
  sound.playSlice(1, true);
}

canvasEl.addEventListener("pointerdown", (ev) => {
  const rect = canvasEl.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const nowMs = performance.now();
  pointerPos = { x, y, down: true, seenMs: nowMs };
  pointerTrail.length = 0;
  pointerTrail.push({ x, y, tMs: nowMs });
  sound.unlock();
  beginRoundWithBurst(Math.max(1, rect.width), Math.max(1, rect.height), nowMs);
});

canvasEl.addEventListener("pointermove", (ev) => {
  const rect = canvasEl.getBoundingClientRect();
  pointerPos.x = ev.clientX - rect.left;
  pointerPos.y = ev.clientY - rect.top;
  pointerPos.seenMs = performance.now();
});

window.addEventListener("pointerup", () => {
  pointerPos.down = false;
  pointerTrail.length = 0;
});

modeSelect.addEventListener("change", () => {
  const rect = canvasEl.getBoundingClientRect();
  const orb = getStartOrbSpec(Math.max(1, rect.width), Math.max(1, rect.height));
  startSlicerRound(simState, modeSelect.value as BladeGameMode, { x: orb.x, y: orb.y });
});

lightSelect.addEventListener("change", () => {
  currentLightMode = lightSelect.value as LightMode;
  vision?.setLightMode(currentLightMode, videoEl);
});

muteBtn.addEventListener("click", () => {
  sound.muted = !sound.muted;
  muteLabel.textContent = sound.muted ? "Suara: Bisu" : "Suara: Nyala";
  if (sound.muted) sound.setBgmPlaying(false);
  else sound.unlock();
});

async function toggleCamera(): Promise<void> {
  if (cameraActive) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraActive = false;
    videoEl.classList.remove("active");
    vision?.lightEnhancer.reset(videoEl);
    bladeTracker.reset();
    cameraBtn.classList.remove("btn-secondary");
    cameraLabel.textContent = "Mulai Kamera";
    delegatePill.className = "pill pill-muted";
    delegatePill.textContent = "Standby";
    setToast("Mode Geser Kursor Aktif", "Klik bola MULAI lalu geser cepat di layar untuk menebas target.");
    return;
  }

  cameraBtn.disabled = true;
  cameraLabel.textContent = "Memuat...";
  setToast("Menyiapkan HandLandmarker...", "Mengunduh model visi tangan dan membuka kamera.");

  try {
    if (!vision) {
      vision = await HandVisionController.create();
      vision.setLightMode(currentLightMode, videoEl);
    }
    stream = await startCamera(videoEl);
    cameraActive = true;
    videoEl.classList.add("active");
    cameraBtn.classList.add("btn-secondary");
    cameraLabel.textContent = "Matikan Kamera";
    delegatePill.className = `pill ${vision.delegate === "GPU" ? "pill-gpu" : "pill-cpu"}`;
    delegatePill.textContent = `${vision.delegate} Aktif`;
    setToast(
      "Kamera Aktif",
      "Posisikan telapak tangan agak mundur hingga garis jari menyala, lalu tebas bola MULAI.",
    );
  } catch (err) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraActive = false;
    cameraLabel.textContent = "Mulai Kamera";
    setToast("Kamera Tidak Aktif", describeCameraError(err), true);
  } finally {
    cameraBtn.disabled = false;
  }
}

const stageRecorder = bindStageRecorder({
  button: recordBtn,
  snapButton: document.getElementById("snap-btn") as HTMLButtonElement | null,
  filePrefix: "fingr-hand-blade",
  video: videoEl,
  layers: [canvasEl],
  isCameraActive: () => cameraActive,
  videoOpacity: 0.88,
  unlockAudio: () => sound.unlock(),
  getAudioStream: () => sound.getRecordStream(),
  onStatus: (msg, isErr) => setToast(isErr ? "Gagal Rekam" : "Perekaman Blade", msg, isErr),
});

cameraBtn.addEventListener("click", () => void toggleCamera());

function renderLoop(nowMs: number): void {
  const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  const { width, height, dpr } = syncStageCanvas(canvasEl);
  const maxJumpPx = Math.max(width, height) * 0.85;
  const segments: BladeSegment[] = [];
  const cursors: BladeCursor[] = [];
  let activeHandsCount = 0;

  if (cameraActive && vision) {
    const res = vision.detectFrame(videoEl);
    const boostTag = vision.lightEnhancer.getActiveBadge();
    delegatePill.textContent = `${vision.delegate} Aktif${boostTag ? ` · ${boostTag}` : ""}`;

    const tracked = bladeTracker.update(
      res,
      videoEl.videoWidth,
      videoEl.videoHeight,
      width,
      height,
      nowMs,
      segments,
      cursors,
    );
    activeHandsCount = tracked.activeHandsCount;
    if (tracked.anyFastSlash) sound.playWhoosh(nowMs);
  }

  if (pointerPos.down || (!cameraActive && nowMs - pointerPos.seenMs < 900)) {
    const fast = pointerPos.down
      ? appendBladePoint(pointerTrail, pointerPos.x, pointerPos.y, nowMs, maxJumpPx, segments)
      : (trimBladeTrail(pointerTrail, nowMs), false);
    if (fast) sound.playWhoosh(nowMs);
    cursors.push({
      id: "pointer",
      x: pointerPos.x,
      y: pointerPos.y,
      active: pointerPos.down,
      color: "#bef264",
      trail: pointerTrail,
    });
  }

  if (simState.phase !== "playing" && checkStartOrbSlice(width, height, segments)) {
    beginRoundWithBurst(width, height, nowMs);
  }

  const prevPhase = simState.phase;
  const prevBest = simState.bestScore;
  const events = stepSlicerSim(simState, dtSec, width, height, segments);
  sound.setBgmPlaying(simState.phase !== "gameover" || stageRecorder.isRecording());

  if (events.slicedCount > 0) sound.playSlice(simState.comboCount, events.prismSliced);
  if (events.bombHit) sound.playBomb();
  if (simState.bestScore > prevBest) {
    bestPill.textContent = `Best: ${simState.bestScore}`;
    saveBest(simState.bestScore);
  }
  if (prevPhase === "playing" && simState.phase === "gameover") {
    lastGameOverMs = nowMs;
  }

  toastEl.classList.toggle("hidden", simState.phase === "playing" && !toastEl.classList.contains("error"));

  canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderSlicerScene(canvasCtx, width, height, simState, cursors, cameraActive, activeHandsCount, nowMs);

  rafId = window.requestAnimationFrame(renderLoop);
}

rafId = window.requestAnimationFrame(renderLoop);

function cleanup(): void {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  stageRecorder.dispose();
  stopCamera(videoEl, stream);
  stream = null;
  vision?.close();
  vision = null;
  sound.dispose();
}

window.addEventListener("beforeunload", cleanup);
if (import.meta.hot) {
  import.meta.hot.dispose(cleanup);
}
