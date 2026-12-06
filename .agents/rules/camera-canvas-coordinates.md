---
trigger: model_decision
description: Gunakan saat menangani webcam getUserMedia, elemen HTMLVideoElement dan HTMLCanvasElement, scaling HiDPI devicePixelRatio, pemetaan koordinat normalized MediaPipe ke layar (object-fit cover atau contain), mirroring selfie dan label handedness, serta filter smoothing landmark (One-Euro Filter atau EMA).
---

# Camera, Canvas & Coordinates Rules

## 1. Lifecycle Kamera (`getUserMedia`)

- Gunakan atribut HTML `<video autoplay playsinline muted></video>` agar browser tidak memblokir autoplay atau membuka player fullscreen di mobile.
- Minta stream dengan constraint terstruktur dan tunggu hingga frame pertama siap:
  ```ts
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: config.cameraWidth },
      height: { ideal: config.cameraHeight },
      facingMode: "user",
    },
    audio: false,
  });
  video.srcObject = stream;
  await new Promise<void>((resolve) => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      resolve();
      return;
    }
    video.addEventListener("loadeddata", () => resolve(), { once: true });
  });
  await video.play();
  ```
- Tangani error kamera secara eksplisit di UI:
  - `NotAllowedError` -> izin kamera ditolak user.
  - `NotFoundError` -> perangkat kamera tidak ditemukan.
  - `NotReadableError` -> kamera sedang dipakai aplikasi lain atau gagal diakses driver.
  - `!window.isSecureContext` -> `navigator.mediaDevices` diblokir di luar `https:` atau `localhost`/`127.0.0.1`.
- Saat berhenti atau unmount/HMR, matikan seluruh track dan lepas `srcObject`:
  ```ts
  for (const track of stream.getTracks()) {
    track.stop();
  }
  video.srcObject = null;
  ```

## 2. HiDPI Canvas & Sinkronisasi Ukuran

- Pisahkan ukuran tampilan CSS dan ukuran backing pixel buffer:
  ```ts
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const targetWidth = Math.max(1, Math.round(rect.width * dpr));
  const targetHeight = Math.max(1, Math.round(rect.height * dpr));

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }
  ```
- Untuk Canvas 2D, panggil `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` di awal render agar seluruh gambar memakai satuan CSS pixel yang tajam di layar Retina/HiDPI.
- Untuk WebGL2, panggil `gl.viewport(0, 0, canvas.width, canvas.height)` setiap ukuran backing buffer berubah, serta tangani event `webglcontextlost` / `webglcontextrestored`.

## 3. Pemetaan Koordinat Normalized ke Viewport (`cover` vs `contain`)

Koordinat landmark MediaPipe bernilai normalized `[0, 1]` relatif terhadap dimensi mentah frame video (`videoWidth` x `videoHeight`), dengan `(0, 0)` di kiri-atas dan `(1, 1)` di kanan-bawah.

**Jangan pernah** mengalikan `landmark.x * viewportWidth` secara langsung apabila rasio aspek `<video>` berbeda dengan viewport. Hitung skala dan offset berdasarkan mode render (`cover` atau `contain`) dalam fungsi TypeScript murni di `src/math/`:

```ts
export type FitMode = "cover" | "contain";

export interface ViewportRect {
  videoWidth: number;
  videoHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  fit: FitMode;
  mirrored: boolean;
}

export function projectNormalizedPoint(
  nx: number,
  ny: number,
  rect: ViewportRect,
): { x: number; y: number } {
  const mx = rect.mirrored ? 1 - nx : nx;
  const scale =
    rect.fit === "cover"
      ? Math.max(rect.viewportWidth / rect.videoWidth, rect.viewportHeight / rect.videoHeight)
      : Math.min(rect.viewportWidth / rect.videoWidth, rect.viewportHeight / rect.videoHeight);

  const drawnWidth = rect.videoWidth * scale;
  const drawnHeight = rect.videoHeight * scale;
  const offsetX = (rect.viewportWidth - drawnWidth) * 0.5;
  const offsetY = (rect.viewportHeight - drawnHeight) * 0.5;

  return {
    x: offsetX + mx * drawnWidth,
    y: offsetY + ny * drawnHeight,
  };
}
```

Validasi input (`rect.videoWidth > 0`, `rect.videoHeight > 0`, `Number.isFinite(nx)`, `Number.isFinite(ny)`) sebelum memakai titik hasil proyeksi.

## 4. Disiplin Selfie Mirror & `handedness`

- **Single Mirror Point**: Jika video selfie ditampilkan cermin (`transform: scaleX(-1)` pada `<video>` atau saat menggambar video frame ke canvas), biarkan elemen overlay `<canvas>` tidak di-flip CSS dan lakukan mirroring koordinat **satu kali saja** lewat `mirrored: true` pada `projectNormalizedPoint` (`1 - nx`). Ini menjaga teks, label, dan HUD di atas canvas tetap terbaca normal tanpa terbalik.
- **Konvensi `handedness`**: MediaPipe mengembalikan label `Left`/`Right` berdasarkan asumsi frame input mentah (sebelum mirror visual). Dokumentasikan dengan jelas pada tiap eksperimen apakah label yang ditampilkan mengikuti perspektif anatomi tangan pengguna pada kamera selfie atau label mentah model.

## 5. Temporal Smoothing & Kehilangan Tracking

- Gunakan **One-Euro Filter** (memperkecil jitter saat gerakan lambat sambil tetap responsif saat gerakan cepat) atau **EMA (Exponential Moving Average)** sebagai kelas/fungsi murni di `src/math/` agar dapat diuji unit dengan `bun test`.
- Wajib reset state filter ketika:
  - Tangan/objek hilang melebihi timeout singkat (misalnya `150–250 ms`, dicatat di `src/config.ts` dengan tanda kalibrasi).
  - Indeks/identitas tangan berubah atau jumlah tangan berbalik sehingga mencegah interpolasi silang antar tangan kiri dan kanan.
- Tolak atau abaikan hasil koordinat jika mengandung `NaN` atau `!Number.isFinite(...)`.
