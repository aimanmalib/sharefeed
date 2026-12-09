import { defineConfig } from "vite";
import cfg from "../../config/sharefeed.json" with { type: "json" };
import en from "../../config/i18n/en.json" with { type: "json" };
import ms from "../../config/i18n/ms.json" with { type: "json" };
import { siteMeta } from "./build/site-meta.ts";

// Static build. The site imports config/ and evidence/ from the repo root, so the dev server may read one level up.
// siteMeta fills the page meta from config and writes the BM page at web.site.msPath (ADR 0009).
export default defineConfig({
  base: "/",
  server: { fs: { allow: ["../.."] } },
  build: { target: "es2022", outDir: "dist", emptyOutDir: true },
  plugins: [siteMeta({ dicts: { en, ms }, site: cfg.web.site, publicDir: new URL("./public/", import.meta.url) })],
});
