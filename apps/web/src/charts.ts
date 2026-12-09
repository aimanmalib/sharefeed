// Canvas drawings. Colours come from the CSS custom properties, so light/dark follow the theme.
import type { ChartPoint } from "./data.ts";

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function fit(cv: HTMLCanvasElement): { cx: CanvasRenderingContext2D; w: number; h: number } {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const cx = cv.getContext("2d")!;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.clearRect(0, 0, w, h);
  return { cx, w, h };
}

function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * Hero ribbon: the token price line, drawn in once; at the multiplier change it fans out into `strands` lines,
 * one per share the token now holds. Plays once, then the strands breathe slowly (none with reduced motion).
 */
export function ribbon(cv: HTMLCanvasElement, samples: { t: number; p: number }[], changeAt: number, strands: number): () => void {
  const a0 = samples[0]!.t;
  const a1 = samples.at(-1)!.t;
  const pmax = Math.max(...samples.map((s) => s.p));
  const pmin = Math.min(...samples.map((s) => s.p));
  const at = (t: number) => {
    for (let i = 0; i < samples.length - 1; i++) {
      const s0 = samples[i]!;
      const s1 = samples[i + 1]!;
      if (t <= s1.t) return s0.p + ((s1.p - s0.p) * (t - s0.t)) / (s1.t - s0.t);
    }
    return samples.at(-1)!.p;
  };
  const start = performance.now();
  let raf = 0;
  let visible = true;
  const io = new IntersectionObserver(([e]) => {
    visible = Boolean(e?.isIntersecting);
    if (visible && !raf) raf = requestAnimationFrame(draw);
  });
  io.observe(cv);

  function draw(now: number) {
    raf = 0;
    const { cx, w, h } = fit(cv);
    const ink = css("--ink");
    const accent = css("--accent");
    const still = reducedMotion();
    const X = (t: number) => 6 + ((t - a0) / (a1 - a0)) * (w - 12);
    const top = 14;
    const band = h * 0.42;
    const Y = (p: number) => top + ((pmax - p) / (pmax - pmin || 1)) * band;
    const prog = still ? 1 : Math.min(1, (now - start) / 1800);
    const tEnd = a0 + (a1 - a0) * (1 - (1 - prog) ** 3);
    const step = (a1 - a0) / 320;

    cx.lineWidth = 2.5;
    cx.lineJoin = "round";
    cx.strokeStyle = ink;
    cx.beginPath();
    for (let t = a0; t <= Math.min(tEnd, changeAt); t += step) {
      const x = X(t);
      const y = Y(at(t));
      t === a0 ? cx.moveTo(x, y) : cx.lineTo(x, y);
    }
    cx.stroke();

    if (tEnd > changeAt) {
      cx.strokeStyle = accent;
      cx.setLineDash([3, 5]);
      cx.lineWidth = 1;
      cx.beginPath();
      cx.moveTo(X(changeAt), 0);
      cx.lineTo(X(changeAt), h);
      cx.stroke();
      cx.setLineDash([]);
      const drift = still ? 0 : now / 1400;
      const ramp = (a1 - a0) * 0.06;
      for (let k = 0; k < strands; k++) {
        cx.strokeStyle = rgba(accent, 0.35 + (0.6 * k) / Math.max(1, strands - 1));
        cx.lineWidth = 1.5;
        cx.beginPath();
        for (let t = changeAt; t <= tEnd; t += step) {
          const f = Math.min(1, (t - changeAt) / ramp);
          const y0 = Y(at(t));
          const y = y0 + f * (h * 0.14 + k * ((h * 0.4) / strands)) + Math.sin(drift + k + t / 90000) * 2 * f;
          t === changeAt ? cx.moveTo(X(t), y0) : cx.lineTo(X(t), Math.min(h - 3, y));
        }
        cx.stroke();
      }
    }
    if (visible && (!still || prog < 1)) raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);
  return () => {
    if (!raf) raf = requestAnimationFrame(draw);
  };
}

/** Line chart: naive share TWAP (ink, thin) vs Sharefeed share TWAP (accent), with the change marked. */
export function twapChart(cv: HTMLCanvasElement, pts: ChartPoint[], changeAt: number, fmtDate: (t: number) => string): void {
  const { cx, w, h } = fit(cv);
  const ink = css("--ink");
  const muted = css("--muted");
  const line = css("--line");
  const accent = css("--accent");
  const mono = css("--mono");
  const padL = 46;
  const padB = 26;
  const t0 = pts[0]!.t;
  const t1 = pts.at(-1)!.t;
  const vmax = Math.max(...pts.map((p) => Math.max(p.naive, p.ours)));
  const top = Math.ceil(vmax / 100) * 100;
  const X = (t: number) => padL + ((t - t0) / (t1 - t0)) * (w - padL - 4);
  const Y = (v: number) => 6 + (1 - v / top) * (h - padB - 6);

  cx.font = `400 11px ${mono}`;
  cx.fillStyle = muted;
  cx.strokeStyle = line;
  cx.lineWidth = 1;
  const ticks = h < 220 ? 2 : 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (top * i) / ticks;
    const y = Y(v);
    cx.beginPath();
    cx.moveTo(padL, y);
    cx.lineTo(w, y);
    cx.stroke();
    cx.textAlign = "right";
    cx.textBaseline = "middle";
    cx.fillText(String(Math.round(v)), padL - 8, y);
  }
  cx.textBaseline = "alphabetic";
  cx.textAlign = "left";
  cx.fillText(fmtDate(t0), padL, h - 6);
  cx.textAlign = "right";
  cx.fillText(fmtDate(t1), w - 2, h - 6);

  cx.strokeStyle = accent;
  cx.setLineDash([3, 5]);
  cx.beginPath();
  cx.moveTo(X(changeAt), 0);
  cx.lineTo(X(changeAt), h - padB);
  cx.stroke();
  cx.setLineDash([]);

  const plot = (key: "naive" | "ours", color: string, width: number) => {
    cx.strokeStyle = color;
    cx.lineWidth = width;
    cx.lineJoin = "round";
    cx.beginPath();
    pts.forEach((p, i) => (i ? cx.lineTo(X(p.t), Y(p[key])) : cx.moveTo(X(p.t), Y(p[key]))));
    cx.stroke();
  };
  plot("naive", ink, 1.5);
  plot("ours", accent, 2.5);
}
