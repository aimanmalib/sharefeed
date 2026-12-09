// Build-time page meta (P6, ADR 0009). index.html carries %SF_*% placeholders; this fills them from config/i18n and
// config/sharefeed.json `web.site`, and writes a second page at `web.site.msPath` (BM) from the same built template,
// so link previews and search engines get the page language's title, description and preview image.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

export type Lang = "en" | "ms";
export type Dict = Record<string, string>;
export interface SiteCfg {
  url: string;
  msPath: string;
  ogImage: Record<Lang, string>;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const LOCALE: Record<Lang, string> = { en: "en_US", ms: "ms_MY" };

/** Short content hash for `?v=` so a changed preview image is fetched again past CDN and crawler caches. */
export const contentVersion = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex").slice(0, 10);

export function pageUrls(site: SiteCfg): Record<Lang, string> {
  const origin = site.url.replace(/\/+$/, "");
  return { en: `${origin}/`, ms: `${origin}${site.msPath}` };
}

/** Replaces every %SF_*% placeholder; throws when one is left, so a renamed placeholder cannot ship silently. */
export function fillMeta(template: string, lang: Lang, dict: Dict, site: SiteCfg, ogVersion: string): string {
  const urls = pageUrls(site);
  const origin = site.url.replace(/\/+$/, "");
  const need = (k: string): string => {
    const v = dict[k];
    if (!v) throw new Error(`i18n ${lang} lacks ${k}`);
    return v;
  };
  const values: Record<string, string> = {
    LANG: lang,
    TITLE: need("meta.title"),
    DESC: need("meta.description"),
    OG_ALT: need("meta.ogAlt"),
    URL: urls[lang],
    URL_EN: urls.en,
    URL_MS: urls.ms,
    LOCALE: LOCALE[lang],
    OG_IMAGE: `${origin}/${site.ogImage[lang]}?v=${ogVersion}`,
  };
  const out = template.replace(/%SF_([A-Z_]+)%/g, (m, k: string) => (k in values ? esc(values[k]!) : m));
  const left = out.match(/%SF_[A-Z_]+%/);
  if (left) throw new Error(`unknown meta placeholder ${left[0]}`);
  return out;
}

/** Every crawler is welcome, link-preview bots included (a `Disallow: /` would blank WhatsApp/X/Facebook previews). */
export function robotsTxt(site: SiteCfg): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${site.url.replace(/\/+$/, "")}/sitemap.xml\n`;
}

export function sitemapXml(site: SiteCfg): string {
  const urls = pageUrls(site);
  const alts = (["en", "ms"] as const).map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${urls[l]}"/>`).join("");
  const entry = (l: Lang) => `  <url><loc>${urls[l]}</loc>${alts}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entry("en")}
${entry("ms")}
</urlset>
`;
}

/** Vite plugin: English page at /, BM page at msPath (both from the same built template), robots.txt and sitemap.xml. */
export function siteMeta(opts: { dicts: Record<Lang, Dict>; site: SiteCfg; publicDir: URL }): Plugin {
  let template = "";
  const version = (lang: Lang) => contentVersion(readFileSync(new URL(opts.site.ogImage[lang], opts.publicDir)));
  return {
    name: "sharefeed-site-meta",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        template = html;
        return fillMeta(html, "en", opts.dicts.en, opts.site, version("en"));
      },
    },
    // After the bundle is on disk: the built index.html template (asset tags included) is complete by then.
    writeBundle(out) {
      if (!template || !out.dir) return;
      const dir = join(out.dir, opts.site.msPath.replace(/^\/+|\/+$/g, ""));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "index.html"), fillMeta(template, "ms", opts.dicts.ms, opts.site, version("ms")));
      writeFileSync(join(out.dir, "robots.txt"), robotsTxt(opts.site));
      writeFileSync(join(out.dir, "sitemap.xml"), sitemapXml(opts.site));
    },
  };
}
