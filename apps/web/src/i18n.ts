// Page text lives in config/i18n/{en,ms}.json. Elements carry data-i="key"; templated values come from data-v-* attributes
// set by the renderers, so switching language re-renders the same values in the other language.
import en from "../../../config/i18n/en.json";
import ms from "../../../config/i18n/ms.json";
import { tpl, type UnitWords } from "./format.ts";

export type Lang = "en" | "ms";
export type Dict = Record<string, string>;
export const dicts: Record<Lang, Dict> = { en, ms };

let lang: Lang = "en";
export const getLang = (): Lang => lang;

export function t(key: string, vars?: Record<string, string | number>): string {
  const s = dicts[lang][key] ?? dicts.en[key];
  if (s === undefined) throw new Error(`missing i18n key ${key}`);
  // template HTML is ours; values (numbers, chain data, error text) are escaped
  const safe: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars ?? {})) safe[k] = escapeHtml(String(v));
  return tpl(s, safe);
}

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const units = (): UnitWords => ({ d: t("time.d"), h: t("time.h"), m: t("time.m"), s: t("time.s") });

function varsOf(el: HTMLElement): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, val] of Object.entries(el.dataset)) if (k.startsWith("v") && k.length > 1 && val !== undefined) v[k[1]!.toLowerCase() + k.slice(2)] = val;
  return v;
}

/** Fills every [data-i] (innerHTML: strings may hold <b>/<i>), [data-i-label] (aria-label) and the document meta. */
export function apply(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-i]").forEach((el) => (el.innerHTML = t(el.dataset.i!, varsOf(el))));
  root.querySelectorAll<HTMLElement>("[data-i-label]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.iLabel!, varsOf(el))));
  document.title = t("meta.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("meta.description"));
}

/** Sets a key and its values on an element, then renders it. */
export function setText(el: HTMLElement | null, key: string, vars: Record<string, string | number> = {}, attr: "text" | "label" = "text"): void {
  if (!el) return;
  for (const k of Object.keys(el.dataset)) if (k.startsWith("v") && k.length > 1) delete el.dataset[k];
  for (const [k, v] of Object.entries(vars)) el.dataset["v" + k[0]!.toUpperCase() + k.slice(1)] = String(v);
  if (attr === "label") {
    el.dataset.iLabel = key;
    el.setAttribute("aria-label", t(key, vars));
  } else {
    el.dataset.i = key;
    el.innerHTML = t(key, vars);
  }
}

export function setLang(next: Lang): void {
  lang = next;
  document.documentElement.lang = next;
  apply();
  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === next)));
  try {
    localStorage.setItem("sharefeed.lang", next);
  } catch {
    /* storage blocked: language still switches for this view */
  }
  syncPath(next);
  document.dispatchEvent(new CustomEvent("langchange"));
}

/** Language from the address: `/ms/` is the BM page, `/` the English one. */
export function pathLang(pathname: string): Lang | null {
  if (/^\/ms(\/|$)/.test(pathname)) return "ms";
  return pathname === "/" || pathname === "/index.html" ? "en" : null;
}

/** On `/` or `/ms/`, keep the address on the chosen language so a shared or reloaded link opens the same page. */
export function langPath(pathname: string, next: Lang): string | null {
  if (pathLang(pathname) === null) return null;
  return next === "ms" ? "/ms/" : "/";
}

function syncPath(next: Lang): void {
  const target = langPath(location.pathname, next);
  if (!target || target === location.pathname) return;
  try {
    const q = new URLSearchParams(location.search);
    q.delete("lang");
    const qs = q.toString();
    history.replaceState(history.state, "", `${target}${qs ? `?${qs}` : ""}${location.hash}`);
  } catch {
    /* history blocked (sandboxed frame): the page still switches */
  }
}

export function initialLang(): Lang {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "ms" || q === "en") return q;
  if (pathLang(location.pathname) === "ms") return "ms";
  try {
    const s = localStorage.getItem("sharefeed.lang");
    if (s === "ms" || s === "en") return s;
  } catch {
    /* ignore */
  }
  return navigator.language.toLowerCase().startsWith("ms") ? "ms" : "en";
}
