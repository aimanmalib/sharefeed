import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import en from "../config/i18n/en.json" with { type: "json" };
import ms from "../config/i18n/ms.json" with { type: "json" };

// Offline: every request that leaves the preview server is refused, so the page must fall back to recorded values.
// Refused requests show up as "Failed to load resource" console lines; those are expected, anything else is not.
async function open(page: Page, query = ""): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR_FAILED|access control checks|Load failed/i.test(m.text())) errors.push(m.text());
  });
  await page.route(/^(?!http:\/\/127\.0\.0\.1:4317\/).*/, (r) => r.abort());
  await page.goto(`/${query}`);
  await expect(page.locator("#eq-share")).not.toHaveText("");
  return errors;
}

async function noOverflow(page: Page): Promise<void> {
  for (const y of [0, 900, 2400, 99999]) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(o.sw, `scrollWidth at y=${y}`).toBeLessThanOrEqual(o.cw);
  }
}

const strip = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\{\w+\}/g, "").trim();

test("English page: recorded values, no overflow, clean console", async ({ page }) => {
  const errors = await open(page, "?lang=en");
  await expect(page.locator("h1")).toHaveText(en["hero.h1"]);
  // the hero division is consistent: token / multiplier = share (shape, not a fixed price)
  const [tok = "", mult = "", share = ""] = await Promise.all(["#eq-token", "#eq-mult", "#eq-share"].map((s) => page.locator(s).innerText()));
  expect(tok).toMatch(/^\d[\d,]*\.\d{2}$/);
  expect(share).toMatch(/^\d[\d,]*\.\d{2}$/);
  const n = (x: string) => Number(x.replace(/,/g, ""));
  expect(Math.abs(n(tok) / n(mult) - n(share))).toBeLessThan(0.02);
  // no template placeholder left anywhere
  expect(await page.locator("body").innerText()).not.toMatch(/\{[a-z]\w*\}/i);
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("Malay page: every text node comes from ms.json", async ({ page }) => {
  const errors = await open(page, "?lang=ms");
  await expect(page.locator("html")).toHaveAttribute("lang", "ms");
  await expect(page.locator("h1")).toHaveText(ms["hero.h1"]);
  await expect(page.locator("#twap h2")).toHaveText(ms["twap.h"]);
  await expect(page.locator("#not li").first()).toHaveText(strip(ms["not.1"]));
  expect(await page.locator("body").innerText()).not.toContain(en["hero.lede"].slice(0, 40));
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("BM page at /ms/: own meta, and the switch keeps the address on the chosen language", async ({ page }) => {
  const errors = await open(page, "ms/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ms");
  await expect(page.locator("h1")).toHaveText(ms["hero.h1"]);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "ms_MY");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/og-ms\.jpg\?v=[0-9a-f]{10}$/);
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page).toHaveURL(/127\.0\.0\.1:4317\/$/);
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page).toHaveURL(/\/ms\/$/);
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test("language and theme switches; token picker; offline fallback message", async ({ page }) => {
  await open(page, "?lang=en");
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.locator("h1")).toHaveText(ms["hero.h1"]);
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.locator("h1")).toHaveText(en["hero.h1"]);

  const before = await page.locator("html").getAttribute("data-theme");
  await page.locator("#theme").click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", before ?? "");

  await page.locator('#picker button[data-sym="NVDAc"]').click();
  await expect(page.locator('#picker button[data-sym="NVDAc"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#reader [data-f="share"]')).toHaveText(/^\d[\d,]*\.\d{2}$/);
  // mainnet is unreachable here, so the reader must say it shows recorded values
  await expect(page.locator('#reader [data-f="err"]')).toBeVisible({ timeout: 15_000 });
  await noOverflow(page);
});

test("screenshots (light + dark, EN + BM) for the evidence folder", async ({ page }, info) => {
  test.skip(!process.env.SHOTS, "set SHOTS=1 to write screenshots");
  const dir = process.env.SHOTS_DIR ?? "evidence/shots";
  mkdirSync(dir, { recursive: true });
  for (const lang of ["en", "ms"] as const) {
    for (const theme of ["light", "dark"] as const) {
      await page.addInitScript((t) => localStorage.setItem("sharefeed.theme", t), theme);
      await open(page, `?lang=${lang}`);
      await page.waitForTimeout(2200); // hero ribbon draws in
      await page.screenshot({ path: `${dir}/${info.project.name}-${lang}-${theme}.jpg`, fullPage: true, type: "jpeg", quality: 70 });
    }
  }
});
