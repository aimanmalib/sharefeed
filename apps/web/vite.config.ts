import { defineConfig } from "vite";

// Static build. The site imports config/ and evidence/ from the repo root, so the dev server may read one level up.
export default defineConfig({
  base: "/",
  server: { fs: { allow: ["../.."] } },
  build: { target: "es2022", outDir: "dist", emptyOutDir: true },
});
