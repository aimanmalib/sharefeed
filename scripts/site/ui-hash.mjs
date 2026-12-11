// One hash over the files that decide what the demo site looks like and says (P10f, ADR 0019). The live-shot manifest
// stores it; the test recomputes it. Not listed on purpose: config/sharefeed.json (gate and chain settings change it
// without changing the page), apps/web/public/logo.svg (README brand mark; the page draws its mark inline), og*.jpg.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const UI_SOURCES = [
  "apps/web/index.html",
  "apps/web/src",
  "apps/web/public/fonts",
  "apps/web/public/favicon.svg",
  "config/i18n",
  "config/tokens.json",
];

function walk(root, rel) {
  const abs = join(root, rel);
  if (!statSync(abs).isDirectory()) return [rel];
  return readdirSync(abs).sort().flatMap((n) => walk(root, `${rel}/${n}`));
}

/** sha256 over "<path>\0<sha256 of content>\n" for every UI source file, paths sorted. */
export function uiSourceHash(root) {
  const h = createHash("sha256");
  for (const rel of UI_SOURCES.flatMap((p) => walk(root, p)).sort()) {
    h.update(`${rel}\0${createHash("sha256").update(readFileSync(join(root, rel))).digest("hex")}\n`);
  }
  return h.digest("hex");
}
