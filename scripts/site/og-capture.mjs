// Preview card (og:image) = the real demo site's first screen at 1200 x 630, captured offline so it shows the recorded
// mainnet values (P6, ADR 0009). Usage: node scripts/site/og-capture.mjs <base-url> <out.jpg> [light|dark]
// Run through ~/ops/autopilot/bin/ujian-pelayar.sh on the host. JPEG quality comes from the same config as the size cap.
import { chromium } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";

const [base, out, theme = "light"] = process.argv.slice(2);
if (!base || !out) throw new Error("usage: og-capture.mjs <base-url> <out.jpg> [light|dark]");
const og = JSON.parse(readFileSync(new URL("../../config/sharefeed.json", import.meta.url), "utf8")).web.site.ogCapture;
const origin = new URL(base).origin;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: og.width, height: og.height }, deviceScaleFactor: 1, colorScheme: theme });
  await page.route((u) => u.origin !== origin, (r) => r.abort());
  await page.addInitScript((t) => localStorage.setItem("sharefeed.theme", t), theme);
  await page.goto(base);
  await page.waitForFunction(() => document.querySelector("#eq-share")?.textContent?.trim());
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(og.settleMs);
  await page.screenshot({ path: out, type: "jpeg", quality: og.jpegQuality });
  const kb = statSync(out).size / 1024;
  console.log(`${out} ${og.width}x${og.height} ${theme} ${kb.toFixed(0)} KB`);
  if (kb > og.maxKb) throw new Error(`preview card ${kb.toFixed(0)} KB > ${og.maxKb} KB`);
} finally {
  await browser.close();
}
