import { SibiSound } from "./audio";
import { describeCameraError, startCamera, stopCamera } from "./camera";
import { BEST_QUIZ_STORAGE_KEY, SIBI_CONFIG, type SibiGameMode } from "./config";
import type { LightMode } from "./lighting";
import { classifyBestSibiSign, extractHandPoseFeatures, scoreSibiSign, type Landmark } from "./math/sibiClassifier";
import { SIBI_SIGN_MAP, SIBI_SIGNS, SIBI_WORDS, type SibiCode } from "./math/sibiSigns";
import { renderSibiScene, syncStageCanvas } from "./render/sibiRenderer";
import { bindStageRecorder } from "./recorder";
import { SibiVisionController } from "./vision";

const videoEl = document.getElementById("webcam") as HTMLVideoElement;
const canvasEl = document.getElementById("sibi-canvas") as HTMLCanvasElement;
const delegatePill = document.getElementById("delegate-pill") as HTMLSpanElement;
const bestPill = document.getElementById("best-pill") as HTMLSpanElement;
const modeSelect = document.getElementById("sibi-mode") as HTMLSelectElement;
const lightSelect = document.getElementById("light-mode") as HTMLSelectElement;
const sfxBtn = document.getElementById("sfx-btn") as HTMLButtonElement;
const sfxLabel = sfxBtn.querySelector(".btn-label") as HTMLSpanElement;
const recordBtn = document.getElementById("record-btn") as HTMLButtonElement | null;
const cameraBtn = document.getElementById("camera-btn") as HTMLButtonElement;
const cameraLabel = cameraBtn.querySelector(".btn-label") as HTMLSpanElement;
const toastEl = document.getElementById("status-toast") as HTMLDivElement;
const signStrip = document.getElementById("sign-strip") as HTMLDivElement;

const ctx = canvasEl.getContext("2d");
if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");
const canvasCtx: CanvasRenderingContext2D = ctx;

function readBest(): number {
  try {
    const n = Number.parseInt(window.localStorage.getItem(BEST_QUIZ_STORAGE_KEY) ?? "0", 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveBest(val: number): void {
  try {
    window.localStorage.setItem(BEST_QUIZ_STORAGE_KEY, String(val));
  } catch {
    // ignore
  }
}

const sound = new SibiSound();
let bestScore = readBest();
bestPill.textContent = `Rekor: ${bestScore}`;

let mode: SibiGameMode = "learn";
let targetCode: SibiCode = "HALO";
let wordIndex = 0;
let wordCharIdx = 0;
let quizQueueIdx = 0;
let quizLeftSec: number = SIBI_CONFIG.quizDurationSec;
let score = 0;
let spelledLog = "";
let lockedFlash = 0;
let matchSinceMs: number | null = null;
let cooldownUntilMs = 0;
let lastLockCode: SibiCode | null = null;

let stream: MediaStream | null = null;
let vision: SibiVisionController | null = null;
let cameraActive = false;
let latestLandmarks: Landmark[] | null = null;
let lastHandsMs = -Infinity;
let rafId: number | null = null;
let lastFrameMs = performance.now();

const signButtons = new Map<SibiCode, HTMLButtonElement>();
for (const spec of SIBI_SIGNS) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `sign-btn${spec.code === targetCode ? " active" : ""}`;
  btn.textContent = spec.badge;
  btn.title = spec.title;
  btn.addEventListener("click", () => handleManualSelect(spec.code));
  signStrip.appendChild(btn);
  signButtons.set(spec.code, btn);
}

function syncActiveButton(): void {
  for (const [code, btn] of signButtons) {
    btn.classList.toggle("active", code === targetCode);
  }
}

function currentWord(): string {
  return SIBI_WORDS[wordIndex % SIBI_WORDS.length] ?? "BOLA";
}

function advanceSuccess(matchedCode: SibiCode): void {
  sound.playSignLock(score);
  lockedFlash = 1;
  lastLockCode = matchedCode;

  if (mode === "learn") {
    spelledLog += matchedCode.length === 1 ? matchedCode : ` ${matchedCode} `;
    const signTitle = SIBI_SIGN_MAP.get(matchedCode)?.title ?? matchedCode;
    sound.speakIndonesian(signTitle);
    toastEl.textContent = `Cocok! ${signTitle} berhasil diperagakan.`;
    return;
  }

  if (mode === "spell") {
    score += 10;
    wordCharIdx += 1;
    const word = currentWord();
    if (wordCharIdx >= word.length) {
      score += 25;
      sound.playWordComplete();
      sound.speakIndonesian(`Kata ${word.toLowerCase()} selesai`);
      wordIndex = (wordIndex + 1) % SIBI_WORDS.length;
      wordCharIdx = 0;
      toastEl.textContent = `Mantap! Kata ${word} selesai dieja (+25 bonus). Lanjut kata ${currentWord()}.`;
    } else {
      sound.speakIndonesian(matchedCode);
    }
    targetCode = (currentWord()[wordCharIdx] as SibiCode) || "A";
    syncActiveButton();
  } else {
    score += 15;
    sound.speakIndonesian(matchedCode);
    quizQueueIdx = (quizQueueIdx + 1) % SIBI_SIGNS.length;
    targetCode = SIBI_SIGNS[(quizQueueIdx * 5) % SIBI_SIGNS.length]?.code ?? "A";
    syncActiveButton();
    toastEl.textContent = `Tepat! Lanjut ke ${SIBI_SIGN_MAP.get(targetCode)?.title ?? targetCode}.`;
  }

  if (score > bestScore) {
    bestScore = score;
    bestPill.textContent = `Rekor: ${bestScore}`;
    saveBest(bestScore);
  }
}

function handleManualSelect(code: SibiCode): void {
  sound.unlock();
  if (mode === "learn") {
    targetCode = code;
    syncActiveButton();
    matchSinceMs = null;
    const info = SIBI_SIGN_MAP.get(code);
    if (info) sound.speakIndonesian(info.title);
    toastEl.textContent = `${info?.title}: ${info?.hint}`;
  } else if (code === targetCode) {
    advanceSuccess(code);
  } else {
    toastEl.textContent = `Target saat ini adalah ${SIBI_SIGN_MAP.get(targetCode)?.title} (coba klik atau peragakan ${targetCode}).`;
  }
}

modeSelect.addEventListener("change", () => {
  mode = modeSelect.value as SibiGameMode;
  score = 0;
  wordCharIdx = 0;
  quizLeftSec = SIBI_CONFIG.quizDurationSec;
  matchSinceMs = null;
  if (mode === "spell") {
    targetCode = (currentWord()[0] as SibiCode) || "B";
    toastEl.textContent = `Eja kata "${currentWord()}" satu per satu memakai kamera atau tombol abjad di bawah.`;
  } else if (mode === "quiz") {
    targetCode = SIBI_SIGNS[0]!.code;
    toastEl.textContent = "Kuis 60 detik dimulai! Selesaikan sebanyak mungkin isyarat SIBI.";
  } else {
    toastEl.textContent = "Mode Belajar: pilih abjad atau salam SIBI di bawah dan tirukan posenya.";
  }
  syncActiveButton();
});

lightSelect.addEventListener("change", () => {
  vision?.setLightMode(lightSelect.value as LightMode, videoEl);
});

sfxBtn.addEventListener("click", () => {
  sound.enabled = !sound.enabled;
  sfxBtn.classList.toggle("active", sound.enabled);
  sfxLabel.textContent = sound.enabled ? "Suara: Nyala" : "Suara: Bisu";
  if (sound.enabled) sound.unlock();
});

window.addEventListener("keydown", (ev) => {
  const key = ev.key.toUpperCase() as SibiCode;
  if (SIBI_SIGN_MAP.has(key)) handleManualSelect(key);
});

async function toggleCamera(): Promise<void> {
  if (cameraActive) {
    stopCamera(videoEl, stream);
    stream = null;
    cameraActive = false;
    latestLandmarks = null;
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
      vision = await SibiVisionController.create();
      vision.setLightMode(lightSelect.value as LightMode, videoEl);
    }
    stream = await startCamera(videoEl);
    cameraActive = true;
    videoEl.classList.add("active");
    cameraBtn.classList.add("secondary");
    cameraLabel.textContent = "Matikan Kamera";
    delegatePill.className = `pill ${vision.delegate === "GPU" ? "pill-gpu" : "pill-cpu"}`;
    delegatePill.textContent = `${vision.delegate} Aktif`;
    toastEl.textContent = "Kamera siap! Posisikan 1 tangan menghadap kamera lalu ikuti diagram jari.";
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
  const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;
  lockedFlash = Math.max(0, lockedFlash - dtSec * 2.2);

  if (mode === "quiz") {
    quizLeftSec = Math.max(0, quizLeftSec - dtSec);
    if (quizLeftSec === 0) {
      toastEl.textContent = `Waktu habis! Skor Kuis SIBI kamu: ${score}. Ubah mode atau pilih huruf untuk main lagi.`;
    }
  }

  let matchScore = 0;
  let holdProgress = 0;
  let detectedCode: SibiCode | null = null;

  if (cameraActive && vision) {
    const res = vision.detectFrame(videoEl);
    const badge = vision.lightEnhancer.getActiveBadge();
    delegatePill.textContent = `${vision.delegate} Aktif${badge ? ` · ${badge}` : ""}`;
    if (res) {
      if (res.landmarks[0]) {
        latestLandmarks = res.landmarks[0];
        lastHandsMs = nowMs;
      } else if (nowMs - lastHandsMs > 240) {
        latestLandmarks = null;
      }
    }
  }

  if (latestLandmarks) {
    const feat = extractHandPoseFeatures(latestLandmarks);
    const best = classifyBestSibiSign(latestLandmarks);
    if (feat && best) {
      detectedCode = best.bestCode;
      matchScore = scoreSibiSign(feat, targetCode);
      if (matchScore >= SIBI_CONFIG.matchThreshold && nowMs >= cooldownUntilMs && (mode !== "quiz" || quizLeftSec > 0)) {
        if (matchSinceMs === null) matchSinceMs = nowMs;
        holdProgress = Math.min(1, (nowMs - matchSinceMs) / SIBI_CONFIG.holdMs);
        if (holdProgress >= 1) {
          if (mode !== "learn" || lastLockCode !== targetCode) {
            advanceSuccess(targetCode);
          } else {
            toastEl.textContent = `Bagus! Sekarang coba pilih huruf lain di bawah untuk lanjut belajar.`;
          }
          matchSinceMs = null;
          cooldownUntilMs = nowMs + 700;
        }
      } else {
        matchSinceMs = null;
      }
    }
  } else {
    matchSinceMs = null;
  }

  for (const [code, btn] of signButtons) {
    btn.classList.toggle("matched", detectedCode === code && matchScore >= SIBI_CONFIG.matchThreshold);
  }

  const { width, height, dpr } = syncStageCanvas(canvasEl);
  canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderSibiScene(canvasCtx, width, height, videoEl, cameraActive, latestLandmarks, {
    targetSign: SIBI_SIGN_MAP.get(targetCode) ?? SIBI_SIGNS[0]!,
    matchScore,
    holdProgress,
    detectedCode,
    lockedFlash,
    quizLeftSec,
    mode,
    word: currentWord(),
    wordIndex: wordCharIdx,
    score,
    spelledLog,
  });

  rafId = window.requestAnimationFrame(tick);
}

const stageRecorder = bindStageRecorder({
  button: recordBtn,
  snapButton: document.getElementById("snap-btn") as HTMLButtonElement | null,
  filePrefix: "fingr-sibi",
  video: videoEl,
  layers: [canvasEl],
  isCameraActive: () => cameraActive,
  stageFit: "contain",
  videoOpacity: 0.86,
  unlockAudio: () => sound.unlock(),
  getAudioStream: () => sound.getRecordStream(),
  onStatus: (msg) => {
    toastEl.textContent = msg;
  },
});

rafId = window.requestAnimationFrame(tick);

function dispose(): void {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  rafId = null;
  stageRecorder.dispose();
  stopCamera(videoEl, stream);
  stream = null;
  vision?.close();
  vision = null;
  sound.dispose();
}

window.addEventListener("beforeunload", dispose);
import.meta.hot?.dispose(dispose);
