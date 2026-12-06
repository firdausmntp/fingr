import { FxAudioEngine, type FxMusicStyle } from "./audio/fxAudio";
import { bindSoundCloudDeck } from "./audio/soundcloudDeck";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { FX_TIMING, type FxMode } from "./config";
import { DiscoEffect } from "./fx/disco";
import { HeartsEffect } from "./fx/hearts";
import { drawHandSkeletonOverlay, saveFxSnapshotPng } from "./fx/overlay";
import { PartyAuraEffect } from "./fx/partyAura";
import { RainEffect } from "./fx/rain";
import { projectAnchors, smoothLandmarks } from "./fx/stageHelpers";
import { type LightMode } from "./lighting";
import { evaluateHandGestures, type GestureFrameSummary, type Landmark } from "./math/gestures";
import { bindStageRecorder } from "./recorder";
import { HandFxVision, type PersonMaskFrame } from "./vision";

document.documentElement.classList.add("js");
const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("fx-canvas") as HTMLCanvasElement;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const fpsPill = document.getElementById("fps-pill") as HTMLSpanElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const bgmSelect = document.getElementById("bgm-mode") as HTMLSelectElement;
const powerBtn = document.getElementById("power-btn") as HTMLButtonElement;
const skeletonBtn = document.getElementById("skeleton-btn") as HTMLButtonElement;
const sfxBtn = document.getElementById("sfx-btn") as HTMLButtonElement;
const snapBtn = document.getElementById("snap-btn") as HTMLButtonElement;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const bannerEl = document.getElementById("banner") as HTMLDivElement;
const modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>(".mode-btn"));

const ctx = canvasEl.getContext("2d");
if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

const hearts = new HeartsEffect();
const rain = new RainEffect();
const disco = new DiscoEffect();
const partyAura = new PartyAuraEffect();
const audio = new FxAudioEngine();
const scDeck = bindSoundCloudDeck({
  audio,
  bgmSelect,
  onStatus: (msg, isErr) => setBanner(isErr ? "Musik Gagal" : "Musik SoundCloud", msg, isErr),
});

let fxMode: FxMode = "disco";
let manualPickedMode = false;
let manualPower: 1 | 2 = 1;
let showSkeleton = true;
let stream: MediaStream | null = null;
let vision: HandFxVision | null = null;
let cameraRunning = false;
let isLoading = false;
let rafId: number | null = null;
let lastFrameMs = performance.now();
let fpsAccMs = 0;
let fpsFrames = 0;
let spawnTick = 0;

const lastSeenMs = { hearts: -1e6, rain: -1e6, disco: -1e6, aura: -1e6, confetti: -1e6 };
const powerState = { hearts: 1, rain: 1, disco: 1, aura: 1, confetti: 1 };
let latestHands: Landmark[][] = [];
let latestSummary: GestureFrameSummary | null = null;
let latestHandsMs = -1e6;
let latestPersonMask: PersonMaskFrame | null = null;

function setActiveModeUi(mode: FxMode): void {
  fxMode = mode;
  for (const b of modeBtns) b.classList.toggle("active", b.dataset.mode === mode);
}

function setBanner(title: string, detail: string, isError = false): void {
  bannerEl.classList.toggle("error", isError);
  bannerEl.replaceChildren();
  const strong = document.createElement("strong");
  strong.textContent = title;
  const span = document.createElement("span");
  span.textContent = `: ${detail}`;
  bannerEl.append(strong, span);
}

function syncCanvas(): { w: number; h: number; dpr: number } {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvasEl.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);
  const tw = Math.max(1, Math.round(w * dpr));
  const th = Math.max(1, Math.round(h * dpr));
  if (canvasEl.width !== tw || canvasEl.height !== th) {
    canvasEl.width = tw;
    canvasEl.height = th;
  }
  return { w, h, dpr };
}

function tick(nowMs: number): void {
  const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;
  const dtFactor = dtSec * 60;
  const nowSec = nowMs / 1000;

  fpsAccMs += dtSec * 1000;
  fpsFrames += 1;
  if (fpsAccMs >= 450) {
    fpsPill.textContent = `${Math.round((fpsFrames * 1000) / fpsAccMs)} FPS`;
    fpsAccMs = 0;
    fpsFrames = 0;
  }

  const { w, h, dpr } = syncCanvas();
  const S = w / 640;

  if (cameraRunning && vision) {
    const handRes = vision.detectHands(videoEl);
    if (handRes) {
      if (handRes.landmarks.length > 0) {
        latestHands = smoothLandmarks(latestHands, handRes.landmarks);
        const sides = handRes.handedness.map((hList) => hList[0]?.categoryName);
        latestSummary = evaluateHandGestures(latestHands, sides, {
          hearts: fxMode === "auto" || fxMode === "hearts",
          rain: fxMode === "auto" || fxMode === "rain",
          disco: fxMode === "auto" || fxMode === "disco",
          aura: fxMode === "auto" || fxMode === "aura",
          confetti: fxMode === "auto" || fxMode === "confetti",
        });
        latestHandsMs = nowMs;
        if (latestSummary.heartAnchors.length > 0 || latestSummary.heartPower > 0) { lastSeenMs.hearts = nowMs; powerState.hearts = Math.max(1, latestSummary.heartPower); }
        if (latestSummary.rainPower > 0) { lastSeenMs.rain = nowMs; powerState.rain = latestSummary.rainPower; }
        if (latestSummary.discoPower > 0) { lastSeenMs.disco = nowMs; powerState.disco = latestSummary.discoPower; }
        if (latestSummary.auraPower > 0) { lastSeenMs.aura = nowMs; powerState.aura = latestSummary.auraPower; }
        if (latestSummary.confettiPower > 0) { lastSeenMs.confetti = nowMs; powerState.confetti = latestSummary.confettiPower; }
      } else if (nowMs - latestHandsMs > FX_TIMING.skeletonGraceMs) {
        latestHands = [];
        latestSummary = null;
      }
    }
    delegatePill.textContent = vision.getActiveDelegateSummary();
  }

  const heartActive = fxMode === "hearts" || (fxMode === "auto" && nowMs - lastSeenMs.hearts < FX_TIMING.holdTimeMs);
  const rainActive = fxMode === "rain" || (fxMode === "auto" && nowMs - lastSeenMs.rain < FX_TIMING.holdTimeMs);
  const discoActive = fxMode === "disco" || (fxMode === "auto" && nowMs - lastSeenMs.disco < FX_TIMING.holdTimeMs);
  const auraActive = fxMode === "aura" || (fxMode === "auto" && nowMs - lastSeenMs.aura < FX_TIMING.holdTimeMs);
  const confettiActive = fxMode === "confetti" || (fxMode === "auto" && nowMs - lastSeenMs.confetti < FX_TIMING.holdTimeMs);

  const rainPwr = fxMode === "rain" ? manualPower : powerState.rain;
  const discoPwr = fxMode === "disco" ? manualPower : powerState.disco;
  const partyPwr = fxMode === "aura" || fxMode === "confetti" ? manualPower : Math.max(powerState.aura, powerState.confetti);

  if (cameraRunning && vision && discoActive) {
    const freshMask = vision.segmentPerson(videoEl);
    if (freshMask) latestPersonMask = freshMask;
  } else {
    latestPersonMask = null;
  }

  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx!.clearRect(0, 0, w, h);

  if (rain.updateAndDraw(ctx!, w, h, rainActive, rainPwr, nowSec, dtFactor).boltTriggered) {
    audio.playThunder();
  }

  const filterCss = vision?.lightEnhancer.getAppliedFilterCss() ?? "none";
  disco.updateAndDraw(
    ctx!, w, h, discoActive, discoPwr, nowSec, dtFactor,
    cameraRunning ? videoEl : null, latestPersonMask, filterCss,
  );
  if (discoActive) audio.tickDiscoBeat(nowMs);
  const sceneKey = discoActive ? "disco" : heartActive ? "hearts" : auraActive ? "aura" : confettiActive ? "confetti" : rainActive ? "rain" : "idle";
  audio.syncActiveScene(sceneKey);

  const auraPts = cameraRunning && latestSummary ? projectAnchors(videoEl, latestSummary.auraAnchors, w, h) : [];
  const confettiPts = cameraRunning && latestSummary ? projectAnchors(videoEl, latestSummary.confettiAnchors, w, h) : [];
  partyAura.updateAndDraw(ctx!, w, h, auraActive, confettiActive, auraPts, confettiPts, partyPwr, S, nowSec, dtFactor);

  const bigHeartPts: { x: number; y: number }[] = [];
  const spawnTargets: { x: number; y: number; count: number }[] = [];
  if (latestSummary && latestSummary.heartAnchors.length > 0 && cameraRunning && videoEl.videoWidth > 0) {
    for (const anchor of latestSummary.heartAnchors) {
      const p = projectAnchors(videoEl, [anchor], w, h)[0];
      if (!p) continue;
      bigHeartPts.push(p);
      spawnTargets.push({ x: p.x, y: p.y, count: anchor.spawnCount });
    }
  } else if (fxMode === "hearts") {
    bigHeartPts.push({ x: w * 0.5, y: h * 0.58 });
    spawnTargets.push({ x: w * 0.5, y: h * 0.58, count: 2 * manualPower });
  }

  spawnTick += 1;
  if (heartActive && spawnTick % FX_TIMING.heartSpawnEveryFrames === 0 && hearts.count < FX_TIMING.heartMaxParticles) {
    for (const t of spawnTargets) {
      hearts.spawn(t.x, t.y, t.count, S);
      audio.playHeartChime(nowMs);
    }
  }
  hearts.updateAndDraw(ctx!, bigHeartPts, S, nowSec, dtFactor);

  if (showSkeleton && cameraRunning && latestHands.length > 0) {
    drawHandSkeletonOverlay(ctx!, w, h, videoEl, latestHands, latestSummary);
  }

  rafId = window.requestAnimationFrame(tick);
}

function setBtnLabel(btn: HTMLButtonElement, text: string): void {
  const span = btn.querySelector(".btn-label");
  if (span) span.textContent = text;
  else btn.textContent = text;
}

async function toggleCamera(): Promise<void> {
  if (isLoading) return;
  audio.unlock();
  if (cameraRunning) {
    stopActiveCamera();
    return;
  }
  scDeck.onCameraStart();

  isLoading = true;
  cameraBtn.disabled = true;
  setBtnLabel(cameraBtn, "Memuat model...");
  setBanner("Menyiapkan Kamera & Model", "Mengunduh HandLandmarker + WASM...");

  try {
    const [mediaStream, controller] = await Promise.all([
      startCamera(videoEl),
      vision ? Promise.resolve(vision) : HandFxVision.create(),
    ]);
    stream = mediaStream;
    vision = controller;
    controller.setLightMode((lightSelect?.value as LightMode) || "auto", videoEl);
    cameraRunning = true;
    videoEl.classList.add("active");
    if (!manualPickedMode) setActiveModeUi("auto");
    controller.ensureSegmenterLoading();

    delegatePill.textContent = controller.getActiveDelegateSummary();
    delegatePill.className = `readout ${controller.handDelegate === "GPU" ? "gpu" : "cpu"}`;
    setBtnLabel(cameraBtn, "Matikan Kamera");
    cameraBtn.classList.add("secondary");
    setBanner("Kamera Aktif", "Love, Jempol Bawah (Petir), Metal (Disko), Telapak Terbuka (Aura), atau Peace (Konfeti).");
  } catch (err) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraRunning = false;
    videoEl.classList.remove("active");
    setBtnLabel(cameraBtn, "Nyalakan Kamera");
    cameraBtn.classList.remove("secondary");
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
  latestHands = [];
  latestSummary = null;
  latestPersonMask = null;
  videoEl.classList.remove("active");
  vision?.lightEnhancer.reset(videoEl);
  delegatePill.textContent = "Standby";
  delegatePill.className = "readout";
  setBtnLabel(cameraBtn, "Nyalakan Kamera");
  cameraBtn.classList.remove("secondary");
  setBanner("Preview Aktif", "Klik layar untuk ledakan efek, atau nyalakan kamera untuk gestur tangan.");
}

canvasEl.addEventListener("pointerdown", (ev) => {
  audio.unlock();
  const rect = canvasEl.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const S = Math.max(0.6, rect.width / 640);
  if (fxMode === "hearts" || fxMode === "auto") { hearts.spawn(x, y, 8 * manualPower, S); audio.playHeartChime(performance.now()); }
  if (fxMode === "confetti" || fxMode === "auto") partyAura.spawnConfettiBurst(x, y, 22 * manualPower, S);
  if (fxMode === "aura") partyAura.spawnAuraBurst(x, y, 22 * manualPower, S);
  if (fxMode === "rain") audio.playThunder();
});

for (const btn of modeBtns) {
  btn.addEventListener("click", () => {
    audio.unlock();
    const chosen = btn.dataset.mode as FxMode | undefined;
    if (!chosen) return;
    manualPickedMode = true;
    setActiveModeUi(chosen);
    if ((fxMode === "disco" || fxMode === "auto") && vision) vision.ensureSegmenterLoading();
  });
}

powerBtn.addEventListener("click", () => { manualPower = manualPower === 1 ? 2 : 1; powerBtn.textContent = `${manualPower}x`; powerBtn.classList.toggle("active", manualPower === 2); });
skeletonBtn.addEventListener("click", () => { showSkeleton = !showSkeleton; skeletonBtn.classList.toggle("active", showSkeleton); });
sfxBtn.addEventListener("click", () => {
  audio.setEnabled(!audio.enabled);
  sfxBtn.classList.toggle("active", audio.enabled);
  scDeck.syncVisibility(audio.getMusicStyle(), audio.enabled);
});
snapBtn.addEventListener("click", () => { const { w, h, dpr } = syncCanvas(); saveFxSnapshotPng(canvasEl, videoEl, cameraRunning, w, h, dpr); });
lightSelect?.addEventListener("change", () => { vision?.setLightMode((lightSelect.value as LightMode) || "auto", videoEl); });
bgmSelect?.addEventListener("change", () => {
  const style = (bgmSelect.value as FxMusicStyle) || "soundcloud";
  void audio.unlock();
  audio.setMusicStyle(style);
  scDeck.syncVisibility(style, audio.enabled);
});
const stageRecorder = bindStageRecorder({
  button: recordBtn,
  filePrefix: "fingr-hand-fx",
  video: videoEl,
  layers: [canvasEl],
  isCameraActive: () => cameraRunning,
  videoOpacity: 1,
  unlockAudio: () => audio.unlock(),
  getAudioStream: () => audio.getRecordStream(),
  captureTabAudio: () => scDeck.tryCaptureTabAudio(),
  onRecordingChange: (rec, usedTab) => audio.setRecordingState(rec, usedTab, scDeck.isSoundCloudActive()),
  onStatus: (msg, isErr) => {
    const note = scDeck.isSoundCloudActive() && msg.startsWith("Merekam") && !msg.includes("tab")
      ? "Merekam video + musik fallback (pilih Share Tab Audio untuk rekam langsung dari SoundCloud)"
      : msg;
    setBanner(isErr ? "Gagal Rekam" : "Perekaman Studio", note, isErr);
  },
});

cameraBtn.addEventListener("click", () => void toggleCamera());
rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  rafId = null;
  stageRecorder.dispose();
  scDeck.dispose();
  stopCamera(videoEl, stream); stream = null;
  vision?.close(); vision = null;
  hearts.clear(); rain.clear(); disco.clear(); partyAura.clear(); audio.dispose();
}

window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
