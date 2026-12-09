import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "../../../config/i18n/en.json";
import ms from "../../../config/i18n/ms.json";

// Every key the page uses (data-i / data-i-label in index.html, t()/setText() in src) must exist in BOTH locale files.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const html = read("../index.html");
const src = readdirSync(new URL("../src/", import.meta.url))
  .filter((f) => f.endsWith(".ts"))
  .map((f) => read(`../src/${f}`))
  .join("\n");

const used = new Set<string>();
for (const m of html.matchAll(/data-i(?:-label)?="([\w.]+)"/g)) used.add(m[1]!);
for (const m of src.matchAll(/(?:\bt|setText\([^,]+,)\s*\(?\s*"([a-z]+\.[\w.]+)"/g)) used.add(m[1]!);
for (const m of src.matchAll(/\["([a-z]+\.[\w.]+)"\s*,\s*\{/g)) used.add(m[1]!);
for (const m of src.matchAll(/key: "([a-z]+\.[\w.]+)"/g)) used.add(m[1]!);
for (const m of src.matchAll(/\[\w+, "([a-z]+\.[\w.]+)"\]/g)) used.add(m[1]!);

describe("i18n keys used by the site", () => {
  it("finds the keys", () => expect(used.size).toBeGreaterThan(40));
  for (const k of [...used].sort()) {
    it(k, () => {
      expect(en, `en.json lacks ${k}`).toHaveProperty([k]);
      expect(ms, `ms.json lacks ${k}`).toHaveProperty([k]);
    });
  }
});
