import { defineConfig } from "vite";

export default defineConfig({
  define: { global: "globalThis" },
  resolve: { alias: { buffer: "buffer/" } },
  build: { outDir: "dist", target: "es2022" },
});
