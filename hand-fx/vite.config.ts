import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  optimizeDeps: {
    exclude: ["@mediapipe/tasks-vision"],
  },
  preview: {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  },
});
