// Demo video recorder (P7): records the LIVE site plus a terminal scene of real Base Sepolia cast calls, with captions burned
// in, and writes the caption timings as .vtt and .srt. Every scene, caption and timing comes from config/video.json.
// Usage (host, through ~/ops/autopilot/bin/ujian-pelayar.sh):
//   node scripts/video/record-demo.mjs <cast-calls.json> <out-dir>
// Writes <out-dir>/raw.webm, cues.json (trimStartS + cues), captions.vtt, captions.srt. scripts/video/encode.sh makes the MP4.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { toSrt, toVtt } from "./captions.mjs";

const [castFile, outDir] = process.argv.slice(2);
if (!castFile || !outDir) throw new Error("usage: record-demo.mjs <cast-calls.json> <out-dir>");
const cfg = JSON.parse(readFileSync(new URL("../../config/video.json", import.meta.url), "utf8"));
const cast = JSON.parse(readFileSync(castFile, "utf8"));
mkdirSync(outDir, { recursive: true });

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function terminalHtml() {
  const rows = cast.calls
    .map((c) => `<div class="cmd"><span class="p">$</span> cast call <span class="a">${esc(short(c.address))}</span> <span class="s">"${esc(c.sig)}"</span></div>
<div class="lbl">${esc(c.label)}</div><pre>${esc(c.output)}</pre>`)
    .join("");
  return `<div class="hdr">Base Sepolia · chain ${cast.chainId} · block ${Number(cast.block).toLocaleString("en-US")} · read ${esc(cast.readAt)}</div>${rows}`;
}

const OVERLAY_CSS = `
#vid-cap{position:fixed;left:50%;bottom:56px;transform:translateX(-50%);z-index:2147483647;max-width:${cfg.caption.maxWidthPx}px;
 background:#181818;color:#fafafa;font:600 ${cfg.caption.fontPx}px/1.3 Figtree,system-ui,sans-serif;padding:18px 30px;border-radius:14px;
 border-left:8px solid #ff2f00;box-shadow:0 10px 40px rgba(0,0,0,.35);text-align:left}
#vid-cap.top{top:120px;bottom:auto}
#vid-full{position:fixed;inset:0;z-index:2147483646;background:#0b1010;color:#fafafa;display:flex;flex-direction:column;justify-content:flex-start;
 padding:48px 160px 0;font-family:"Geist Mono",ui-monospace,monospace}
#vid-full .hdr{color:#ff8a6b;font-size:22px;margin-bottom:10px}
#vid-full .cmd{font-size:22px;margin-top:14px}#vid-full .p{color:#ff2f00}#vid-full .a{color:#ffdfd4}#vid-full .s{color:#bfc6c6}
#vid-full .lbl{font:500 18px Figtree,system-ui,sans-serif;color:#9aa3a3;margin:2px 0}
#vid-full pre{margin:0;font-size:20px;line-height:1.25;color:#fafafa;white-space:pre}
#vid-full.end{justify-content:center;align-items:center;text-align:center;font-family:Figtree,system-ui,sans-serif;padding-bottom:180px}
#vid-full.end svg{width:180px;height:180px;color:#fafafa}#vid-full.end h1{font-size:120px;margin:24px 0 8px;letter-spacing:-.02em}
#vid-full.end p{font-size:40px;color:#ffdfd4;margin:6px 0}`;

async function setCaption(page, text, top = false) {
  await page.evaluate(
    ({ text, css, top }) => {
      if (!document.getElementById("vid-css")) {
        const s = document.createElement("style");
        s.id = "vid-css";
        s.textContent = css;
        document.head.append(s);
      }
      let el = document.getElementById("vid-cap");
      if (!el) {
        el = document.createElement("div");
        el.id = "vid-cap";
        document.body.append(el);
      }
      el.textContent = text;
      el.className = top ? "top" : "";
    },
    { text, css: OVERLAY_CSS, top },
  );
}

async function setFull(page, html, cls) {
  await page.evaluate(
    ({ html, cls }) => {
      let el = document.getElementById("vid-full");
      if (!el) {
        el = document.createElement("div");
        el.id = "vid-full";
        document.body.append(el);
      }
      el.className = cls;
      // The brand mark is cloned from the site header, so the end card shows the real SVG logo.
      el.innerHTML = html.replace("__BRAND__", document.querySelector(".brand svg")?.outerHTML ?? "");
    },
    { html, cls },
  );
}

const browser = await chromium.launch();
const size = { width: cfg.width, height: cfg.height };
const t0 = Date.now();
// bypassCSP: the live site forbids inline styles; only the injected caption overlay needs them.
const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, colorScheme: "light", bypassCSP: true, recordVideo: { dir: outDir, size } });
const page = await context.newPage();
const cues = [];
let trimStartS = 0;
try {
  await page.goto(cfg.url, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("#eq-share")?.textContent?.trim());
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  trimStartS = (Date.now() - t0) / 1000;
  for (const sc of cfg.scenes) {
    const start = (Date.now() - t0) / 1000 - trimStartS;
    await setCaption(page, sc.caption, Boolean(sc.captionTop));
    if (sc.terminal) await setFull(page, terminalHtml(), "");
    else if (sc.end) await setFull(page, `__BRAND__<h1>Sharefeed</h1>${sc.caption.split(" · ").map((l) => `<p>${esc(l)}</p>`).join("")}`, "end");
    else {
      await page.evaluate(() => document.getElementById("vid-full")?.remove());
      await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ behavior: "smooth", block: "start" }), sc.scroll);
      if (sc.pick) {
        await page.waitForTimeout(1200);
        await page.click(`#picker button[data-sym="${sc.pick}"]`);
      }
    }
    if (sc.end) await page.evaluate(() => document.getElementById("vid-cap")?.remove());
    await page.waitForTimeout(sc.holdMs);
    cues.push({ start, end: (Date.now() - t0) / 1000 - trimStartS, text: sc.caption });
  }
} finally {
  const video = page.video();
  await context.close();
  if (video) renameSync(await video.path(), join(outDir, "raw.webm"));
  await browser.close();
}
writeFileSync(join(outDir, "cues.json"), JSON.stringify({ trimStartS, cues }, null, 2));
writeFileSync(join(outDir, "captions.vtt"), toVtt(cues));
writeFileSync(join(outDir, "captions.srt"), toSrt(cues));
console.log(`${outDir}: trim ${trimStartS.toFixed(2)} s, ${cues.length} cues, ${cues.at(-1)?.end.toFixed(1)} s`);
