// Caption helpers for the demo videos (P7, v2). Pure: cues [{ start, end, text }] in seconds ↔ WebVTT / SubRip text, and the
// caption box CSS shared by the recorder (record-demo.mjs) and the v2 caption re-burn (v2-caption.mjs).
function stamp(s, sep) {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
}

export function toVtt(cues) {
  return `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, ".")} --> ${stamp(c.end, ".")}\n${c.text}\n`).join("\n")}`;
}

export function toSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${c.text}\n`).join("\n");
}

export function parseSrt(text) {
  const sec = (t) => {
    const [h, m, rest] = t.trim().split(":");
    const [s, ms] = rest.split(",");
    return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
  };
  return text
    .replace(/\r/g, "")
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split("\n");
      const [a, b] = lines[1].split("-->");
      return { start: sec(a), end: sec(b), text: lines.slice(2).join("\n") };
    });
}

// The burned caption box: bottom-centred (or near the top with class "top"), ink background, accent bar on the left.
export function captionCss(caption) {
  return `#vid-cap{position:fixed;left:50%;bottom:56px;transform:translateX(-50%);z-index:2147483647;max-width:${caption.maxWidthPx}px;
 background:#181818;color:#fafafa;font:600 ${caption.fontPx}px/1.3 Figtree,system-ui,sans-serif;padding:18px 30px;border-radius:14px;
 border-left:8px solid #ff2f00;box-shadow:0 10px 40px rgba(0,0,0,.35);text-align:left}
#vid-cap.top{top:120px;bottom:auto}`;
}
