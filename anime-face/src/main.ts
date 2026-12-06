import { AnimeFaceAudio } from "./audio";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { EYE_EVO_LABELS, type EyeEvoStage, type FacePowerId } from "./config";
import { type LightMode } from "./lighting";
import { BlinkEvoTracker, createSyntheticRig, extractFaceRig, nextEyeEvo, type FaceRig } from "./math/faceAnchors";
import { bindStageRecorder } from "./recorder";
import { AnimeFaceRenderer } from "./render/maskPowers";
import { FaceVisionController } from "./vision";

document.documentElement.classList.add("js");
const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("face-canvas") as HTMLCanvasElement;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const muteBtn = document.getElementById("mute-btn") as HTMLButtonElement;
const evoBtn = document.getElementById("evo-btn") as HTMLButtonElement;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const powerPill = document.getElementById("power-pill") as HTMLSpanElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const toastEl = document.getElementById("status-toast") as HTMLDivElement;
const powerBtns = Array.from(document.querySelectorAll<HTMLButtonElement>(".mode-btn"));

const ctx = canvasEl.getContext("2d");
if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

const audio = new AnimeFaceAudio();
const renderer = new AnimeFaceRenderer();
const blinkTracker = new BlinkEvoTracker();

let activePower: FacePowerId = "sharingan";
let eyeStage: EyeEvoStage = "tomoe";
let stream: MediaStream | null = null;
let vision: FaceVisionController | null = null;
let cameraActive = false;
let isLoading = false;
let rafId: number | null = null;
let lastFrameMs = performance.now();
let ptr = { x: 0.5, y: 0.48, down: false };
let spaceDown = false;
let latestRig: FaceRig | null = null;

function setPower(next: FacePowerId): void {
  activePower = next;
  for (const b of powerBtns) b.classList.toggle("active", b.dataset.power === next);
}

function setEvo(next: EyeEvoStage): void {
  eyeStage = next; blinkTracker.stage = next;
  powerPill.textContent = `Evo: ${EYE_EVO_LABELS[next]}`;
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

  if (cameraActive && vision) {
    const res = vision.detectFrame(videoEl);
    const badge = vision.lightEnhancer.getActiveBadge();
    delegatePill.textContent = `${vision.delegate} Aktif${badge ? ` · ${badge}` : ""}`;
    if (res && res.faceLandmarks[0] && videoEl.videoWidth > 0) {
      const rig = extractFaceRig(res.faceLandmarks[0], res.faceBlendshapes[0]?.categories, {
        videoWidth: videoEl.videoWidth, videoHeight: videoEl.videoHeight, viewportWidth: w, viewportHeight: h, fit: "cover", mirrored: true,
      });
      if (rig) {
        latestRig = rig;
        const evo = blinkTracker.evaluate(rig.blinkScore, nowMs);
        if (evo.evolved) { setEvo(evo.stage); audio.playEvoChime(nowMs); }
        if ((activePower === "laser" || activePower === "katon") && rig.jawOpen > 0.25) {
          audio.playBeamBurst(nowMs, activePower === "laser" ? 240 : 120);
        }
      }
    }
  } else {
    latestRig = createSyntheticRig(w, h, ptr.x, ptr.y, ptr.down || spaceDown, nowMs / 1000);
    if ((activePower === "laser" || activePower === "katon") && (ptr.down || spaceDown)) {
      audio.playBeamBurst(nowMs, activePower === "laser" ? 240 : 120);
    }
  }

  const rig = latestRig ?? createSyntheticRig(w, h, ptr.x, ptr.y, ptr.down || spaceDown, nowMs / 1000);
  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderer.render(ctx!, w, h, rig, cameraActive, activePower, eyeStage, nowMs / 1000, dtSec * 60);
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
    const [ms, vis] = await Promise.all([startCamera(videoEl), vision ? Promise.resolve(vision) : FaceVisionController.create()]);
    stream = ms; vision = vis; vis.setLightMode((lightSelect.value as LightMode) || "auto", videoEl);
    cameraActive = true; videoEl.classList.add("active"); cameraBtn.classList.add("secondary");
    if (label) label.textContent = "Matikan Kamera";
    delegatePill.className = `pill ${vis.delegate === "GPU" ? "pill-gpu" : "pill-cpu"}`;
    setBanner("Kamera Wajah Aktif", "Kedip untuk evolusi Sharingan, buka mulut untuk Laser & Napas Api!");
  } catch (err) {
    stopCamera(videoEl, stream); stream = null; cameraActive = false;
    if (label) label.textContent = "Mulai Kamera";
    setBanner("Kamera Gagal", describeCameraError(err), true);
  } finally { isLoading = false; cameraBtn.disabled = false; }
}

canvasEl.addEventListener("pointermove", (ev) => {
  const r = canvasEl.getBoundingClientRect();
  ptr.x = (ev.clientX - r.left) / Math.max(1, r.width);
  ptr.y = (ev.clientY - r.top) / Math.max(1, r.height);
});
canvasEl.addEventListener("pointerdown", () => { void audio.unlock(); ptr.down = true; });
window.addEventListener("pointerup", () => { ptr.down = false; });
for (const b of powerBtns) b.addEventListener("click", () => { void audio.unlock(); const p = b.dataset.power as FacePowerId | undefined; if (p) { setPower(p); audio.playEvoChime(performance.now()); } });
evoBtn.addEventListener("click", () => { void audio.unlock(); setEvo(nextEyeEvo(eyeStage)); audio.playEvoChime(performance.now()); });
lightSelect.addEventListener("change", () => vision?.setLightMode((lightSelect.value as LightMode) || "auto", videoEl));
muteBtn.addEventListener("click", () => { audio.setMuted(!audio.muted); muteBtn.classList.toggle("active", !audio.muted); const l = muteBtn.querySelector(".btn-label"); if (l) l.textContent = audio.muted ? "Suara: Mati" : "Suara: Nyala"; });
const POWERS: readonly FacePowerId[] = ["sharingan", "gojo", "laser", "katon", "kitsune", "scouter", "sage"];
window.addEventListener("keydown", (ev) => {
  if (ev.code === "Space") spaceDown = true;
  if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const n = Number(ev.key);
  if (n >= 1 && n <= 7) { const p = POWERS[n - 1]; if (p) { setPower(p); audio.playEvoChime(performance.now()); } }
  else if (ev.code === "KeyE") { setEvo(nextEyeEvo(eyeStage)); audio.playEvoChime(performance.now()); }
});
window.addEventListener("keyup", (ev) => { if (ev.code === "Space") spaceDown = false; });

const stageRecorder = bindStageRecorder({
  button: recordBtn, snapButton: document.getElementById("snap-btn") as HTMLButtonElement | null,
  filePrefix: "fingr-anime-face", video: videoEl, layers: [canvasEl], isCameraActive: () => cameraActive, videoOpacity: 0.94,
  unlockAudio: () => audio.unlock(), getAudioStream: () => audio.getRecordStream(),
  onStatus: (m, err) => setBanner(err ? "Gagal Rekam" : "Perekaman Anime", m, err),
});
cameraBtn.addEventListener("click", () => void toggleCamera());
rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  rafId = null; stageRecorder.dispose(); stopCamera(videoEl, stream); stream = null; vision?.close(); vision = null; renderer.clear(); audio.dispose();
}
window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
