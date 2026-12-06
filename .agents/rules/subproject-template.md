---
trigger: model_decision
description: Gunakan saat membuat subfolder eksperimen MediaPipe baru di dalam workspace fingr agar struktur direktori, skrip Bun, konfigurasi Vite dan TypeScript, serta pemisahan modul konsisten.
---

# Subproject Template Rules (Per-Folder Eksperimen)

## 1. Konvensi Nama & Kemandirian Subfolder

- Gunakan nama folder `kebab-case` langsung di bawah root workspace `fingr/<nama-eksperimen>/` (misalnya `hand-cursor/`, `pinch-draw/`, `face-particles/`).
- Tiap subfolder berdiri sebagai aplikasi Vite + Vanilla TypeScript yang mandiri (self-contained) agar dapat diinstal, dijalankan, di-build, dan diuji tanpa memengaruhi eksperimen lain:

```text
<nama-eksperimen>/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── AGENTS.md              # Opsional: aturan/kalibrasi khusus eksperimen ini saja
├── public/                # Opsional: aset lokal .wasm dan model .task
└── src/
    ├── config.ts          # Versi WASM, URL/path model .task, kamera, & threshold
    ├── camera.ts          # Lifecycle getUserMedia & HTMLVideoElement
    ├── vision.ts          # Wrapper @mediapipe/tasks-vision, delegate fallback, .close()
    ├── math/              # Pure TypeScript math, koordinat, smoothing, gesture + *.test.ts
    ├── render/            # Renderer <canvas> 2D atau WebGL2
    └── main.ts            # Entry point, rAF loop, kontrol UI, & import.meta.hot.dispose
```

## 2. Standar `package.json` Subfolder

Gunakan template minimal berikut (isi versi paket yang terverifikasi saat instalasi dengan `bun add`):

```json
{
  "name": "<nama-eksperimen>",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "test": "bun test"
  },
  "dependencies": {
    "@mediapipe/tasks-vision": "<exact-or-caret-installed-version>"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "typescript": "<installed-version>",
    "vite": "<installed-version>"
  }
}
```

Jangan menambahkan React, Tailwind, atau dependency lain kecuali diminta eksplisit oleh user untuk eksperimen tersebut.

## 3. Standar `tsconfig.json` & `vite.config.ts`

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

### `vite.config.ts`

```ts
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  optimizeDeps: {
    exclude: ["@mediapipe/tasks-vision"],
  },
});
```

## 4. Checklist Selesai Saat Membuat Eksperimen Baru

Sebelum melaporkan subfolder eksperimen baru sebagai selesai:
1. `bun install` berhasil di dalam subfolder tanpa error.
2. `bun run typecheck` (`tsc --noEmit`) keluar dengan kode `0`.
3. `bun test` pada unit test fungsi murni di `src/math/` lulus dengan kode `0`.
4. `bun run build` (`vite build`) keluar dengan kode `0`.
5. Bila runtime browser + kamera belum diuji langsung secara live, laporkan statusnya sebagai belum diverifikasi di browser secara live dan tandai konstanta threshold di `src/config.ts` sebagai `uncalibrated`.
