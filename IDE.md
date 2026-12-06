<p align="center">
  <img src="./assets/fingr-logo.svg" alt="fingr logo" height="72" />
</p>

<p align="center">
  <strong>Playground eksperimen interaktif MediaPipe di Browser - satu subfolder, satu mekanik, berbasis Bun + Vite + Vanilla TypeScript.</strong>
</p>

---

## Cara Menggunakan Katalog Ini

- Setiap entri di bawah merepresentasikan **satu subfolder mandiri** di bawah root `fingr/<nama-folder>/` (mengikuti struktur [Subproject Template Rules](./.agents/rules/subproject-template.md)).
- Setiap subfolder memiliki `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, dan `src/` sendiri serta memakai `@mediapipe/tasks-vision` dengan `runningMode: "VIDEO"` (kecuali interaksi berbasis klik frame beku).
- Ubah `[ ]` menjadi `[x]` ketika eksperimen selesai diimplementasikan dan diverifikasi (`bun run typecheck`, `bun test`, `bun run build`, serta uji kamera live di browser).

---

## A. Hand & Finger Interaction (`HandLandmarker` / `GestureRecognizer`)

- [x] **`hand-fx/`** - `HandLandmarker` + `ImageSegmenter` · **Menengah**
  Efek kamera viral ala TikTok dengan 10 mode (`Rasengan`, `Chidori`, `Kage Bunshin`, `Kamehameha`, `Portal`, `Love`, `Hujan + Petir`, `Disko + Laser`, `Api Aura`, `Konfeti`) + `Power 2x` + `SFX` + Rekam Video Full-Screen 1080p: siluet pemain berada di depan laser/klon bayangan dengan rekaman & tangkapan PNG langsung.
- [ ] **`hand-cursor/`** - `HandLandmarker` · **Mudah**
  Kursor udara presisi di layar memakai ujung jari telunjuk (landmark `#8`), dinormalisasi terhadap lebar/tinggi telapak (`#0` -> `#9`), diredam dengan One-Euro Filter pada `src/math/`, dan aksi klik/drag dipicu oleh *pinch hysteresis* antara ibu jari (`#4`) dan telunjuk (`#8`).
- [x] **`pinch-canvas/`** - `HandLandmarker` · **Mudah**
  Papan gambar vektor bebas sentuh: garis digambar saat pinch `#4` - `#8` aktif, ketebalan kuas berubah dinamis dari jarak pinch atau kedalaman `z`, pergantian warna/mode menggunakan jumlah jari terangkat, serta tombol ekspor hasil ke PNG.
- [x] **`air-theremin/`** - `HandLandmarker` (`numHands: 2`) · **Menengah**
  Instrumen synthesizer musik neon Web Audio API: posisi horizontal mengendalikan nada pada skala Pentatonik/Synthwave/Mayor, posisi vertikal mengatur filter cutoff & gain, kepalan tangan membisukan suara, serta cubitan atau tangan kedua menambahkan harmoni oktaf/kuint plus visualisasi osiloskop real-time.
- [ ] **`two-hand-orbit/`** - `HandLandmarker` (`numHands: 2`) · **Menengah**
  Manipulator objek 3D WebGL2 ala CAD: satu tangan pinch menggerakkan rotasi *arcball* (`trackball`), sedangkan dua tangan pinch bersamaan mengontrol skala *zoom* (jarak antar dua titik tengah pinch) dan rotasi *roll* (perubahan sudut garis antar dua tangan).
- [x] **`finger-drum-pad/`** - `HandLandmarker` · **Menengah**
  Zona pad perkusi virtual melayang di atas feed kamera yang mendeteksi kecepatan turun ujung jari (`dy/dt` + *zero-crossing* ambang batas) agar pukulan terasa responsif dengan umpan balik visual *hit-flash* dan audio latensi rendah.
- [x] **`hand-ninja/`** : `HandLandmarker` · **Menengah**
  Arena tebasan target neon dua tangan: kecepatan ujung jari telunjuk (`#8`) yang melampaui ambang piksel per detik membelah bola neon terbang menjadi dua bagian dengan bonus kombo dan mode Arcade, Zen, serta Frenzy.
- [x] **`sibi-alphabet/`** - `HandLandmarker` · **Menengah**
  Permainan edukasi Bahasa Isyarat Indonesia (SIBI): mengenali 16 bentuk abjad & salam satu tangan lewat kecocokan sudut tulang jari real-time dengan diagram visual 5 jari, mode Belajar Abjad, Eja Kata SIBI, dan Kuis 60 detik.
- [x] **`ninja-jutsu/`** - `HandLandmarker` + `ImageSegmenter` · **Menengah**
  Dojo Shinobi Naruto: mengaktifkan 8 jutsu ikonik (`Rasengan`, `Chidori`, `Kage Bunshin`, `Katon Bola Api`, `Rasenshuriken`, `Tsukuyomi`, `Susanoo`, `Shinra Tensei`), kombo 3 segel tangan di mode Ujian Segel, serta BGM Taiko/Shamisen.

---

## B. Face, Gaze & Expression (`FaceLandmarker`)

- [ ] **`face-wireframe/`** - `FaceLandmarker` · **Mudah**
  Renderer *tesselation* 478 landmark wajah real-time di Canvas 2D / WebGL2 dengan sorotan kontur mata, iris, alis, dan bibir, plus visualisasi sumbu orientasi kepala 3D dari `facialTransformationMatrixes` (`4x4`).
- [ ] **`blendshape-puppet/`** - `FaceLandmarker` (`outputFaceBlendshapes: true`) · **Menengah**
  Avatar karakter 2D/SVG parametrik yang digerakkan langsung oleh skor 52 *blendshape* wajah (`jawOpen`, `eyeBlinkLeft`, `eyeBlinkRight`, `mouthSmileLeft`, `mouthSmileRight`, `browInnerUp`) dengan interpolasi halus.
- [ ] **`head-parallax/`** - `FaceLandmarker` · **Menengah**
  Efek ilusi kedalaman *"window-coupled 3D perspective"* (*off-axis projection* di WebGL2): posisi titik tengah kedua mata menggeser frustum proyeksi kamera secara real-time sehingga adegan 3D tampak masuk ke dalam monitor.
- [x] **`blink-flappy/`** - `FaceLandmarker` (`outputFaceBlendshapes: true`) · **Mudah**
  Mini-game arkade satu layar: karakter melompat saat kedipan mata (`eyeBlinkLeft` / `eyeBlinkRight`) atau bukaan mulut (`jawOpen`) melewati ambang hysteresis, sementara kontrol tambahan memanfaatkan kemiringan kepala (*head roll*).
- [x] **`anime-face/`** - `FaceLandmarker` (`outputFaceBlendshapes: true`) · **Menengah**
  Efek mata & topeng anime: `Sharingan` 3-Tomoe/Mangekyo/Rinnegan yang berevolusi saat berkedip, `Gojo Six Eyes`, `Laser Mata`, `Napas Api Katon`, `Topeng Kitsune`, `Scouter 9000+`, dan `Sage Mode Naruto`.

---

## C. Full-Body Pose & Kinematics (`PoseLandmarker`)

- [ ] **`pose-rep-counter/`** - `PoseLandmarker` · **Menengah**
  Penghitung repetisi latihan (*squat*, *push-up*, *bicep curl*) otomatis menggunakan perhitungan sudut 3D tiga sendi pada `worldLandmarks` (skala meter, bebas distorsi perspektif) lengkap dengan grafik sudut real-time dan state machine `up`/`down`.
- [ ] **`kinetic-trails/`** - `PoseLandmarker` · **Menengah**
  Karya visual *motion-ribbon*: pergelangan tangan (`#15`, `#16`) dan pergelangan kaki (`#27`, `#28`) memancarkan pita neon serta partikel fluida yang lebar dan warnanya ditentukan oleh vektor kecepatan gerak sendi.
- [ ] **`posture-radar/`** - `PoseLandmarker` · **Mudah**
  Pemantau postur duduk di meja kerja yang mengukur kemiringan garis bahu (`#11` - `#12`) serta jarak/sudut majunya kepala (`#7`/`#8` terhadap bahu) dibandingkan kalibrasi *baseline* duduk tegak pengguna.

---

## D. Segmentation & Pixel Shaders (`ImageSegmenter` / `InteractiveSegmenter`)

- [ ] **`ascii-silhouette/`** - `ImageSegmenter` · **Menengah**
  Hanya piksel siluet tubuh manusia (`confidenceMasks`) yang dikonversi menjadi kisi karakter ASCII hidup berwarna di Canvas 2D/WebGL2, sementara latar belakang dibersihkan atau digelapkan, lengkap dengan `MPMask.close()` tiap frame.
- [ ] **`clone-echo/`** - `ImageSegmenter` · **Menengah**
  Efek multi-bayangan video klip: *ring buffer* menyimpan potongan frame siluet tubuh tiap `N` milidetik dan menumpuk 4 - 6 jejak gerakan tertunda dengan *opacity* & *tint* berbeda di belakang subjek live.
- [ ] **`click-cutout/`** - `InteractiveSegmenter` · **Mudah**
  Klik titik mana pun pada gambar atau frame webcam yang dijeda untuk memisahkan objek secara instan menggunakan `segment` (`MagicTouch`) dan mengunduhnya sebagai stiker PNG berlatar transparan.

---

## E. Object Detection & Hybrid Multi-Task (`ObjectDetector` + `HandLandmarker`)

- [ ] **`desk-hud/`** - `ObjectDetector` · **Mudah**
  Overlay HUD sci-fi untuk objek di sekitar meja (`cup`, `cell phone`, `book`, `keyboard`, `laptop`) dengan animasi *bounding box* terhalus, skor kepercayaan, dan filter kategori interaktif.
- [ ] **`touch-object-trigger/`** - `ObjectDetector` + `HandLandmarker` · **Lanjut**
  Interaksi fisik-ke-digital: mendeteksi posisi objek nyata di meja (`ObjectDetector`) lalu memicu efek riak atau menu aksi di atas objek saat koordinat ujung jari telunjuk (`#8` dari `HandLandmarker`) memasuki area *bounding box* objek tersebut.

---

## Rekomendasi Urutan Eksekusi Awal (3 Eksperimen Pertama)

1. **`hand-cursor/`** - Membangun fondasi *reusable* terpenting untuk seluruh workspace: lifecycle kamera, proyeksi `cover`/`contain`, single-mirror selfie, One-Euro Filter murni di `src/math/`, serta uji unit `bun test`.
2. **`pinch-canvas/`** - Memperluas pola `hand-cursor/` menjadi interaksi stateful (`idle` -> `pinch-start` -> `drawing` -> `release`) dan manajemen layer `<canvas>` persisten + overlay kursor.
3. **`head-parallax/`** (atau **`air-theremin/`**) - Memperkenalkan domain baru di luar Canvas 2D biasa: proyeksi matriks WebGL2 *off-axis* berbasis `FaceLandmarker` (atau sintesis Web Audio API latensi rendah berbasis `HandLandmarker`).

---

## Palet & Aset Brand `fingr`

Seluruh aset logo resmi berada di folder [`assets/`](./assets/) dan dapat dirujuk oleh eksperimen untuk favicon, header demo, atau README subfolder.

### Palet Warna Resmi

| Peran | Nama | HEX | Penggunaan |
| :--- | :--- | :--- | :--- |
| Primary Ink | Deep Slate Ink | `#0F172A` | Simbol & wordmark pada latar terang, background app icon |
| Accent Landmark | Signal Vermilion | `#F04418` | Titik landmark ujung jari pada latar terang |
| Accent Dark-Mode | Bright Vermilion | `#FF5A2C` | Titik landmark pada latar gelap & app icon |
| Surface Light | Cool Ice White | `#F8FAFC` | Latar kanvas/dokumentasi terang |

### Daftar File di `assets/`

- **Simbol**: [`fingr-symbol.svg`](./assets/fingr-symbol.svg), [`fingr-symbol-black.svg`](./assets/fingr-symbol-black.svg), [`fingr-symbol-white.svg`](./assets/fingr-symbol-white.svg), [`fingr-symbol-512.png`](./assets/fingr-symbol-512.png)
- **Lockup Horizontal**: [`fingr-logo.svg`](./assets/fingr-logo.svg) (latar terang), [`fingr-logo-white.svg`](./assets/fingr-logo-white.svg) (latar gelap), [`fingr-logo-1200.png`](./assets/fingr-logo-1200.png)
- **App Icon & Favicon**: [`fingr-app-icon.svg`](./assets/fingr-app-icon.svg), [`fingr-app-icon-512.png`](./assets/fingr-app-icon-512.png), [`favicon.svg`](./assets/favicon.svg), [`favicon.ico`](./assets/favicon.ico)
