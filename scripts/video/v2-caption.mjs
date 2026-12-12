// Narrated demo video v2 (ADR 0021): re-burns the captions listed in config/video-v2.json captionReburn. Draws the same caption
// box as the recorder (captions.mjs captionCss, Figtree from apps/web) on a transparent 1920×1080 page and saves a full-frame
// PNG with alpha; v2-render.sh overlays it on the whole segment, so it covers the shorter v1 caption underneath.
// Usage (host, through ~/ops/autopilot/bin/ujian-pelayar.sh): node scripts/video/v2-caption.mjs <stage-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { captionCss } from "./captions.mjs";

const stage = process.argv[2];
if (!stage) throw new Error("usage: v2-caption.mjs <stage-dir>");
const root = fileURLToPath(new URL("../../", import.meta.url));
const cfg = JSON.parse(readFileSync(join(root, "config/video-v2.json"), "utf8"));
const lines = JSON.parse(readFileSync(join(root, cfg.narration, "skrip.json"), "utf8")).baris;
const font = readFileSync(join(root, "apps/web/public/fonts/figtree.woff2")).toString("base64");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
mkdirSync(stage, { recursive: true });

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: cfg.width, height: cfg.height }, deviceScaleFactor: 1 });
  for (const r of cfg.captionReburn) {
    const line = lines.find((l) => l.id === r.line);
    if (!line) throw new Error(`captionReburn: no narration line ${r.line}`);
    await page.setContent(`<!doctype html><html><head><style>
@font-face{font-family:Figtree;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:300 900}
html,body{margin:0;background:transparent}${captionCss(cfg.caption)}</style></head>
<body><div id="vid-cap">${esc(line.sari)}</div></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    const box = await page.locator("#vid-cap").boundingBox();
    await page.screenshot({ path: join(stage, r.png), omitBackground: true });
    console.log(`${r.png}: ${line.id} box x ${Math.round(box.x)} y ${Math.round(box.y)} w ${Math.round(box.width)} h ${Math.round(box.height)}`);
  }
} finally {
  await browser.close();
}
