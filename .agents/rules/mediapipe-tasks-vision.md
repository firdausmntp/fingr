---
trigger: model_decision
description: Gunakan saat mengimplementasikan, mengonfigurasi, atau men-debug @mediapipe/tasks-vision di browser (HandLandmarker, GestureRecognizer, FaceLandmarker, PoseLandmarker, ImageSegmenter, InteractiveSegmenter, ObjectDetector), pemuatan aset WASM dan model .task, fallback delegate GPU/CPU, atau loop inferensi frame video.
---

# MediaPipe Tasks Vision Rules (`@mediapipe/tasks-vision`)

## 1. Pemilihan Task API & Metode `VIDEO`

Gunakan `@mediapipe/tasks-vision` dengan `runningMode: "VIDEO"` untuk input kamera real-time. Jangan gunakan paket legacy `@mediapipe/hands`, `@mediapipe/face_mesh`, `@mediapipe/pose`, `@mediapipe/camera_utils`, atau `@mediapipe/drawing_utils`.

| Task Class | Metode Frame Video | Catatan Output Utama |
| :--- | :--- | :--- |
| `HandLandmarker` | `detectForVideo(video, ts)` | `landmarks` (normalized `[0..1]`), `worldLandmarks` (meter, pusat tangan), `handedness` |
| `GestureRecognizer` | `recognizeForVideo(video, ts)` | `gestures` (label + score), `landmarks`, `worldLandmarks`, `handedness` |
| `FaceLandmarker` | `detectForVideo(video, ts)` | `faceLandmarks`, opsional `faceBlendshapes`, `facialTransformationMatrixes` |
| `PoseLandmarker` | `detectForVideo(video, ts)` | `landmarks`, `worldLandmarks` (meter, pusat pinggul), opsional `segmentationMasks` |
| `ImageSegmenter` | `segmentForVideo(video, ts, cb?)` | `categoryMask` / `confidenceMasks` (`MPMask` — wajib `.close()` tiap frame) |
| `ObjectDetector` | `detectForVideo(video, ts)` | `detections` dengan `boundingBox` & `categories` |

Catatan koordinat landmark:
- `landmarks` memakai koordinat normalized relatif terhadap frame input (`x, y` di `[0, 1]`, `z` kedalaman relatif).
- `worldLandmarks` memakai skala dunia nyata (meter) dengan titik origin di pusat objek (mis. pergelangan tangan / pinggul); cocok untuk menghitung sudut 3D atau rasio jarak yang bebas distorsi perspektif kamera.

## 2. Resolusi WASM Tanpa Mismatch ABI

JS wrapper `@mediapipe/tasks-vision` dan file biner `vision_wasm_*` harus berasal dari **versi paket yang persis sama** agar tidak terjadi crash ABI atau error inisialisasi graph.

- **Opsi A (Direkomendasikan — Lokal / Offline-ready)**: Salin `node_modules/@mediapipe/tasks-vision/wasm` ke `public/wasm` (atau sajikan sebagai static asset Vite) lalu muat melalui `FilesetResolver.forVisionTasks("/wasm")`.
- **Opsi B (CDN Terkunci Versi)**: Kunci versi eksak di `src/config.ts`, misalnya:
  ```ts
  export const MEDIAPIPE_VERSION = "0.10.18"; // harus sama persis dengan package.json
  export const WASM_BASE_URL =
    `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
  ```
  Dilarang keras memakai `@latest` pada URL CDN.
- **Konfigurasi Vite**: Tambahkan pengecualian pre-bundling di `vite.config.ts` agar resolusi loader WASM internal tidak rusak oleh esbuild:
  ```ts
  optimizeDeps: {
    exclude: ["@mediapipe/tasks-vision"],
  }
  ```
- Seluruh URL/path model `.task`, versi WASM, dan konfigurasi threshold harus berada di `src/config.ts`.

## 3. Inisialisasi dengan Fallback Delegate (`GPU` -> `CPU`)

Selalu coba `delegate: "GPU"` terlebih dahulu, lalu fallback otomatis satu kali ke `delegate: "CPU"` apabila device/browser gagal membuat konteks WebGL2 atau delegate GPU:

```ts
export type ActiveDelegate = "GPU" | "CPU";

export async function createWithDelegateFallback<T>(
  factory: (delegate: ActiveDelegate) => Promise<T>,
): Promise<{ instance: T; delegate: ActiveDelegate }> {
  try {
    return { instance: await factory("GPU"), delegate: "GPU" };
  } catch (gpuError) {
    console.warn("MediaPipe GPU delegate gagal, fallback ke CPU:", gpuError);
    return { instance: await factory("CPU"), delegate: "CPU" };
  }
}
```

Selalu laporkan delegate yang aktif ke UI/status debug agar perbedaan performa atau bug shader WebGL mudah didiagnosa.

## 4. Loop Inferensi & Guard Monotonic Timestamp

MediaPipe CalculatorGraph melempar runtime error jika menerima frame dengan dimensi `0` atau `timestampMs` yang sama/mundur dibanding pemanggilan sebelumnya.

Wajib terapkan seluruh guard berikut sebelum memanggil `detectForVideo` / `recognizeForVideo` / `segmentForVideo`:

```ts
if (
  video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
  video.videoWidth === 0 ||
  video.videoHeight === 0 ||
  video.currentTime === lastVideoTime
) {
  return;
}

lastVideoTime = video.currentTime;
const now = performance.now();
const timestampMs = now > lastTimestampMs ? now : lastTimestampMs + 0.001;
lastTimestampMs = timestampMs;
```

Jangan memanggil inferensi sinkron pada frame duplikat saat kamera hanya berjalan pada 30 FPS sementara `requestAnimationFrame` berjalan pada 60–120 Hz.

## 5. Manajemen Memori WASM, Tekstur WebGL, & Vite HMR

- **Teardown eksplisit**: Bungkus instance task dalam objek controller yang memiliki metode `dispose()` untuk menghentikan `requestAnimationFrame` dan memanggil `task.close()`.
- **Vite HMR**: Wajib daftarkan cleanup pada `import.meta.hot?.dispose(...)` agar reload kode selama development tidak menumpuk worker WASM dan konteks WebGL yatim.
- **Mask Segmentation (`MPMask`)**: Pada `ImageSegmenter` atau `PoseLandmarker` dengan `outputSegmentationMasks: true`, segera panggil `mask.close()` setelah data mask selesai disalin atau dirender pada frame tersebut. Membiarkan `MPMask` tidak ditutup akan menyebabkan kebocoran tekstur WebGL dan WASM heap OOM dalam beberapa detik pada 60 FPS.
