import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every locale file must carry exactly the same keys, all non-empty strings.
const dir = new URL("../config/i18n/", import.meta.url);
const locales = readdirSync(dir).filter((f) => f.endsWith(".json"));
const load = (f: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(f, dir), "utf8"));

describe("i18n parity", () => {
  it("has English and Malay", () => {
    expect(locales).toEqual(expect.arrayContaining(["en.json", "ms.json"]));
  });

  const en = load("en.json");
  for (const f of locales) {
    it(`${f} has the same keys as en.json and no empty values`, () => {
      const loc = load(f);
      expect(Object.keys(loc).sort()).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(loc)) expect(typeof v === "string" && v.trim() !== "", k).toBe(true);
    });
  }
});
