import { JutsuAudioEngine } from "./audio";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import type { JutsuId } from "./config";
import { type LightMode } from "./lighting";
import { JUTSU_RECIPES, SEAL_LABELS, classifyShinobiSeal, mapSealToAutoJutsu, stepSealChallenge, type Landmark } from "./math/jutsuSeals";
import { projectNormalizedPoint } from "./math/projection";
import { bindStageRecorder } from "./recorder";
import { JutsuStageRenderer } from "./render/jutsuStage";
import { JutsuVisionController, type PersonMaskFrame } from "./vision";

document.documentElement.classList.add("js");
const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("jutsu-canvas") as HTMLCanvasElement;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const muteBtn = document.getElementById("mute-btn") as HTMLButtonElement;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const comboPill = document.getElementById("combo-pill") as HTMLSpanElement;
const playModeSelect = document.getElementById("play-mode") as HTMLSelectElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const toastEl = document.getElementById("status-toast") as HTMLDivElement;
const modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>(".mode-btn"));

const ctx = canvasEl.getContext("2d");
if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

const audio = new JutsuAudioEngine();
const renderer = new JutsuStageRenderer();

let selectedMode: JutsuId = "rasengan";
let activeJutsu: Exclude<JutsuId, "auto"> = "rasengan";
let challengeMode = false;
let recipeIdx = 0;
let sealProgress = 0;
let chakraCount = 0;
let stream: MediaStream | null = null;
let vision: JutsuVisionController | null = null;
let cameraActive = false;
let isLoading = false;
let rafId: number | null = null;
let lastFrameMs = performance.now();
let lastSealAcceptedMs = -Infinity;
let pointerAnchor = { nx: 0.5, ny: 0.52, activeUntil: 0 };
let latestHands: Landmark[][] = [];
let latestMask: PersonMaskFrame | null = null;

function setSelectedMode(next: JutsuId): void {
  selectedMode = next;
  if (next !== "auto") activeJutsu = next;
  for (const b of modeBtns) b.classList.toggle("active", b.dataset.jutsu === next);
  if (vision && (next === "bunshin" || next === "auto")) vision.ensureSegmenterLoading();
}

function setBanner(title: string, msg: string, isErr = false): void {
  toastEl.classList.toggle("error", isErr);
  toastEl.replaceChildren();
  const s = document.createElement("strong"); s.textContent = title;
  const span = document.createElement("span"); span.textContent = `: ${msg}`;
  toastEl.append(s, span);
}

function tick(nowMs: number): void {
  const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvasEl.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  if (canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
    canvasEl.width = Math.round(w * dpr); canvasEl.height = Math.round(h * dpr);
  }

  let detectedSeal = null;
  if (cameraActive && vision) {
    const res = vision.detectHands(videoEl);
    if (res) {
      latestHands = res.landmarks;
      detectedSeal = classifyShinobiSeal(latestHands);
      if (selectedMode === "auto" && latestHands.length > 0) activeJutsu = mapSealToAutoJutsu(detectedSeal, latestHands.length >= 2);
      if (challengeMode && detectedSeal && nowMs - lastSealAcceptedMs > 650) {
        const recipe = JUTSU_RECIPES[recipeIdx % JUTSU_RECIPES.length]!;
        const step = stepSealChallenge(recipe, sealProgress, detectedSeal);
        if (step.completed) {
          sealProgress = 0; chakraCount += 1; activeJutsu = recipe.id; recipeIdx += 1;
          lastSealAcceptedMs = nowMs;
          audio.playJutsuCast(recipe.id, nowMs, true);
          comboPill.textContent = `Chakra: ${chakraCount}`;
          setBanner("Jutsu Berhasil", `${recipe.label} aktif! Target berikutnya: ${JUTSU_RECIPES[recipeIdx % JUTSU_RECIPES.length]!.label}.`);
        } else if (step.nextProgress > sealProgress) {
          sealProgress = step.nextProgress; lastSealAcceptedMs = nowMs;
          audio.playSealChime(sealProgress);
        }
      }
    }
    delegatePill.textContent = vision.getActiveDelegateSummary();
    if (activeJutsu === "bunshin") { const fm = vision.segmentPerson(videoEl); if (fm) latestMask = fm; } else latestMask = null;
  } else {
    latestHands = []; latestMask = null;
  }

  let ax = w * (nowMs < pointerAnchor.activeUntil ? pointerAnchor.nx : 0.5);
  let ay = h * (nowMs < pointerAnchor.activeUntil ? pointerAnchor.ny : 0.55);
  if (cameraActive && latestHands[0] && videoEl.videoWidth > 0) {
    const palm = latestHands[0][9] ?? latestHands[0][0]!;
    const p = projectNormalizedPoint(palm.x, palm.y, {
      videoWidth: videoEl.videoWidth, videoHeight: videoEl.videoHeight, viewportWidth: w, viewportHeight: h, fit: "cover", mirrored: true,
    });
    if (p) { ax = p.x; ay = p.y; }
  }

  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderer.render(
    ctx!, w, h, videoEl, cameraActive, activeJutsu, { x: ax, y: ay }, latestHands, latestMask,
    videoEl.style.filter || "none", nowMs / 1000, dtSec * 60,
    { active: challengeMode, recipe: JUTSU_RECIPES[recipeIdx % JUTSU_RECIPES.length]!, progress: sealProgress, detectedSeal, chakra: chakraCount },
  );
  if (latestHands.length > 0) audio.playJutsuCast(activeJutsu, nowMs);
  rafId = window.requestAnimationFrame(tick);
}

async function toggleCamera(): Promise<void> {
  if (isLoading) return;
  void audio.unlock();
  const label = cameraBtn.querySelector(".btn-label");
  if (cameraActive) {
    stopCamera(videoEl, stream); stream = null; cameraActive = false; videoEl.classList.remove("active");
    if (label) label.textContent = "Mulai Kamera";
    cameraBtn.classList.remove("secondary"); delegatePill.textContent = "Standby"; delegatePill.className = "pill pill-muted";
    return;
  }
  isLoading = true; cameraBtn.disabled = true;
  if (label) label.textContent = "Memuat model...";
  try {
    const [ms, vis] = await Promise.all([startCamera(videoEl), vision ? Promise.resolve(vision) : JutsuVisionController.create()]);
    stream = ms; vision = vis; vis.setLightMode((lightSelect.value as LightMode) || "auto", videoEl);
    cameraActive = true; videoEl.classList.add("active"); cameraBtn.classList.add("secondary");
    if (selectedMode === "bunshin" || selectedMode === "auto") vis.ensureSegmenterLoading();
    if (label) label.textContent = "Matikan Kamera";
    delegatePill.className = `pill ${vis.handDelegate === "GPU" ? "pill-gpu" : "pill-cpu"}`;
    setBanner("Kamera Aktif", `Tunjukkan segel jari: ${Object.values(SEAL_LABELS).join(", ")}.`);
  } catch (err) {
    stopCamera(videoEl, stream); stream = null; cameraActive = false;
    if (label) label.textContent = "Mulai Kamera";
    setBanner("Kamera Gagal", describeCameraError(err), true);
  } finally { isLoading = false; cameraBtn.disabled = false; }
}

canvasEl.addEventListener("pointermove", (ev) => {
  const r = canvasEl.getBoundingClientRect();
  pointerAnchor = { nx: (ev.clientX - r.left) / Math.max(1, r.width), ny: (ev.clientY - r.top) / Math.max(1, r.height), activeUntil: performance.now() + 2600 };
});
canvasEl.addEventListener("pointerdown", (ev) => {
  void audio.unlock();
  const r = canvasEl.getBoundingClientRect();
  pointerAnchor = { nx: (ev.clientX - r.left) / Math.max(1, r.width), ny: (ev.clientY - r.top) / Math.max(1, r.height), activeUntil: performance.now() + 2600 };
  chakraCount += 1; comboPill.textContent = `Chakra: ${chakraCount}`;
  audio.playJutsuCast(activeJutsu, performance.now(), true);
  if (activeJutsu === "katon") renderer.spawnFireStream(ev.clientX - r.left, ev.clientY - r.top, Math.max(0.7, r.width / 640), 14);
});
for (const b of modeBtns) b.addEventListener("click", () => { void audio.unlock(); const j = b.dataset.jutsu as JutsuId | undefined; if (j) { setSelectedMode(j); audio.playJutsuCast(j === "auto" ? activeJutsu : j, performance.now(), true); } });
playModeSelect.addEventListener("change", () => { challengeMode = playModeSelect.value === "challenge"; sealProgress = 0; });
lightSelect.addEventListener("change", () => vision?.setLightMode((lightSelect.value as LightMode) || "auto", videoEl));
muteBtn.addEventListener("click", () => { audio.setMuted(!audio.muted); muteBtn.classList.toggle("active", !audio.muted); const l = muteBtn.querySelector(".btn-label"); if (l) l.textContent = audio.muted ? "Suara: Mati" : "Suara: Nyala"; });
window.addEventListener("keydown", (ev) => {
  if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const n = Number(ev.key);
  if (n >= 1 && n <= 8) { const id = JUTSU_RECIPES[n - 1]?.id; if (id) { setSelectedMode(id); audio.playJutsuCast(id, performance.now(), true); } }
});

const stageRecorder = bindStageRecorder({
  button: recordBtn, snapButton: document.getElementById("snap-btn") as HTMLButtonElement | null,
  filePrefix: "fingr-jutsu", video: videoEl, layers: [canvasEl], isCameraActive: () => cameraActive, videoOpacity: 0.92,
  unlockAudio: () => audio.unlock(), getAudioStream: () => audio.getRecordStream(),
  onStatus: (m, err) => setBanner(err ? "Gagal Rekam" : "Perekaman Dojo", m, err),
});
cameraBtn.addEventListener("click", () => void toggleCamera());
rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  rafId = null; stageRecorder.dispose(); stopCamera(videoEl, stream); stream = null; vision?.close(); vision = null; renderer.clear(); audio.dispose();
}
window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
