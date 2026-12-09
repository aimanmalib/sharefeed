// Pure view model: a token snapshot to the strings the page shows. No DOM here, so it is unit-tested.
import { pendingAction, toSharePrice, tokenPrice } from "@sharefeed/sdk";
import type { TokenSnapshot } from "./data.ts";
import { dateText, duration, fixed, multiplierText, type UnitWords } from "./format.ts";

export interface View {
  token: string;
  mult: string;
  multX: string;
  share: string;
  shareRaw?: bigint;
  alert: { key: string; vars: Record<string, string>; hot: boolean };
  pre: string;
}

export function viewOf(s: TokenSnapshot, now: number, warnWindow: number, lang: string, units: UnitWords): View {
  const mult = multiplierText(s.uiMultiplier);
  const shareRaw = s.answer !== undefined && s.answer > 0n ? (toSharePrice(tokenPrice(s.answer), s.uiMultiplier) as bigint) : undefined;
  const pa = pendingAction({ uiMultiplier: s.uiMultiplier, newUIMultiplier: s.newUIMultiplier, effectiveAt: BigInt(s.effectiveAt) }, BigInt(now));
  let alert: View["alert"];
  if (pa.pending) {
    const left = duration(Number(pa.secondsUntil), units);
    const soon = Number(pa.secondsUntil) <= warnWindow;
    const ratio = multiplierText((pa.next * 10n ** 18n) / pa.current);
    alert = soon
      ? { key: "alert.soon", vars: { left, ratio }, hot: true }
      : { key: "alert.pending", vars: { from: mult, to: multiplierText(pa.next), date: dateText(s.effectiveAt, lang, true), left }, hot: false };
  } else if (s.lastChange) {
    alert = {
      key: "alert.noneLast",
      vars: { from: multiplierText(s.lastChange.from), to: multiplierText(s.lastChange.to), date: dateText(s.lastChange.at, lang) },
      hot: false,
    };
  } else {
    alert = { key: "alert.none", vars: {}, hot: false };
  }
  const token = s.answer !== undefined ? fixed(s.answer, s.feedDecimals) : "—";
  const share = shareRaw !== undefined ? fixed(shareRaw, s.feedDecimals) : "—";
  const pre = [
    `answer      ${shareRaw ?? "—"}`,
    `decimals    ${s.feedDecimals}`,
    `description ${s.symbol} share-equivalent`,
    `            (Sharefeed)`,
    `pending     ${pa.pending}`,
  ].join("\n");
  return { token, mult, multX: `×${mult}`, share, ...(shareRaw !== undefined ? { shareRaw } : {}), alert, pre };
}
