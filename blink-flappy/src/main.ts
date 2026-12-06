import { RetroSound } from "./audio";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import {
  BEST_SCORE_STORAGE_KEY,
  EXPRESSION_CONFIG,
  type ExpressionMode,
} from "./config";
import {
  createInitialGameState,
  flapBird,
  stepGame,
  type FlappyState,
} from "./math/flappySim";
import { extractExpressionScore, HysteresisGate } from "./math/triggerGate";
import { renderGameFrame, syncGameCanvas } from "./render/gameRenderer";
import { type LightMode } from "./lighting";
import { bindStageRecorder } from "./recorder";
import { FaceVisionController } from "./vision";

const canvasEl = document.getElementById("game-canvas") as HTMLCanvasElement;
const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const pipWrap = document.getElementById("pip-wrap") as HTMLDivElement;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const muteBtn = document.getElementById("mute-btn") as HTMLButtonElement;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const bestPill = document.getElementById("best-pill") as HTMLSpanElement;
const exprModeSelect = document.getElementById("expr-mode") as HTMLSelectElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const threshSlider = document.getElementById("thresh-slider") as HTMLInputElement;
const threshValEl = document.getElementById("thresh-val") as HTMLElement;
const scoreValEl = document.getElementById("score-val") as HTMLSpanElement;
const meterFillEl = document.getElementById("meter-fill") as HTMLDivElement;
const meterMarkerEl = document.getElementById("meter-marker") as HTMLDivElement;
const togglePipEl = document.getElementById("toggle-pip") as HTMLInputElement;
const statusMsgEl = document.getElementById("status-msg") as HTMLParagraphElement;

const ctx = canvasEl.getContext("2d");
if (!ctx) {
  throw new Error("Canvas 2D context tidak tersedia.");
}

const sound = new RetroSound();
const gate = new HysteresisGate();

let gameState: FlappyState = createInitialGameState();
let bestScore = readBestScore();
let exprMode: ExpressionMode = "mouth_brow";
let enterThreshold: number = EXPRESSION_CONFIG.defaultEnterThreshold;
let stream: MediaStream | null = null;
let vision: FaceVisionController | null = null;
let cameraRunning = false;
let isLoading = false;
let rafId: number | null = null;
let lastTimeMs = performance.now();
let lastCrashMs = -Infinity;

bestPill.textContent = `Best: ${bestScore}`;
updateThresholdUI();

function readBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(score));
  } catch {
    // Ignore storage restriction
  }
}

function setStatus(text: string, isError = false): void {
  statusMsgEl.textContent = text;
  statusMsgEl.classList.toggle("error", isError);
}

function updateThresholdUI(): void {
  threshValEl.textContent = enterThreshold.toFixed(2);
  meterMarkerEl.style.left = `${Math.round(enterThreshold * 100)}%`;
}

function triggerFlapAction(nowMs: number): void {
  sound.unlock();
  if (gameState.phase === "gameover") {
    if (nowMs - lastCrashMs < 520) return;
    gameState = flapBird(createInitialGameState());
    sound.playFlap();
    return;
  }
  gameState = flapBird(gameState);
  sound.playFlap();
}

function tick(nowMs: number): void {
  const dtSec = (nowMs - lastTimeMs) / 1000;
  lastTimeMs = nowMs;

  if (cameraRunning && vision) {
    const result = vision.detectFrame(videoEl);
    if (result) {
      const cats = result.faceBlendshapes[0]?.categories;
      const score = extractExpressionScore(cats, exprMode);
      scoreValEl.textContent = score.toFixed(2);
      meterFillEl.style.width = `${Math.min(100, Math.round(score * 100))}%`;

      const triggered = gate.evaluate(score, nowMs, {
        enterThreshold,
        exitThreshold: enterThreshold * EXPRESSION_CONFIG.exitRatio,
        cooldownMs: EXPRESSION_CONFIG.cooldownMs,
      });

      if (triggered) {
        triggerFlapAction(nowMs);
      }
    }
  }

  const stepped = stepGame(gameState, dtSec);
  gameState = stepped.state;
  sound.setBgmPlaying(gameState.phase !== "gameover" || stageRecorder.isRecording());

  if (stepped.scored) {
    sound.playScore();
    if (gameState.score > bestScore) {
      bestScore = gameState.score;
      bestPill.textContent = `Best: ${bestScore}`;
      saveBestScore(bestScore);
    }
  }

  if (stepped.crashed) {
    lastCrashMs = nowMs;
    sound.playCrash();
  }

  const dpr = syncGameCanvas(canvasEl);
  renderGameFrame(ctx!, dpr, gameState, bestScore);

  rafId = window.requestAnimationFrame(tick);
}

function setBtnLabel(btn: HTMLButtonElement, text: string): void {
  const span = btn.querySelector(".btn-label");
  if (span) span.textContent = text;
  else btn.textContent = text;
}

async function handleCameraToggle(): Promise<void> {
  if (isLoading) return;
  sound.unlock();

  if (cameraRunning) {
    stopActiveCamera();
    return;
  }

  isLoading = true;
  cameraBtn.disabled = true;
  setBtnLabel(cameraBtn, "Memuat model...");
  setStatus("Mengunduh FaceLandmarker + WASM dan menyalakan kamera...");

  try {
    const [mediaStream, controller] = await Promise.all([
      startCamera(videoEl),
      vision ? Promise.resolve(vision) : FaceVisionController.create(),
    ]);

    stream = mediaStream;
    vision = controller;
    controller.setLightMode((lightSelect?.value as LightMode) || "auto", videoEl);
    cameraRunning = true;
    gate.reset();

    pipWrap.classList.toggle("hidden", !togglePipEl.checked);
    delegatePill.textContent = `Delegate: ${controller.delegate}`;
    delegatePill.className = `pill ${controller.delegate === "GPU" ? "pill-gpu" : "pill-cpu"}`;

    setBtnLabel(cameraBtn, "Matikan Kamera");
    cameraBtn.classList.add("secondary");
    setStatus("Kamera aktif. Arahkan wajah ke kamera dan pantau bar sinyal di atas.");
  } catch (err) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraRunning = false;
    pipWrap.classList.add("hidden");
    setBtnLabel(cameraBtn, "Aktifkan Kamera");
    cameraBtn.classList.remove("secondary");
    setStatus(describeCameraError(err), true);
  } finally {
    isLoading = false;
    cameraBtn.disabled = false;
  }
}

function stopActiveCamera(): void {
  stopCamera(videoEl, stream);
  stream = null;
  cameraRunning = false;
  gate.reset();
  pipWrap.classList.add("hidden");
  vision?.lightEnhancer.reset(videoEl);
  scoreValEl.textContent = "0.00";
  meterFillEl.style.width = "0%";
  delegatePill.textContent = "Standby";
  delegatePill.className = "pill pill-muted";
  setBtnLabel(cameraBtn, "Aktifkan Kamera");
  cameraBtn.classList.remove("secondary");
  setStatus("Kamera dimatikan. Mode Space/Klik tetap bisa dimainkan.");
}

const onCanvasPointerDown = () => triggerFlapAction(performance.now());
const onKeyDown = (ev: KeyboardEvent) => {
  if (ev.repeat) return;
  if (ev.code === "Space" || ev.code === "ArrowUp") {
    ev.preventDefault();
    triggerFlapAction(performance.now());
  }
};

const stageRecorder = bindStageRecorder({
  button: recordBtn,
  snapButton: document.getElementById("snap-btn") as HTMLButtonElement | null,
  filePrefix: "fingr-blink-flappy",
  video: videoEl,
  layers: [canvasEl],
  isCameraActive: () => cameraRunning,
  pipVideo: () => cameraRunning && togglePipEl.checked,
  videoOpacity: undefined,
  stageFit: "contain",
  unlockAudio: () => sound.unlock(),
  getAudioStream: () => sound.getRecordStream(),
  onStatus: (msg, isErr) => {
    statusMsgEl.textContent = msg;
    statusMsgEl.classList.toggle("error", Boolean(isErr));
  },
});

cameraBtn.addEventListener("click", () => {
  void handleCameraToggle();
});

muteBtn.addEventListener("click", () => {
  sound.muted = !sound.muted;
  setBtnLabel(muteBtn, sound.muted ? "Suara: Mati" : "Suara: Nyala");
  sound.setBgmPlaying(gameState.phase !== "gameover" || stageRecorder.isRecording());
});

exprModeSelect.addEventListener("change", () => {
  exprMode = exprModeSelect.value as ExpressionMode;
  gate.reset();
});

lightSelect?.addEventListener("change", () => {
  vision?.setLightMode((lightSelect.value as LightMode) || "auto", videoEl);
});

threshSlider.addEventListener("input", () => {
  enterThreshold = Number(threshSlider.value);
  updateThresholdUI();
  gate.reset();
});

togglePipEl.addEventListener("change", () => {
  pipWrap.classList.toggle("hidden", !cameraRunning || !togglePipEl.checked);
});

canvasEl.addEventListener("pointerdown", onCanvasPointerDown);
window.addEventListener("keydown", onKeyDown);

rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  stageRecorder.dispose();
  canvasEl.removeEventListener("pointerdown", onCanvasPointerDown);
  window.removeEventListener("keydown", onKeyDown);
  stopCamera(videoEl, stream);
  stream = null;
  vision?.close();
  vision = null;
  sound.dispose();
}

window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
