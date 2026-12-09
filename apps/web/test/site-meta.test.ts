import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import cfg from "../../../config/sharefeed.json";
import en from "../../../config/i18n/en.json";
import ms from "../../../config/i18n/ms.json";
import { contentVersion, fillMeta, pageUrls, robotsTxt, sitemapXml, type SiteCfg } from "../build/site-meta.ts";
import { langPath, pathLang } from "../src/i18n.ts";

// Fixed site values: the tests check the shape of the meta, not the owner's live config.
const site: SiteCfg = { url: "https://example.test/", msPath: "/ms/", ogImage: { en: "og.jpg", ms: "og-ms.jpg" } };
const template = readFileSync(new URL("../index.html", import.meta.url), "utf8");

describe("page meta", () => {
  it("fills every placeholder for both languages", () => {
    for (const [lang, dict] of [["en", en], ["ms", ms]] as const) {
      const html = fillMeta(template, lang, dict, site, "abc123");
      expect(html).not.toMatch(/%SF_/);
      expect(html).toContain(`<html lang="${lang}">`);
      expect(html).toContain(`<meta property="og:image" content="https://example.test/${site.ogImage[lang]}?v=abc123">`);
      expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
      expect(html).toContain(`<link rel="canonical" href="${pageUrls(site)[lang]}">`);
    }
  });
  it("escapes quotes and angle brackets from the locale text", () => {
    const html = fillMeta('<meta content="%SF_TITLE%">%SF_DESC%%SF_OG_ALT%', "en", { "meta.title": 'a "b" <c>', "meta.description": "d", "meta.ogAlt": "e" }, site, "v");
    expect(html).toBe('<meta content="a &quot;b&quot; &lt;c&gt;">de');
  });
  it("refuses an unknown placeholder and a missing locale key", () => {
    expect(() => fillMeta("%SF_NOPE%", "en", en, site, "v")).toThrow(/unknown meta placeholder/);
    expect(() => fillMeta("%SF_TITLE%", "en", {}, site, "v")).toThrow(/lacks meta.title/);
  });
  it("versions the preview card by content", () => {
    expect(contentVersion(new Uint8Array([1]))).toMatch(/^[0-9a-f]{10}$/);
    expect(contentVersion(new Uint8Array([1]))).not.toBe(contentVersion(new Uint8Array([2])));
  });
  it("lets every crawler in and lists both pages", () => {
    expect(robotsTxt(site)).toMatch(/^User-agent: \*\nAllow: \/\n/);
    expect(robotsTxt(site)).not.toMatch(/Disallow/);
    expect(sitemapXml(site)).toContain("<loc>https://example.test/ms/</loc>");
    expect(sitemapXml(site)).toContain('hreflang="ms"');
  });
  it("config names a preview card per language and an https origin", () => {
    expect(cfg.web.site.url).toMatch(/^https:\/\/[^/]+$/);
    expect(Object.keys(cfg.web.site.ogImage).sort()).toEqual(["en", "ms"]);
  });
});

describe("language in the address", () => {
  it("reads /ms/ as BM and / as English, other paths as unknown", () => {
    expect(pathLang("/ms/")).toBe("ms");
    expect(pathLang("/ms")).toBe("ms");
    expect(pathLang("/")).toBe("en");
    expect(pathLang("/msx/")).toBeNull();
    expect(pathLang("/other")).toBeNull();
  });
  it("moves between / and /ms/ only on those pages", () => {
    expect(langPath("/", "ms")).toBe("/ms/");
    expect(langPath("/ms/", "en")).toBe("/");
    expect(langPath("/ms/", "ms")).toBe("/ms/");
    expect(langPath("/other", "ms")).toBeNull();
  });
});
