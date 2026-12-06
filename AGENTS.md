# AGENTS.md — Workspace `fingr` (MediaPipe on Browser)

## 1. Gambaran Proyek & Konteks Platform

`fingr` adalah workspace berisi kumpulan eksperimen interaktif **MediaPipe di Browser** berbasis **Bun + Vite + Vanilla TypeScript** menggunakan HTML5 `<video>`, `<canvas>` 2D, WebGL2 / WebGPU, dan WebAssembly.

- Seluruh pekerjaan di dalam `fingr/` menargetkan **runtime browser web modern** (ES2022+, DOM, `MediaDevices`, WebGL2/WebGPU), bukan aplikasi desktop native C++/MSVC kecuali diminta secara eksplisit pada subfolder tertentu.
- Gunakan **Bahasa Indonesia** saat menjawab user (kecuali user menulis dalam bahasa lain). Kode, identifier teknis, path file, dan log tetap ditulis apa adanya.

## 2. Arsitektur Multi-Folder (Satu Folder = Satu Eksperimen)

Setiap subfolder langsung di bawah `fingr/` (misalnya `hand-cursor/`, `pinch-canvas/`, `gesture-lab/`, `face-mesh/`, `pose-tracker/`, `segmenter-fx/`) merupakan subproject eksperimen yang berdiri sendiri dengan task MediaPipe, visualisasi, atau mekanik interaksi yang berbeda.

### Aturan Isolasi Subfolder

- Saat user meminta membuat atau mengubah eksperimen tertentu, **hanya sentuh subfolder yang dimaksud**. Jangan memodifikasi subfolder lain dan jangan membuat folder `shared/` lintas proyek kecuali diminta eksplisit.
- Secara default tiap subfolder bersifat **self-contained** (memiliki `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, dan `src/` sendiri) sehingga dapat langsung dijalankan dengan `cd <nama-folder> && bun install && bun run dev`.
- Jika di kemudian hari user menambahkan `package.json` di root dengan Bun `"workspaces"`, ikuti konfigurasi workspace tersebut tanpa merusak skrip lokal per folder.
- Tiap subfolder boleh memiliki `<nama-folder>/AGENTS.md` opsional untuk mendokumentasikan aturan khusus atau catatan kalibrasi eksperimen tersebut, tanpa menduplikasi isi `AGENTS.md` root ini.

## 3. Stack & Perintah Standar

- **Package Manager & Test Runner**: **Bun**
  - Instalasi dependency: `bun install`
  - Dev server: `bun run dev`
  - Typecheck: `bun x tsc --noEmit` (atau `bun run typecheck`)
  - Unit test pure logic: `bun test`
  - Production build & preview: `bun run build` dan `bun run preview`
- **Bundler & Bahasa**: **Vite** + **Vanilla TypeScript** (`strict: true`, `noUncheckedIndexedAccess: true`). Jangan menambahkan React, UI library, atau CSS framework tambahan kecuali diminta eksplisit.
- **Vision SDK**: **`@mediapipe/tasks-vision`**. **Dilarang keras** memakai paket lawas yang sudah deprecated (`@mediapipe/hands`, `@mediapipe/face_mesh`, `@mediapipe/pose`, `@mediapipe/camera_utils`, `@mediapipe/drawing_utils`) kecuali user memintanya secara eksplisit.

## 4. Invarian Engineering Wajib

1. **WASM & Model Parity**: Versi aset WASM (`vision_wasm_*`) harus sama persis dengan versi `@mediapipe/tasks-vision` yang terinstal (sajikan secara lokal dari `node_modules/@mediapipe/tasks-vision/wasm` ke `public/wasm` atau kunci versi eksak di URL CDN; dilarang memakai tag `@latest`). Kumpulkan seluruh path/URL model `.task`, versi WASM, resolusi kamera, dan threshold di satu file `src/config.ts`. Tandai nilai sensitivitas atau threshold gesture yang belum diuji di kamera live sebagai `uncalibrated`.
2. **Mode Video & Monotonic Timestamp**: Untuk kamera live selalu gunakan `runningMode: "VIDEO"`. Hanya panggil inferensi (`detectForVideo`, `recognizeForVideo`, `segmentForVideo`) bila `video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA`, `video.videoWidth > 0`, dan `video.currentTime !== lastVideoTime`, dengan `timestampMs` yang strictly monotonic increasing (`performance.now()`).
3. **Delegate GPU + Fallback CPU**: Inisialisasi task MediaPipe dengan `delegate: "GPU"` terlebih dahulu, lalu fallback otomatis satu kali ke `delegate: "CPU"` bila pembuatan konteks GPU gagal, dan tampilkan status delegate aktif pada UI/debug overlay.
4. **Koordinat, Aspek Rasio, & Mirroring**: Proyeksi koordinat normalized `[0, 1]` ke piksel canvas wajib memperhitungkan `devicePixelRatio` serta mode crop/letterbox (`object-fit: cover` vs `contain`). Pilih satu titik mirroring saja (di proyeksi matematika ATAU transformasi visual); jangan pernah melakukan double-mirror.
5. **Pemisahan Pure Math & Smoothing**: Logika klasifikasi gesture, geometri jarak/sudut, proyeksi koordinat, dan filter peredam jitter (One-Euro Filter / EMA) wajib ditulis sebagai fungsi atau kelas TypeScript murni tanpa ketergantungan DOM agar dapat diuji terisolasi dengan `bun test`.
6. **Cleanup & HMR**: Hentikan `requestAnimationFrame`, matikan seluruh `MediaStreamTrack` kamera, tutup mask WebGL per-frame (`MPMask.close()`), dan panggil `.close()` pada instance task MediaPipe saat teardown maupun `import.meta.hot?.dispose`.
7. **Batas Ukuran File (`<= 350` Baris)**: Setiap file sumber (`*.ts`, `*.js`, `*.css`, `*.html`) dan `AGENTS.md` wajib **maksimal 350 baris**. Pecah modul sesuai tanggung jawab (`src/render/`, `src/fx/`, `src/audio/`, `src/math/`, atau aset portal terpisah) bila ukuran file mendekati batas.

## 5. Aturan Kontekstual Detail (`.agents/rules/`)

Muat aturan spesifik berikut sesuai jenis pekerjaan yang sedang dikerjakan:

- [MediaPipe Tasks Vision Rules](.agents/rules/mediapipe-tasks-vision.md) — pemilihan API `VIDEO`, resolusi aset WASM/model `.task`, fallback delegate `GPU`/`CPU`, guard monotonic timestamp, serta cleanup memori WebGL/WASM.
- [Camera, Canvas & Coordinates Rules](.agents/rules/camera-canvas-coordinates.md) — lifecycle `getUserMedia`, error izin kamera, backing buffer HiDPI (`devicePixelRatio`), proyeksi `cover`/`contain`, disiplin selfie mirror & `handedness`, serta smoothing temporal.
- [Subproject Template Rules](.agents/rules/subproject-template.md) — struktur folder standar, template `package.json`, `tsconfig.json`, `vite.config.ts`, dan checklist selesai untuk subfolder eksperimen baru.

## 6. Standar Verifikasi & Pelaporan Jujur

- Setiap perubahan kode di subfolder wajib diverifikasi minimal dengan `bun x tsc --noEmit`, `bun run build`, dan `bun test` untuk modul matematika murni.
- Laporkan secara terpisah dan jujur hasil kompilasi/typecheck, unit test terisolasi, tes browser headless (jika ada), dan pengujian kamera nyata di browser. Jangan pernah mengklaim tracking, gesture threshold, atau latency berjalan baik di kamera nyata jika tidak diobservasi langsung di browser dengan input video sebenarnya.
