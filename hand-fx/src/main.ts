import { FxAudioEngine, type FxMusicStyle } from "./audio/fxAudio";
import { bindSoundCloudDeck } from "./audio/soundcloudDeck";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { FX_TIMING, type FxMode } from "./config";
import { DiscoEffect } from "./fx/disco";
import { HeartsEffect } from "./fx/hearts";
import { JutsuFxEffect } from "./fx/jutsuFx";
import { drawHandSkeletonOverlay } from "./fx/overlay";
import { PartyAuraEffect } from "./fx/partyAura";
import { RainEffect } from "./fx/rain";
import { buildEnabledFlags, createZeroFxMap, isFxActive, projectAnchors, recordGestureSeen, smoothLandmarks } from "./fx/stageHelpers";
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
const jutsu = new JutsuFxEffect();
const audio = new FxAudioEngine();
const scDeck = bindSoundCloudDeck({
  audio,
  bgmSelect,
  onStatus: (msg, isErr) => setBanner(isErr ? "Musik Gagal" : "Musik SoundCloud", msg, isErr),
});

let fxMode: FxMode = "rasengan";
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

const lastSeenMs = createZeroFxMap(-1e6);
const powerState = createZeroFxMap(1);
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
  const strong = document.createElement("strong"); strong.textContent = title;
  const span = document.createElement("span"); span.textContent = `: ${detail}`;
  bannerEl.append(strong, span);
}

function syncCanvas(): { w: number; h: number; dpr: number } {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvasEl.getBoundingClientRect();
  const w = Math.max(1, rect.width); const h = Math.max(1, rect.height);
  const tw = Math.max(1, Math.round(w * dpr)); const th = Math.max(1, Math.round(h * dpr));
  if (canvasEl.width !== tw || canvasEl.height !== th) { canvasEl.width = tw; canvasEl.height = th; }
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
        latestSummary = evaluateHandGestures(latestHands, sides, buildEnabledFlags(fxMode));
        latestHandsMs = nowMs;
        recordGestureSeen(latestSummary, nowMs, lastSeenMs, powerState);
      } else if (nowMs - latestHandsMs > FX_TIMING.skeletonGraceMs) {
        latestHands = [];
        latestSummary = null;
      }
    }
    delegatePill.textContent = vision.getActiveDelegateSummary();
  }

  const heartActive = isFxActive(fxMode, "hearts", nowMs, lastSeenMs);
  const rainActive = isFxActive(fxMode, "rain", nowMs, lastSeenMs);
  const discoActive = isFxActive(fxMode, "disco", nowMs, lastSeenMs);
  const auraActive = isFxActive(fxMode, "aura", nowMs, lastSeenMs);
  const confettiActive = isFxActive(fxMode, "confetti", nowMs, lastSeenMs);
  const rasenganActive = isFxActive(fxMode, "rasengan", nowMs, lastSeenMs);
  const chidoriActive = isFxActive(fxMode, "chidori", nowMs, lastSeenMs);
  const bunshinActive = isFxActive(fxMode, "bunshin", nowMs, lastSeenMs);
  const kameActive = isFxActive(fxMode, "kamehameha", nowMs, lastSeenMs);
  const portalActive = isFxActive(fxMode, "portal", nowMs, lastSeenMs);
  const pwrOf = (k: Exclude<FxMode, "auto">) => (fxMode === k ? manualPower : powerState[k]);

  if (cameraRunning && vision && (discoActive || bunshinActive)) {
    const freshMask = vision.segmentPerson(videoEl);
    if (freshMask) latestPersonMask = freshMask;
  } else {
    latestPersonMask = null;
  }

  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx!.clearRect(0, 0, w, h);
  if (rain.updateAndDraw(ctx!, w, h, rainActive, pwrOf("rain"), nowSec, dtFactor).boltTriggered) audio.playThunder();
  const filterCss = vision?.lightEnhancer.getAppliedFilterCss() ?? "none";
  disco.updateAndDraw(ctx!, w, h, discoActive, pwrOf("disco"), nowSec, dtFactor, cameraRunning ? videoEl : null, latestPersonMask, filterCss);
  if (discoActive) audio.tickDiscoBeat(nowMs);

  const jutsuActive = rasenganActive || chidoriActive || bunshinActive || kameActive || portalActive;
  const sceneKey = discoActive ? "disco" : jutsuActive ? "jutsu" : heartActive ? "hearts" : auraActive ? "aura" : confettiActive ? "confetti" : rainActive ? "rain" : "idle";
  audio.syncActiveScene(sceneKey);

  const proj = (list: readonly { nx: number; ny: number }[]) => (cameraRunning ? projectAnchors(videoEl, list, w, h) : []);
  const palms = latestSummary ? proj(latestSummary.palmAnchors) : [];
  jutsu.updateAndDraw(
    ctx!, w, h, S, nowSec, dtFactor, nowMs,
    { rasengan: rasenganActive, chidori: chidoriActive, bunshin: bunshinActive, kamehameha: kameActive, portal: portalActive },
    {
      rasengan: latestSummary?.rasenganAnchors.length ? proj(latestSummary.rasenganAnchors) : palms,
      chidori: latestSummary?.chidoriAnchors.length ? proj(latestSummary.chidoriAnchors) : palms,
      portal: latestSummary?.portalAnchors.length ? proj(latestSummary.portalAnchors) : palms,
      beam: latestSummary?.beamEndpoints ? proj(latestSummary.beamEndpoints) : palms,
    },
    { rasengan: pwrOf("rasengan"), chidori: pwrOf("chidori"), bunshin: pwrOf("bunshin"), kamehameha: pwrOf("kamehameha"), portal: pwrOf("portal") },
    cameraRunning ? videoEl : null, latestPersonMask, filterCss,
  );
  if (rasenganActive) audio.playJutsuSfx("rasengan", nowMs);
  else if (chidoriActive) audio.playJutsuSfx("chidori", nowMs);
  else if (bunshinActive) audio.playJutsuSfx("bunshin", nowMs);
  else if (kameActive) audio.playJutsuSfx("kamehameha", nowMs);
  else if (portalActive) audio.playJutsuSfx("portal", nowMs);

  partyAura.updateAndDraw(
    ctx!, w, h, auraActive, confettiActive,
    latestSummary ? proj(latestSummary.auraAnchors) : [],
    latestSummary ? proj(latestSummary.confettiAnchors) : [],
    fxMode === "aura" || fxMode === "confetti" ? manualPower : Math.max(powerState.aura, powerState.confetti), S, nowSec, dtFactor,
  );

  const bigHeartPts: { x: number; y: number }[] = [];
  const spawnTargets: { x: number; y: number; count: number }[] = [];
  if (latestSummary && latestSummary.heartAnchors.length > 0 && cameraRunning && videoEl.videoWidth > 0) {
    for (const anchor of latestSummary.heartAnchors) {
      const p = projectAnchors(videoEl, [anchor], w, h)[0];
      if (p) { bigHeartPts.push(p); spawnTargets.push({ x: p.x, y: p.y, count: anchor.spawnCount }); }
    }
  } else if (fxMode === "hearts") {
    bigHeartPts.push({ x: w * 0.5, y: h * 0.58 });
    spawnTargets.push({ x: w * 0.5, y: h * 0.58, count: 2 * manualPower });
  }
  spawnTick += 1;
  if (heartActive && spawnTick % FX_TIMING.heartSpawnEveryFrames === 0 && hearts.count < FX_TIMING.heartMaxParticles) {
    for (const t of spawnTargets) { hearts.spawn(t.x, t.y, t.count, S); audio.playHeartChime(nowMs); }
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
    setBanner("Kamera Aktif", "Coba gestur Rasengan, Chidori, Bunshin, Kamehameha, Portal, Love, Petir, Disko, Aura, Peace.");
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
  stopCamera(videoEl, stream); stream = null; cameraRunning = false;
  latestHands = []; latestSummary = null; latestPersonMask = null;
  videoEl.classList.remove("active");
  vision?.lightEnhancer.reset(videoEl);
  delegatePill.textContent = "Standby"; delegatePill.className = "readout";
  setBtnLabel(cameraBtn, "Nyalakan Kamera"); cameraBtn.classList.remove("secondary");
  setBanner("Preview Aktif", "Klik layar untuk ledakan efek, atau nyalakan kamera untuk gestur tangan.");
}

canvasEl.addEventListener("pointerdown", (ev) => {
  audio.unlock();
  const rect = canvasEl.getBoundingClientRect();
  const x = ev.clientX - rect.left; const y = ev.clientY - rect.top;
  const S = Math.max(0.6, rect.width / 640);
  if (fxMode === "hearts" || fxMode === "auto") { hearts.spawn(x, y, 8 * manualPower, S); audio.playHeartChime(performance.now()); }
  if (fxMode === "confetti" || fxMode === "auto") partyAura.spawnConfettiBurst(x, y, 22 * manualPower, S);
  if (fxMode === "aura") partyAura.spawnAuraBurst(x, y, 22 * manualPower, S);
  if (fxMode === "rain") audio.playThunder();
  if (fxMode === "rasengan" || fxMode === "chidori" || fxMode === "bunshin" || fxMode === "kamehameha" || fxMode === "portal") {
    jutsu.spawnClickBurst(fxMode, x, y, S); audio.playJutsuSfx(fxMode, performance.now());
  }
});

for (const btn of modeBtns) {
  btn.addEventListener("click", () => {
    audio.unlock();
    const chosen = btn.dataset.mode as FxMode | undefined;
    if (!chosen) return;
    manualPickedMode = true;
    setActiveModeUi(chosen);
    if ((fxMode === "disco" || fxMode === "bunshin" || fxMode === "auto") && vision) vision.ensureSegmenterLoading();
  });
}

powerBtn.addEventListener("click", () => { manualPower = manualPower === 1 ? 2 : 1; powerBtn.textContent = `${manualPower}x`; powerBtn.classList.toggle("active", manualPower === 2); });
skeletonBtn.addEventListener("click", () => { showSkeleton = !showSkeleton; skeletonBtn.classList.toggle("active", showSkeleton); });
sfxBtn.addEventListener("click", () => {
  audio.setEnabled(!audio.enabled);
  sfxBtn.classList.toggle("active", audio.enabled);
  scDeck.syncVisibility(audio.getMusicStyle(), audio.enabled);
});
lightSelect?.addEventListener("change", () => { vision?.setLightMode((lightSelect.value as LightMode) || "auto", videoEl); });
bgmSelect?.addEventListener("change", () => {
  const style = (bgmSelect.value as FxMusicStyle) || "soundcloud";
  void audio.unlock();
  audio.setMusicStyle(style);
  scDeck.syncVisibility(style, audio.enabled);
});
const stageRecorder = bindStageRecorder({
  button: recordBtn,
  snapButton: snapBtn,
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
  hearts.clear(); rain.clear(); disco.clear(); partyAura.clear(); jutsu.clear(); audio.dispose();
}

window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
