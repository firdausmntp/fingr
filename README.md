<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/fingr-logo-white.svg" />
    <img src="./assets/fingr-logo.svg" alt="fingr" height="68" />
  </picture>
</p>

<p align="center">
  <strong>Studio eksperimen tujuh game gerak kamera dan papan ketik di peramban berbasis MediaPipe Tasks Vision, WebAssembly, dan Web Audio API.</strong><br />
  <sub>Created by <b>Firdaus Satrio Utomo</b></sub>
</p>

---

## Apa Itu `fingr`?

**`fingr`** adalah studio permainan interaktif di peramban yang mengubah webcam biasa menjadi konsol kendali gerak tanpa instalasi aplikasi tambahan dan tanpa akun. Seluruh pemrosesan visi komputer berjalan lokal di memori tab peramban menggunakan WebAssembly dan WebGL sehingga rekaman kamera tidak pernah dikirim ke peladen luar.

Setiap kabinet permainan dirancang dengan **input ganda (*dual-input*)**:
- **Mode Kamera Langsung**: Melacak titik sendi tangan, siluet tubuh, maupun ekspresi wajah secara *real-time* lengkap dengan **Penguat Cahaya Kamera (`Auto / Terang / Malam / Normal`)** untuk membantu pelacakan di ruangan redup atau posisi membelakangi cahaya (*backlit*).
- **Mode Tetikus, Sentuh, & Papan Ketik**: Seluruh mesin langsung aktif dan dapat dimainkan penuh sejak halaman dibuka bahkan sebelum izin kamera dinyalakan.
- **Musik Latar & Iringan Prosedural**: Sintetis Web Audio tanpa berkas eksternal menyertakan BGM dinamis per kabinet di portal, kontrol pemutar lagu **SoundCloud DJ Embed** (bawaan *DJ Kau Goreskan Luka Hati* dan mendukung tempel tautan SoundCloud apa pun), pemutar **File MP3 Lokal**, serta cadangan synth internal di **Hand FX** (`Takkan Ingat`, `Aku Dah Lupa`, `Auto Efek`, `Club EDM`, `Kawaii Pop`, `Synthwave`, `Lo-Fi Chill`), *backing groove* dan **Loop Beat** interaktif di **Finger Drum Pad**, *backing beat* di **Air Synth**, BGM permainan aktif, serta pelafalan suara Bahasa Indonesia (`SpeechSynthesis`) di **Isyarat SIBI**.
- **Perekaman Video & Audio Langsung**: Semua 7 kabinet menyediakan tombol **Rekam** (serta pintasan keyboard **`R`** bebas tangan) untuk merekam video kamera/efek/kanvas HD dan audio Web Audio sekaligus ke berkas `.mp4` atau `.webm`, dilengkapi tangkapan foto layar **Foto** / **Simpan PNG** (`.png`) langsung dari peramban tanpa aplikasi tambahan.

---

## Tujuh Mesin Permainan Aktif

| No | Mesin | Folder | Model MediaPipe | Mekanik Utama & Kendali Alternatif |
| :- | :---- | :----- | :-------------- | :--------------------------------- |
| **01** | **Hand FX Studio** | [`hand-fx/`](./hand-fx/) | `HandLandmarker` + `ImageSegmenter` | Efek panggung kamera: gestur *Love* 1/2 tangan (hati kawaii), jempol bawah (hujan petir), *Metal* (disko laser di belakang siluet), telapak terbuka (*Api Aura*), dan *Peace* (*Konfeti*), dilengkapi `Power 2x`, klik ledakan, SFX, dan unduhan PNG. |
| **02** | **Finger Drum Pad** | [`finger-drum-pad/`](./finger-drum-pad/) | `HandLandmarker` | Enam pad perkusi udara virtual dengan sintetis drum Web Audio latensi rendah yang mendeteksi kecepatan turun ujung jari (`dy/dt` + *hysteresis*), mode 2 atau 4 stik, *backing groove*, **Loop Beat** (rekam & *overdub* ritme langsung), tombol `D`, `F`, `L`, `J`, `Space`, dan `K`, serta rekam video + audio. |
| **03** | **Blink Flappy** | [`blink-flappy/`](./blink-flappy/) | `FaceLandmarker` (*Blendshapes*) | Gim terbang melewati rintangan pipa memakai kedipan mata, bukaan mulut, atau angkat alis dengan meteran kalibrasi ambang ekspresi secara langsung, pratinjau PiP, serta kendali klik atau `Space`. |
| **04** | **Pinch Canvas** | [`pinch-canvas/`](./pinch-canvas/) | `HandLandmarker` | Kanvas lukis cahaya bebas sentuh melalui cubitan ibu jari dan telunjuk (`#4` dan `#8`) dalam mode simetri `Mandala 6x`, `Kaleidoskop 12x`, `Mirror 2x`, atau `Normal`, empat gaya kuas (`Neon`, `Pelangi`, `Bintang`, `Hapus`), ganti warna lewat tahan gestur 2 jari (*Peace*), `Undo`, suara harmonik, dan ekspor PNG. |
| **05** | **Hand Blade** | [`hand-ninja/`](./hand-ninja/) | `HandLandmarker` | Arena tebasan target neon dua tangan berbasis kecepatan ayunan jari telunjuk (`#8`) dengan bola `MULAI` interaktif, kerangka jari neon, kombo multi-tebasan, ranjau berduri, dan tiga mode permainan (`Arcade`, `Zen 60d`, `Frenzy`) maupun geseran tetikus/layar sentuh. |
| **06** | **Isyarat SIBI** | [`sibi-alphabet/`](./sibi-alphabet/) | `HandLandmarker` | Latihan Bahasa Isyarat Indonesia (SIBI) mencakup 16 huruf dan salam satu tangan lengkap dengan diagram jari visual, meteran akurasi real-time, mode `Belajar Abjad`, `Eja Kata SIBI`, dan `Kuis 60d` maupun klik tombol/keyboard. |
| **07** | **Air Synth** | [`air-theremin/`](./air-theremin/) | `HandLandmarker` (`numHands: 2`) | Synthesizer musik Web Audio berbasis posisi tangan: sumbu horizontal mengatur nada skala (`Pentatonik`, `Synthwave`, `Mayor`, `Theremin Bebas`), sumbu vertikal mengatur filter & volume, kepalan tangan membisukan nada, dan osiloskop neon real-time. |

Katalog ide eksperimen lanjutan terdokumentasi di [`IDE.md`](./IDE.md).

---

## Arsitektur & Standar Rekayasa

- **Stack Utama**: **Bun** (workspaces, package manager, & test runner) + **Vite 8** + **Vanilla TypeScript** (`strict: true`, `noUncheckedIndexedAccess: true`) + **`@mediapipe/tasks-vision` (`1.3.0`)**.
- **Isolasi Subproyek Mandiri**: Setiap folder permainan memiliki `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, dan `src/` sendiri sehingga hanya memuat model visi yang benar-benar dipakai halaman tersebut.
- **Invarian MediaPipe & Kamera**:
  - Paritas eksak versi paket `@mediapipe/tasks-vision` dan berkas `vision_wasm_*` yang diverifikasi otomatis lewat pengujian unit.
  - Inferensi `runningMode: "VIDEO"` dengan penjaga kesiapan frame video dan *monotonic timestamp* (`performance.now()`).
  - Inisialisasi `delegate: "GPU"` terlebih dahulu dengan *fallback* otomatis satu kali ke `delegate: "CPU"` beserta indikator status aktif pada bar kabinet.
  - Proyeksi koordinat *normalized* `[0, 1]` ke piksel kanvas memperhitungkan `devicePixelRatio` (HiDPI), rasio `cover`/`contain`, serta disiplin satu titik *selfie mirror*.
  - Pemisahan matematika murni (*One-Euro Filter*, geometri tebasan, histeresis cubitan/ekspresi, dan perhitungan luminansi BT.709) dari DOM agar teruji cepat dengan `bun test`.
  - Pembersihan sumber daya (`cancelAnimationFrame`, penghentian `MediaStreamTrack`, `MPMask.close()`, dan `.close()` pada *task* MediaPipe) saat halaman ditutup maupun HMR.

---

## Struktur Direktori

```text
fingr/
|-- index.html                 # Halaman utama studio (monitor CRT interaktif + 7 kabinet)
|-- portal/                    # Skrip simulasi attract mode dan stylesheet portal utama
|-- assets/                    # Logo resmi fingr, ikon SVG/PNG, dan font WOFF2 mandiri
|-- hand-fx/                   # 01 - Hand FX Studio (HandLandmarker + ImageSegmenter)
|-- finger-drum-pad/           # 02 - Finger Drum Pad (HandLandmarker + Web Audio Synth)
|-- blink-flappy/              # 03 - Blink Flappy (FaceLandmarker Blendshapes)
|-- pinch-canvas/              # 04 - Pinch Canvas (HandLandmarker Mandala & Kaleidoscope)
|-- hand-ninja/                # 05 - Hand Blade (HandLandmarker Velocity Slicer)
|-- sibi-alphabet/             # 06 - Isyarat SIBI (HandLandmarker Sign Language Trainer)
|-- air-theremin/              # 07 - Air Synth (Dual-Hand Web Audio Synthesizer)
|-- scripts/build-pages.ts     # Perakit bundel statis ./dist untuk GitHub Pages + cache hash
|-- .github/workflows/         # CI/CD otomatis test, typecheck, build, dan deploy GitHub Pages
|-- IDE.md                     # Peta jalan eksperimen MediaPipe berikutnya
`-- AGENTS.md                  # Panduan arsitektur dan standar rekayasa workspace
```

---

## Menjalankan secara Lokal

### Prasyarat

- [**Bun**](https://bun.sh/) versi `1.3+` (direkomendasikan `1.4+`)
- Peramban modern dengan dukungan WebAssembly, WebGL2, dan `MediaDevices.getUserMedia` (akses kamera memerlukan konteks aman `http://localhost` atau `https://`)

### Instalasi & Perintah Cepat

```bash
# 1. Pasang seluruh dependensi workspace
bun install

# 2. Jalankan salah satu game dalam mode pengembangan (Vite HMR)
bun run dev:fx       # Hand FX Studio
bun run dev:drum     # Finger Drum Pad
bun run dev:flappy   # Blink Flappy
bun run dev:canvas   # Pinch Canvas
bun run dev:ninja    # Hand Blade
bun run dev:sibi     # Isyarat SIBI
bun run dev:synth    # Air Synth

# 3. Jalankan seluruh pengujian unit matematika murni di 7 game
bun run test

# 4. Jalankan pemeriksaan tipe TypeScript ketat di seluruh subproyek
bun run typecheck

# 5. Rakit bundel lengkap studio + 7 game ke ./dist
bun run build:pages

# 6. Pratinjau bundel penuh layaknya produksi di http://localhost:4173/
bun run --cwd hand-fx preview --outDir ../dist --port 4173 --host localhost
```

---

## Deployment ke GitHub Pages

Repositori ini sudah dilengkapi workflow GitHub Actions di [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) yang otomatis menjalankan `bun install`, `bun run test`, `bun run typecheck`, dan `bun run build:pages` setiap kali terjadi *push* ke branch `main`.

Untuk mengaktifkan publikasi di GitHub:
1. Buka repositori di GitHub lalu masuk ke **Settings > Pages**.
2. Pada bagian **Build and deployment > Source**, pilih **GitHub Actions**.
3. Setiap pembaruan pada `main` akan langsung menerbitkan portal utama beserta kelima subfolder permainan menggunakan *relative base path* (`base: "./"`).

---

## Kredit

Dirancang dan dikembangkan oleh **Firdaus Satrio Utomo**.
