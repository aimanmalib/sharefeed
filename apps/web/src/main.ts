import "./styles.css";
import { checkpointCallers, hasWallet, shortReason, readLive, readSepoliaFeeds, sendCheckpoint, type SepoliaFeed } from "./chain.ts";
import { ribbon, twapChart } from "./charts.ts";
import { cfg, changeTimestamp, deployment, recordedSnapshot, ribbonSamples, tokens, twapCompare, twapSeries, type Address, type TokenSnapshot } from "./data.ts";
import { dateText, duration, fixed, multiplierText } from "./format.ts";
import { apply, getLang, initialLang, setLang, setText, t, units } from "./i18n.ts";
import { viewOf } from "./view.ts";

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)];
const nowS = () => Math.floor(Date.now() / 1000);

const state = {
  selected: cfg.web.defaultToken,
  snaps: new Map<string, TokenSnapshot>(),
  errors: new Map<string, string>(),
  sepolia: [] as SepoliaFeed[],
  sepoliaError: "",
  count: undefined as { outside: number; project: number } | undefined,
  countError: "",
};

const snap = (sym: string) => state.snaps.get(sym) ?? recordedSnapshot(sym);

/* ---------- hero ---------- */
function renderHero(): void {
  const s = snap(cfg.web.heroToken);
  const v = viewOf(s, nowS(), cfg.alerts.warningWindowSeconds, getLang(), units());
  $("#eq-token")!.textContent = v.token;
  $("#eq-mult")!.textContent = v.mult;
  $("#eq-share")!.textContent = v.share;
  setText($("#eq"), "hero.eqLabel", { token: v.token, mult: v.mult, share: v.share }, "label");
  setText($("#cap-token"), "hero.capToken", { token: v.token, symbol: s.symbol });
  setText($("#cap-mult"), "hero.capMult", { mult: v.mult });
  setText($("#cap-share"), "hero.capShare", { share: v.share, ticker: s.ticker });
  const rs = ribbonSamples();
  const mult = multiplierText(recordedSnapshot(cfg.web.heroToken).uiMultiplier);
  setText($("#ribbon"), "hero.ribbonLabel", { symbol: s.symbol, mult }, "label");
  setText($("#leg-token"), "hero.legToken", { symbol: s.symbol, from: dateText(rs[0]!.t, getLang()), to: dateText(rs.at(-1)!.t, getLang()) });
  setText($("#leg-share"), "hero.legShare", { mult, at: dateText(changeTimestamp, getLang(), true) });
}

/* ---------- product screens (hero frames + reader) ---------- */
function srcLine(s: TokenSnapshot): [string, Record<string, string>] {
  return s.live
    ? ["src.live", { block: s.block.toLocaleString("en-US") }]
    : ["src.recorded", { date: dateText(s.at, getLang()), block: s.block.toLocaleString("en-US") }];
}

function fillProduct(root: ParentNode, s: TokenSnapshot): void {
  const v = viewOf(s, nowS(), cfg.alerts.warningWindowSeconds, getLang(), units());
  for (const el of $$("[data-f]", root)) {
    const f = el.dataset.f!;
    if (f === "token" || f === "share" || f === "mult" || f === "multX" || f === "pre") el.textContent = v[f];
    else if (f === "alert") setText(el, v.alert.key, v.alert.vars);
    else if (f === "alertBox") el.classList.toggle("hot", v.alert.hot);
    else if (f === "src") setText(el, ...srcLine(s));
    else if (f === "updated") {
      if (s.updatedAt) setText(el, "try.updated", { ago: t("time.ago", { t: duration(nowS() - s.updatedAt, units()) }) });
      else setText(el, "try.noFeed");
    } else if (f === "chips") {
      el.innerHTML = "";
      for (const tok of tokens.tokens.slice(0, 3)) {
        const c = document.createElement("span");
        c.className = "chip" + (tok.symbol === s.symbol ? " on" : "");
        c.textContent = tok.symbol;
        el.append(c);
      }
    } else if (f === "err") {
      const e = state.errors.get(s.symbol);
      el.hidden = !e;
      if (e) setText(el, "try.error", { reason: e, date: dateText(recordedSnapshot(s.symbol).at, getLang()) });
    }
  }
}

function renderProduct(): void {
  fillProduct($(".stage")!, snap(state.selected));
  fillProduct($("#reader")!, snap(state.selected));
  $$("#picker button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sym === state.selected)));
}

async function load(sym: string): Promise<void> {
  const reader = $("#reader")!;
  reader.setAttribute("aria-busy", "true");
  ($("#refresh") as HTMLButtonElement).disabled = true;
  try {
    state.snaps.set(sym, await readLive(sym));
    state.errors.delete(sym);
  } catch (err) {
    state.errors.set(sym, shortReason(err));
  } finally {
    reader.removeAttribute("aria-busy");
    ($("#refresh") as HTMLButtonElement).disabled = false;
  }
  if (sym === state.selected) renderProduct();
  if (sym === cfg.web.heroToken) renderHero();
}

function buildPicker(): void {
  const p = $("#picker")!;
  for (const tok of tokens.tokens) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.sym = tok.symbol;
    b.textContent = tok.symbol;
    b.addEventListener("click", () => {
      state.selected = tok.symbol;
      renderProduct();
      if (!state.snaps.get(tok.symbol)?.live) void load(tok.symbol);
    });
    p.append(b);
  }
  $("#refresh")!.addEventListener("click", () => void load(state.selected));
}

/* ---------- TWAP ---------- */
function renderTwap(): void {
  const c = twapCompare(BigInt(cfg.web.chart.compareWindowSeconds));
  const d = cfg.b20.tokenDecimals;
  const days = Math.round(Number(c.window) / 86400);
  setText($("#twap-p"), "twap.p", { days, before: fixed(c.before, d), after: fixed(c.after, d) });
  $("#twap-naive")!.textContent = fixed(c.naive, d);
  $("#twap-ours")!.textContent = fixed(c.ours, d);
  setText($("#twap-naive-l"), "twap.naive", { days });
  setText($("#twap-ours-l"), "twap.ours", { days });
  const cdays = Math.round(cfg.web.chart.windowSeconds / 86400);
  const rs = ribbonSamples();
  setText($("#twap-chart"), "twap.chartLabel", { days: cdays, symbol: cfg.web.heroToken }, "label");
  setText($("#twap-note"), "twap.note", { symbol: cfg.web.heroToken, from: dateText(rs[0]!.t, getLang()), to: dateText(rs.at(-1)!.t, getLang()) });
  drawTwap();
}
const series = twapSeries(BigInt(cfg.web.chart.windowSeconds));
const drawTwap = () => twapChart($<HTMLCanvasElement>("#twap-chart")!, series, changeTimestamp, (x) => dateText(x, getLang()));

/* ---------- Sepolia ---------- */
const explorer = deployment.explorer;
function renderSepolia(): void {
  const box = $("#feeds")!;
  box.innerHTML = "";
  const failed = state.sepolia.filter((f) => !f.state);
  const reason = state.sepoliaError || failed[0]?.error;
  if (reason && (state.sepoliaError || failed.length === state.sepolia.length)) {
    // one short line instead of a row per feed when the network did not answer
    const p = document.createElement("p");
    p.className = "fine sep-err";
    setText(p, "sep.error", { reason });
    box.append(p);
  }
  for (const f of state.sepolia) {
    const row = document.createElement("div");
    row.className = "feed";
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = f.state?.description ?? f.name;
    if (f.name === cfg.sepoliaDemo.replay.symbol) {
      const sm = document.createElement("small");
      setText(sm, "sep.replay", { symbol: cfg.sepoliaDemo.replay.feedOf });
      name.append(sm);
    }
    const ans = document.createElement("div");
    const pen = document.createElement("div");
    for (const [el, key] of [[ans, "sep.answer"], [pen, "sep.pending"]] as const) {
      const l = document.createElement("div");
      l.className = "lbl";
      setText(l, key);
      el.append(l);
    }
    const av = document.createElement("div");
    av.className = "val";
    const pv = document.createElement("div");
    pv.className = "val";
    av.textContent = "—";
    pv.textContent = "—";
    if (f.state) {
      const sp = f.state.sharePrice;
      if (sp.ok) av.textContent = fixed(sp.value as bigint, f.state.decimals);
      else setText(av, "sep.revert", { name: sp.error });
      const pa = f.state.pending;
      if (pa.pending) {
        pv.classList.add("hot");
        setText(pv, "sep.pendingYes", { to: multiplierText(pa.next), left: duration(Number(pa.secondsUntil), units()) });
      } else setText(pv, "sep.pendingNo");
    }
    ans.append(av);
    pen.append(pv);
    const a = document.createElement("a");
    a.href = `${explorer}/address/${f.shareFeed}`;
    a.target = "_blank";
    a.rel = "noopener";
    setText(a, "sep.open");
    row.append(name, ans, pen, a);
    box.append(row);
  }
}

function renderCount(): void {
  const el = $("#count")!;
  if (state.count) setText(el, "count.value", { n: state.count.outside });
  else if (state.countError) setText(el, "count.error", { reason: state.countError });
  else el.textContent = "…";
  setText($("#count-note"), "count.note", { wallets: cfg.sepoliaDemo.projectWallets.map((w) => w.address).join(", ") });
}

async function loadSepolia(): Promise<void> {
  try {
    state.sepolia = await readSepoliaFeeds(cfg.web.sepoliaFeeds);
    state.sepoliaError = "";
  } catch (err) {
    state.sepoliaError = shortReason(err);
  }
  renderSepolia();
  const twaps = Object.values(deployment.contracts).map((c) => c.twap as Address);
  try {
    state.count = await checkpointCallers([...new Set(twaps)]);
  } catch (err) {
    state.countError = shortReason(err);
  }
  renderCount();
}

function setupCheckpoint(): void {
  const btn = $<HTMLButtonElement>("#cp-btn")!;
  const status = $("#cp-status")!;
  const twap = (deployment.contracts as Record<string, { twap: string }>)[cfg.web.checkpointToken]!.twap as Address;
  btn.addEventListener("click", async () => {
    if (!hasWallet()) return setText(status, "cp.noWallet");
    btn.disabled = true;
    setText(status, "cp.wait");
    try {
      const hash = await sendCheckpoint(twap);
      setText(status, "cp.sent", { hash });
      const a = document.createElement("a");
      a.href = `${explorer}/tx/${hash}`;
      a.target = "_blank";
      a.rel = "noopener";
      setText(a, "sep.open");
      status.append(" ", a);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setText(status, msg === "no-wallet" ? "cp.noWallet" : "cp.fail", { reason: msg.split("\n")[0]!.slice(0, 140) });
    } finally {
      btn.disabled = false;
    }
  });
}

/* ---------- builders ---------- */
function renderCode(): void {
  const sf = (deployment.contracts as Record<string, { shareFeed: string }>).SNDKc!.shareFeed;
  $("#code-sol")!.textContent = `ShareFeed feed = ShareFeed(${sf});

// share-equivalent price; reverts StalePrice
// instead of serving an old one
(, int256 sharePrice, , uint256 updatedAt, ) =
  feed.latestRoundData();

// reverts when a multiplier change is this close
feed.assertNoActionWithin(1 days);`;
  $("#code-ts")!.textContent = `import { readToken, pendingAction, toSharePrice }
  from "@sharefeed/sdk";

const t = await readToken(client, "${tokens.tokens.find((x) => x.symbol === "SNDKc")!.address}");
const share = toSharePrice(tokenAnswer, t.uiMultiplier);
const next = pendingAction(t, now);`;
  $<HTMLAnchorElement>("#repo")!.href = cfg.web.repoUrl;
}

/* ---------- shell ---------- */
function setupShell(): void {
  $$("[data-lang]").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang as "en" | "ms")));
  $("#theme")!.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("sharefeed.theme", next);
    } catch {
      /* ignore */
    }
    redraw();
  });
}

let wakeRibbon = () => {};
function redraw(): void {
  wakeRibbon();
  drawTwap();
}

function renderAll(): void {
  apply();
  renderHero();
  renderProduct();
  renderTwap();
  renderSepolia();
  renderCount();
}

setupShell();
buildPicker();
renderCode();
setupCheckpoint();
setLang(initialLang());
renderAll();
document.addEventListener("langchange", renderAll);
wakeRibbon = ribbon($<HTMLCanvasElement>("#ribbon")!, ribbonSamples(), changeTimestamp, Number(recordedSnapshot(cfg.web.heroToken).uiMultiplier / 10n ** 18n));
let rt = 0;
addEventListener("resize", () => {
  clearTimeout(rt);
  rt = window.setTimeout(redraw, 120);
});
void load(cfg.web.heroToken).then(() => loadSepolia());
setInterval(() => {
  if (document.visibilityState === "visible") void load(state.selected);
}, cfg.web.refreshSeconds * 1000);
