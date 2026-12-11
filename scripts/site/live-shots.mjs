// README screenshots = the LIVE site on WebKit iPhone 13, light and dark, EN and BM (P10f, ADR 0019).
// Writes evidence/shots/live-webkit-iphone13-<lang>[-dark].jpg and evidence/shots/live-shots.json, which records when and
// from which deployed tag each image was taken, its sha256, and the hash of the site's UI source at capture time
// (`uiSourceHash`, see scripts/site/ui-hash.mjs). tests/live-shots.test.ts recomputes that hash, so changing the site
// UI without capturing again turns the gate red (PL-36).
// Usage on the host: ~/ops/autopilot/bin/ujian-pelayar.sh node scripts/site/live-shots.mjs
import { webkit, devices } from "@playwright/test";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { uiSourceHash, UI_SOURCES } from "./ui-hash.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const cfg = JSON.parse(readFileSync(join(root, "config/sharefeed.json"), "utf8"));
const site = cfg.web.site;
const shots = site.liveShots;
const i18n = (lang) => JSON.parse(readFileSync(join(root, `config/i18n/${lang}.json`), "utf8"));
const tag = readFileSync(join(root, "deploy/CURRENT_TAG"), "utf8").trim();

// The live site must be the UI that is in HEAD: no UI file changed since the deployed commit.
const deployed = tag.split("-")[0];
const drift = execFileSync("git", ["-C", root, "diff", "--name-only", deployed, "HEAD", "--", ...UI_SOURCES], { encoding: "utf8" }).trim();
if (drift) throw new Error(`live site (${tag}) is older than HEAD for: ${drift.replace(/\n/g, ", ")} — deploy first`);

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const files = {};
const browser = await webkit.launch();
try {
  for (const lang of shots.langs) {
    const live = i18n(lang)["src.live"].split("{block}")[0].trim();
    for (const theme of shots.themes) {
      const ctx = await browser.newContext({ ...devices[shots.device], colorScheme: theme });
      await ctx.addInitScript(([t, l]) => { localStorage.setItem("sharefeed.theme", t); localStorage.setItem("sharefeed.lang", l); }, [theme, lang]);
      const page = await ctx.newPage();
      await page.goto(site.url + (lang === "ms" ? site.msPath : "/"));
      // wait until the hero product frame shows a value read from mainnet just now, not the recorded fallback
      await page.waitForFunction((txt) => [...document.querySelectorAll("[data-f=src]")].some((e) => e.textContent?.startsWith(txt)), live, { timeout: shots.liveTimeoutMs });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(shots.settleMs);
      const name = `live-webkit-iphone13-${lang}${theme === "dark" ? "-dark" : ""}.jpg`;
      const buf = await page.screenshot({ type: "jpeg", quality: shots.jpegQuality });
      writeFileSync(join(root, "evidence/shots", name), buf);
      files[name] = { lang, theme, bytes: buf.length, sha256: sha(buf) };
      console.log(`${name} ${theme} ${lang} ${(buf.length / 1024).toFixed(0)} KB`);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}

const manifest = {
  $comment: "Written by scripts/site/live-shots.mjs; checked by tests/live-shots.test.ts. Do not edit by hand.",
  url: site.url,
  device: shots.device,
  deployedTag: tag,
  takenAt: new Date().toISOString(),
  uiSourceHash: uiSourceHash(root),
  files,
};
writeFileSync(join(root, "evidence/shots/live-shots.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`evidence/shots/live-shots.json ${Object.keys(files).length} images, deployed ${tag}`);
