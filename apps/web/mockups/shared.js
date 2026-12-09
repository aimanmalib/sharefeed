// Language switch for the mockups: EN default, BM via ?lang=ms or the toggle. Strings live in each page's I18N object.
window.setupLang = function setupLang(dict) {
  const pick = (l) => {
    const t = dict[l] || dict.en;
    document.documentElement.lang = l === "ms" ? "ms" : "en";
    document.querySelectorAll("[data-i]").forEach((el) => { const v = t[el.dataset.i]; if (v != null) el.innerHTML = v; });
    document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === l)));
  };
  document.querySelectorAll(".lang button").forEach((b) => b.addEventListener("click", () => pick(b.dataset.lang)));
  pick(new URLSearchParams(location.search).get("lang") === "ms" ? "ms" : "en");
}
window.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
