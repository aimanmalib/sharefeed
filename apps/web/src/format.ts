// Pure formatting helpers: bigint fixed-point to text (no float for prices), templates, durations.

/** Fixed-point integer `raw` with `decimals` to a grouped string with `dp` places, rounded down. */
export function fixed(raw: bigint, decimals: number, dp = 2): string {
  const neg = raw < 0n;
  const abs = neg ? -raw : raw;
  const scaled = decimals >= dp ? abs / 10n ** BigInt(decimals - dp) : abs * 10n ** BigInt(dp - decimals);
  const s = scaled.toString().padStart(dp + 1, "0");
  const int = s.slice(0, s.length - dp).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + (dp > 0 ? `${int}.${s.slice(s.length - dp)}` : int);
}

/** WAD multiplier (1e18 = 1 share per token) as text: whole numbers plain, others to 6 places with trailing zeros cut. */
export function multiplierText(wad: bigint): string {
  const WAD = 10n ** 18n;
  if (wad % WAD === 0n) return (wad / WAD).toString();
  return fixed(wad, 18, 6).replace(/0+$/, "");
}

/** Replaces {name} in a template. Unknown names stay visible so a missing value is noticed. */
export function tpl(s: string, vars: Record<string, string | number> = {}): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export type UnitWords = { d: string; h: string; m: string; s: string };

/** Seconds to the two largest units, e.g. "1 d 4 h" (unit templates from i18n). */
export function duration(seconds: number, w: UnitWords): string {
  const s = Math.max(0, Math.floor(seconds));
  const parts: [number, string][] = [
    [Math.floor(s / 86400), w.d],
    [Math.floor((s % 86400) / 3600), w.h],
    [Math.floor((s % 3600) / 60), w.m],
    [s % 60, w.s],
  ];
  const first = parts.findIndex(([n]) => n > 0);
  if (first === -1) return tpl(w.s, { n: 0 });
  return parts
    .slice(first, first + 2)
    .filter(([n]) => n > 0)
    .map(([n, t]) => tpl(t, { n }))
    .join(" ");
}

/** Unix seconds to a short date in the page language, UTC. */
export function dateText(unix: number, lang: string, withTime = false): string {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  if (withTime) Object.assign(opts, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" });
  return new Intl.DateTimeFormat(lang === "ms" ? "ms-MY" : "en-GB", opts).format(new Date(unix * 1000));
}
