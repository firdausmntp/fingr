<div align="center">
  <a href="https://firdausmntp.github.io/fingr/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./assets/fingr-logo-white.svg" />
      <img src="./assets/fingr-logo.svg" alt="fingr Studio Logo" height="72" />
    </picture>
  </a>

  <h3>Studio Visi Komputer, Gestur Jari, Efek Anime, &amp; Audio Prosedural di Peramban</h3>

  <p>
    Sembilan mesin permainan dan eksperimen interaktif berbasis <strong>MediaPipe Tasks Vision</strong>, <strong>WebAssembly</strong>, dan <strong>Web Audio API</strong> yang berjalan 100% lokal di perangkat Anda.
  </p>

  <p>
    <a href="https://github.com/firdausmntp/fingr/actions/workflows/deploy-pages.yml"><img src="https://github.com/firdausmntp/fingr/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy GitHub Pages" /></a>
    <a href="https://firdausmntp.github.io/fingr/"><img src="https://img.shields.io/badge/Live_Studio-firdausmntp.github.io-ff5a1f?style=flat-square" alt="Live Studio" /></a>
    <img src="https://img.shields.io/badge/Bun-Workspaces-fbf0df?style=flat-square&logo=bun&logoColor=141414" alt="Bun Workspaces" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript Strict" />
    <img src="https://img.shields.io/badge/Vite-8.4-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/MediaPipe-Tasks_Vision_1.3.0-0097a7?style=flat-square" alt="MediaPipe Tasks Vision 1.3.0" />
    <img src="https://img.shields.io/badge/Privacy-100%25_On--Device_WASM-22c55e?style=flat-square" alt="100% On-Device WASM" />
  </p>

  <p>
    <sub>Dikembangkan oleh <b>Firdaus Satrio Utomo</b></sub>
  </p>

  <p>
    <a href="#ringkasan-eksekutif">Ringkasan</a> ·
    <a href="#sembilan-mesin-interaktif">9 Mesin Interaktif</a> ·
    <a href="#detail-mode-jutsu--anime">Detail Mode Jutsu &amp; Anime</a> ·
    <a href="#arsitektur-pipeline">Arsitektur Pipeline</a> ·
    <a href="#kontrol--rekaman-1080p">Kontrol &amp; Rekaman 1080p</a> ·
    <a href="#mulai-cepat">Mulai Cepat</a> ·
    <a href="#sitasi--referensi">Sitasi &amp; Referensi</a>
  </p>
</div>

---

## Ringkasan Eksekutif

**`fingr`** adalah studio konsol gerak di peramban yang mengubah webcam standar menjadi instrumen visual, efek panggung, alat bantu bahasa isyarat SIBI, hingga synthesizer tanpa instalasi aplikasi maupun proses backend eksternal. Setiap kabinet dibangun di atas satu *monorepo* **Bun + Vite + Vanilla TypeScript** dengan modul matematika murni yang terisolasi agar mudah diuji, cepat dimuat, dan aman dari pengiriman data kamera keluar perangkat.

| Pilar Utama | Kapabilitas Teknis |
| :--- | :--- |
| **Privasi Lokal 100%** | Inferensi `HandLandmarker`, `FaceLandmarker`, dan `ImageSegmenter` berjalan penuh di tab melalui WebAssembly & WebGL2 (`GPU -> CPU fallback`); frame video tidak pernah meninggalkan perangkat. |
| **Arsitektur Input Ganda** | Seluruh **9 kabinet** langsung aktif via tetikus, sentuh, dan papan ketik sejak halaman dibuka, sekaligus berpindah mulus ke pelacakan kamera saat webcam dinyalakan. |
| **Penguat Cahaya Adaptif** | Evaluasi luminansi real-time berbasis bobot standar **ITU-R BT.709** (`Auto / Terang / Malam / Normal`) untuk mencerahkan webcam dan meningkatkan akurasi deteksi di ruangan redup. |
| **Perekam Full HD 1080p + Audio** | Rekaman video + audio Web Audio / SoundCloud / MP3 langsung di browser pada resolusi penuh **1920x1080** (lanskap) atau **1080x1920** (potret) dengan prioritas MP4 AAC (`avc1.42E01E,mp4a.40.2`) & WebM Opus. |

---

## Sembilan Mesin Interaktif

| No | Mesin | Folder | Model Visi | Mekanik Utama &amp; Kendali Alternatif |
| :-: | :--- | :--- | :--- | :--- |
| **01** | **Hand FX Studio** | [`hand-fx/`](./hand-fx/) | `HandLandmarker` + `ImageSegmenter` | **10 efek panggung + Auto Gestur**: `Rasengan` (`Odama 2x`), `Chidori`, `Kage Bunshin` klon tersegmentasi, `Kamehameha`, `Portal` Mandala, *Love* 1/2 tangan, Hujan Petir, Disko Laser di belakang siluet, Api Aura, & Konfeti + SoundCloud DJ / MP3 / Synth. |
| **02** | **Finger Drum Pad** | [`finger-drum-pad/`](./finger-drum-pad/) | `HandLandmarker` | Enam pad perkusi udara Web Audio yang mendeteksi kecepatan turun ujung jari (`dy/dt` + *hysteresis*), mode 2 atau 4 stik, *backing groove* (`Funk 108`, `Hip-Hop 92`, `Techno 126`, Metronom), **Loop Beat** overdub, & keyboard `D F L J Space K`. |
| **03** | **Blink Flappy** | [`blink-flappy/`](./blink-flappy/) | `FaceLandmarker` (*Blendshapes*) | Gim arkade klasik yang merespons kedipan mata, bukaan mulut, atau angkat alis dengan meteran ambang kalibrasi langsung, jendela PiP kamera, rekam Full HD *contain* tanpa tepi mati, & kendali klik / `Space`. |
| **04** | **Pinch Canvas** | [`pinch-canvas/`](./pinch-canvas/) | `HandLandmarker` | Kanvas lukis cahaya bebas sentuh melalui cubitan ibu jari + telunjuk (`#4` & `#8`) dengan mode simetri `Mandala 6x`, `Kaleidoskop 12x`, `Mirror 2x`, empat kuas (`Neon`, `Pelangi`, `Bintang`, `Hapus`), *Peace* ganti warna, `Undo`, & ekspor PNG. |
| **05** | **Hand Blade** | [`hand-ninja/`](./hand-ninja/) | `HandLandmarker` | Arena tebasan target neon dua tangan berbasis kecepatan ayunan jari telunjuk (`#8`) dengan bola `MULAI` interaktif, kombo multi-tebasan, ranjau berduri, dan mode `Arcade`, `Zen 60d`, serta `Frenzy`. |
| **06** | **Isyarat SIBI** | [`sibi-alphabet/`](./sibi-alphabet/) | `HandLandmarker` | Simulator edukasi Sistem Isyarat Bahasa Indonesia (SIBI) untuk **16 abjad & salam** lengkap dengan diagram 5 jari visual, meteran kecocokan sudut tulang, pelafalan suara `id-ID`, serta mode `Belajar Abjad`, `Eja Kata`, dan `Kuis 60d`. |
| **07** | **Air Synth** | [`air-theremin/`](./air-theremin/) | `HandLandmarker` (`numHands: 2`) | Instrumen synthesizer Web Audio berbasis koordinat tangan (`Pentatonik`, `Synthwave`, `Mayor`, `Theremin Bebas`), kontrol filter *low-pass* vertikal, kepalan mute, *backing beat*, dan osiloskop neon real-time. |
| **08** | **Naruto Jutsu Dojo** | [`ninja-jutsu/`](./ninja-jutsu/) | `HandLandmarker` + `ImageSegmenter` | Arena **8 Jurus Shinobi** (`Rasengan`, `Chidori`, `Kage Bunshin`, `Bola Api Katon`, `Rasenshuriken`, `Tsukuyomi`, `Susanoo`, `Shinra Tensei`), tantangan **Ujian Segel** 3-kombo, BGM pentatonik Taiko + Shamisen, & tombol `1`-`8`. |
| **09** | **Anime Eye & Mask** | [`anime-face/`](./anime-face/) | `FaceLandmarker` (478 + *Blendshapes*) | Filter mata & topeng anime: **Sharingan** evolusi 3 tahap (`Tomoe 3` -> `Mangekyo` -> `Rinnegan`), **Gojo Six Eyes**, **Laser Mata**, **Napas Api**, **Topeng Kitsune**, **Scouter 9000+**, dan **Sage Mode Naruto** + avatar kursor interaktif. |

> Rencana eksperimen lanjutan tercatat pada katalog [`IDE.md`](./IDE.md), sementara panduan standar rekayasa workspace terdokumentasi di [`AGENTS.md`](./AGENTS.md).

---

## Detail Mode Jutsu & Anime

<details>
<summary><b>Hand FX Studio: Pemicu Gestur Otomatis (10 Efek + Power 2x)</b></summary>

| Efek | Gestur Kamera (`Auto Gestur`) | Efek Visual &amp; Audio |
| :--- | :--- | :--- |
| **Rasengan / Odama** | 3 jari tengah terbuka (jempol & kelingking terlipat) | Bola angin cakra cyan berputar 3D di telapak tangan (membesar 1.55x pada `2x`). |
| **Chidori** | 1 jari telunjuk mengarah | Kilatan listrik biru-putih bercabang liar dengan kilau suara petir frekuensi tinggi. |
| **Kage Bunshin** | Segel silang kedua ujung telunjuk berdekatan | 4 klon pemain asli di belakang siluet via `ImageSegmenter` + asap *poof*. |
| **Kamehameha** | Kedua telapak tangan didekatkan | Bola plasma pengumpul energi menembak berkas energi horizontal + cincin heliks. |
| **Portal Mandala** | Jempol & jari tengah bertemu, jari manis & kelingking tegak | Cincin geometri suci oranye-emas berputar berlawanan arah + percikan api. |
| **Love &amp; 2-Hand Heart** | Ujung jempol + telunjuk membentuk hati (`#4` - `#8`) | Partikel hati kawaii + dentingan nada harmonik. |
| **Hujan Petir** | Kepalan dengan jempol menunjuk ke bawah | Hujan deras + kilat petir + guntur *low-pass* sub-bass. |
| **Disko Laser** | Gestur *Rock / Metal* (telunjuk + kelingking tegak) | Klub strobo + sapuan laser berada **di belakang** siluet badan tersegmentasi. |
| **Api Aura** | Kelima jari terbuka penuh | Cincin aura + bara api naik dari telapak tangan. |
| **Konfeti** | Gestur *Peace* (telunjuk + tengah terbuka) | Semburan konfeti warna-warni dari ujung jari. |

</details>

<details>
<summary><b>Naruto Jutsu Dojo: 6 Segel Tangan &amp; Resep Ujian Segel</b></summary>

- **Segel Tangan**: `Harimau (Tora)`, `Ular (Mi)`, `Domba (Hitsuji)`, `Burung (Tori)`, `Naga (Tatsu)`, dan `Bunshin (Klon)`.
- **Jurus Aktif**: `1 Rasengan`, `2 Chidori`, `3 Kage Bunshin`, `4 Bola Api Katon`, `5 Rasenshuriken`, `6 Tsukuyomi`, `7 Susanoo`, dan `8 Shinra Tensei`.
- **Mode Ujian Segel**: Menyelesaikan urutan 3 segel tangan secara berurutan memicu animasi jurus + suara Taiko/Shamisen dan menambah penghitung **Chakra**.

</details>

<details>
<summary><b>Anime Eye &amp; Mask: 7 Kekuatan Wajah &amp; Evolusi Iris</b></summary>

- **`Sharingan`**: Iris merah dengan 3 tomoe yang otomatis berevolusi (`Tomoe 3` -> `Mangekyo` -> `Rinnegan`) setiap kali mata berkedip melewati ambang *hysteresis*, atau secara manual melalui tombol **`Evo Mata`** (`E`).
- **`Gojo Six Eyes`**: Iris biru kristalin menyala + efek *Domain Void* saat alis terangkat (`browInnerUp`).
- **`Laser Mata` &amp; `Napas Api`**: Memancarkan laser mata kembar atau semburan bola api dari mulut saat rahang terbuka (`jawOpen`) maupun saat menahan klik / **`Space`**.
- **`Topeng Kitsune`, `Scouter 9000+`, &amp; `Sage Mode Naruto`**: Terkalibrasi terhadap sudut kemiringan kepala (*head roll*), lebar wajah (`#234` - `#454`), garis dahi (`#10`), dan intensitas ekspresi.

</details>

---

## Arsitektur Pipeline

```mermaid
flowchart LR
  Input["Webcam Stream / Mouse & Keyboard"] --> Light["VideoLightEnhancer (ITU-R BT.709)"]
  Light --> MP["MediaPipe Tasks Vision WASM (GPU -> CPU)"]
  MP --> Math["Pure Math (1-Euro Filter, Hysteresis, Cover Projection)"]
  Math --> Render["HiDPI Canvas 2D + Segmented Mask"]
  Math --> Audio["Web Audio Synth Engine + MediaStreamDestination"]
  Render --> Rec["StageRecorder 1080p (AAC MP4 / Opus WebM + Fullscreen)"]
  Audio --> Rec
```

### Invarian Rekayasa Utama

1. **Paritas Aset &amp; Versi**: Versi `@mediapipe/tasks-vision` (`1.3.0`) dan aset `WASM_BASE_URL` diverifikasi di setiap subproyek lewat pengujian unit `bun test`.
2. **Guard Frame Video &amp; Timestamp Monotonik**: Inferensi `VIDEO` hanya dijalankan ketika `readyState >= HAVE_CURRENT_DATA`, `videoWidth > 0`, dan `currentTime` berubah dengan `timestampMs` yang strictly monotonic increasing.
3. **Fallback GPU ke CPU Otomatis**: Seluruh *vision controller* mencoba `delegate: "GPU"` lalu fallback satu kali ke `"CPU"` serta menampilkan status delegate aktif di bilah atas.
4. **Satu Titik Selfie Mirror**: Proyeksi koordinat *normalized* `[0, 1]` ke piksel HiDPI memperhitungkan rasio `cover`/`contain` dan *mirroring* satu kali agar overlay landmark presisi.
5. **Matematika Murni Tanpa DOM**: Klasifikasi gestur, histeresis, segel shinobi, anchor wajah, filter One-Euro, dan perekaman dimensi `1080p` terpisah di `src/math/` (teruji oleh **49 unit test / 490 assertions**).
6. **Pembersihan Sumber Daya &amp; Batas Ukuran File**: Setiap file kode sumber, stylesheet, dan HTML dijaga `<= 350` baris (diperiksa otomatis oleh [`scripts/build-pages.ts`](./scripts/build-pages.ts)) serta memanggil `cancelAnimationFrame`, `.stop()` pada `MediaStreamTrack`, `MPMask.close()`, dan `.close()` pada task MediaPipe saat teardown / HMR.

---

## Kontrol &amp; Rekaman 1080p

| Aksi | Tombol UI | Pintasan Keyboard | Catatan |
| :--- | :--- | :---: | :--- |
| **Rekam / Stop Video Full HD** | `Rekam` / `Stop` | `R` | Output **1920x1080** (lanskap) / **1080x1920** (potret) 8 Mbps; prioritas `avc1.42E01E,mp4a.40.2` dan `vp9,opus` + audio tab opsional SoundCloud. |
| **Layar Penuh Studio** | `Penuh` / `Keluar` | `F` | Tersedia di seluruh 9 kabinet permainan untuk masuk atau keluar dari mode layar penuh peramban. |
| **Ambil Foto PNG 1080p** | `Foto` / `Simpan PNG` | - | Mengompositkan frame kamera + kanvas efek pada resolusi Full HD `.png`. |
| **Pilih Efek / Jurus Cepat** | Tombol Dock Bawah | `1` - `8` | Aktif pada `Naruto Jutsu Dojo` (`1`-`8`) dan `Anime Eye & Mask` (`1`-`7`). |
| **Evolusi Mata / Aksi Wajah** | `Evo Mata` / Layar | `E` / `Space` | Mengganti evolusi iris di `Anime Eye & Mask` serta memicu laser / api saat kamera mati. |
| **Pad Drum Udara** | Pad `01` - `06` | `D` `F` `L` `J` `Space` `K` | Mendukung multi-ketukan paralel & rekam loop melalui `Loop Beat`. |

---

## Mulai Cepat

### Prasyarat

- [**Bun**](https://bun.sh/) versi `1.3+` (direkomendasikan `1.4+`)
- Peramban modern dengan dukungan WebAssembly, WebGL2, dan `MediaDevices.getUserMedia` (kamera memerlukan `http://localhost` atau `https://`)

### Struktur Monorepo

```text
fingr/
|-- CITATION.cff               # Metadata sitasi formal CFF 1.2.0 untuk GitHub & riset
|-- index.html                 # Portal utama studio (monitor CRT interaktif + 9 kabinet)
|-- portal/                    # Mesin attract mode CRT, BGM per kabinet, & stylesheet portal
|-- assets/                    # Logo adaptif fingr, ikon SVG/PNG, dan font WOFF2 lokal
|-- hand-fx/                   # 01 - Hand FX Studio (10 efek + DJ/SoundCloud + ImageSegmenter)
|-- finger-drum-pad/           # 02 - Finger Drum Pad (Velocity strike + Looping groove)
|-- blink-flappy/              # 03 - Blink Flappy (FaceLandmarker Blendshapes)
|-- pinch-canvas/              # 04 - Pinch Canvas (Mandala & Kaleidoscope 12x)
|-- hand-ninja/                # 05 - Hand Blade (Dual-hand velocity slicer)
|-- sibi-alphabet/             # 06 - Isyarat SIBI (16 huruf SIBI + SpeechSynthesis id-ID)
|-- air-theremin/              # 07 - Air Synth (Dual-hand Web Audio synthesizer)
|-- ninja-jutsu/               # 08 - Naruto Jutsu Dojo (8 jutsu + Ujian Segel 3-kombo)
|-- anime-face/                # 09 - Anime Eye & Mask (Sharingan, Gojo, Kitsune, Scouter, Sage)
|-- scripts/build-pages.ts     # Assembler bundel produksi ./dist + pemeriksa batas 350 baris
|-- .github/workflows/         # CI/CD GitHub Actions (test, typecheck, build, & Pages deploy)
|-- IDE.md                     # Katalog ide eksperimen MediaPipe lanjutan
`-- AGENTS.md                  # Panduan arsitektur & invarian engineering workspace
```

### Instalasi, Pengujian, &amp; Build Lokal

```bash
# 1. Pasang seluruh dependensi workspace
bun install

# 2. Jalankan salah satu kabinet dalam mode pengembangan (Vite HMR)
bun run dev:fx       # 01 Hand FX Studio
bun run dev:drum     # 02 Finger Drum Pad
bun run dev:flappy   # 03 Blink Flappy
bun run dev:canvas   # 04 Pinch Canvas
bun run dev:ninja    # 05 Hand Blade
bun run dev:sibi     # 06 Isyarat SIBI
bun run dev:synth    # 07 Air Synth
bun run dev:jutsu    # 08 Naruto Jutsu Dojo
bun run dev:face     # 09 Anime Eye & Mask

# 3. Jalankan seluruh 49 unit test matematika murni di 9 game
bun run test

# 4. Jalankan pemeriksaan tipe TypeScript ketat di ke-9 subproyek
bun run typecheck

# 5. Rakit bundel produksi lengkap (portal + 9 game) ke ./dist
bun run build:pages

# 6. Pratinjau hasil build produksi secara lokal di http://localhost:4173/
bun run --cwd hand-fx preview --outDir ../dist --port 4173 --host localhost
```

### Deployment GitHub Pages

Repositori ini dilengkapi workflow CI/CD pada [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) yang otomatis menjalankan `bun install`, `bun run test`, `bun run typecheck`, dan `bun run build:pages` pada setiap push ke branch `main`.

1. Buka repositori di GitHub lalu navigasi ke **Settings > Pages**.
2. Pada **Build and deployment > Source**, pilih **GitHub Actions**.
3. Setiap pembaruan pada branch `main` menerbitkan portal utama beserta kesembilan subfolder permainan menggunakan jalur relatif (`base: "./"`).

---

## Sitasi &amp; Referensi

Jika proyek ini membantu pekerjaan, materi ajar, eksperimen *human-computer interaction*, atau publikasi Anda, gunakan fitur **"Cite this repository"** melalui [`CITATION.cff`](./CITATION.cff) atau format kutipan di bawah ini.

### BibTeX

```bibtex
@software{utomo2026fingr,
  author       = {Utomo, Firdaus Satrio},
  title        = {{fingr}: Browser-Native Computer Vision and Motion Arcade Studio},
  year         = {2026},
  version      = {0.2.0},
  url          = {https://github.com/firdausmntp/fingr},
  note         = {Interactive 9-game MediaPipe Tasks Vision, WebAssembly, and Web Audio studio}
}
```

### APA (Edisi ke-7)

```text
Utomo, F. S. (2026). fingr: Browser-Native Computer Vision and Motion Arcade Studio (Version 0.2.0) [Computer software]. GitHub. https://github.com/firdausmntp/fingr
```

### Referensi Ilmiah &amp; Standar Teknis

1. **Lugaresi, C., Tang, J., Nash, H., McClanahan, C., Uboweja, E., Hays, M., Zhang, F., Chang, C.-L., Yong, M. G., Lee, J., Chang, W.-T., Hua, W., Georg, M., &amp; Grundmann, M. (2019).** *MediaPipe: A Framework for Building Perception Pipelines*. arXiv preprint arXiv:1906.08172. [https://arxiv.org/abs/1906.08172](https://arxiv.org/abs/1906.08172)
2. **Zhang, F., Bazarevsky, V., Vakunov, A., Tkachenka, A., Sung, G., Chang, C.-L., &amp; Grundmann, M. (2020).** *MediaPipe Hands: On-device Real-time Hand Tracking*. CVPR Workshop on Computer Vision for Augmented and Virtual Reality (CV4ARVR). [https://arxiv.org/abs/2006.10214](https://arxiv.org/abs/2006.10214)
3. **Kartynnik, Y., Ablavatski, A., Grishchenko, I., &amp; Grundmann, M. (2019).** *Real-time Facial Surface Geometry from Monocular Video on Mobile GPUs*. CVPR Workshop on Computer Vision for Augmented and Virtual Reality (CV4ARVR). [https://arxiv.org/abs/1907.06724](https://arxiv.org/abs/1907.06724)
4. **Casiez, G., Roussel, N., &amp; Vogel, D. (2012).** *1€ Filter: A Simple Speed-based Low-pass Filter for Noisy Input in Interactive Systems*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '12), 2527-2530. [https://doi.org/10.1145/2207676.2208639](https://doi.org/10.1145/2207676.2208639)
5. **International Telecommunication Union (2015).** *Recommendation ITU-R BT.709-6: Parameter values for the HDTV standards for production and international programme exchange*. Digunakan untuk perhitungan luminansi fotometrik (`0.2126 R + 0.7152 G + 0.0722 B`) pada `VideoLightEnhancer`.

---

<p align="center">
  Dirancang dan dikembangkan oleh <b>Firdaus Satrio Utomo</b>.
</p>
