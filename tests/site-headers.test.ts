import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import cfg from "../config/sharefeed.json" with { type: "json" };
// @ts-expect-error plain ESM script without type declarations
import { connectOrigins, csp, headersConf, inlineScriptHashes } from "../scripts/site/headers.mjs";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("site security headers", () => {
  it("hashes inline scripts and skips external ones", () => {
    const hashes = inlineScriptHashes(['<script>a()</script><script type="module" src="/x.js"></script>', "<script>a()</script>"]);
    // sha256("a()") in base64, once for the two identical snippets
    expect(hashes).toEqual(["'sha256-qVpDBgj7bpq5hMAcGp3AOc79J3Y1Z4HvySTwKrWDoy4='"]);
  });
  it("covers the inline theme script of the real page", () => {
    const page = read("../apps/web/index.html");
    expect(inlineScriptHashes([page])).toHaveLength(1);
    expect(csp(cfg, [page])).toContain(inlineScriptHashes([page])[0]);
  });
  it("allows every configured RPC host and the Blockscout API, nothing wider", () => {
    const origins: string[] = connectOrigins(cfg);
    for (const u of [cfg.rpc.baseMainnet.primary, ...cfg.rpc.baseMainnet.fallbacks, cfg.rpc.baseSepolia.primary, cfg.web.blockscoutApi]) {
      expect(origins).toContain(new URL(u).origin);
    }
    const policy: string = csp(cfg, []);
    expect(policy).not.toMatch(/\*|unsafe-inline|unsafe-eval/);
    expect(policy).toContain("frame-ancestors 'none'");
  });
  it("emits one always-sent header per line", () => {
    const conf: string = headersConf(cfg, ["<script>x</script>"]);
    expect(conf.match(/^add_header .* always;$/gm)).toHaveLength(6);
  });
});

describe("nginx and image files", () => {
  const nginx = read("../deploy/nginx/default.conf");
  it("every location that sets headers also includes the security headers", () => {
    const blocks = nginx.split(/\n\s*location /).slice(1);
    for (const b of blocks.filter((x) => x.includes("add_header"))) expect(b).toContain("include /etc/nginx/sharefeed/headers.conf;");
  });
  it("pages are not transformed by the CDN and hashed assets are immutable", () => {
    expect(nginx).toMatch(/location \/ \{[^}]*no-cache, no-transform/);
    expect(nginx).toMatch(/location \/assets\/ \{[^}]*immutable/);
  });
  it("compose names carry the project prefix and the image is never built from secrets", () => {
    const compose = read("../deploy/compose.yaml");
    expect(compose).toMatch(/^ {2}sharefeed-web:$/m);
    expect(compose).toContain("container_name: sharefeed-web");
    const ignore = read("../.dockerignore").split("\n");
    for (const p of [".env", ".env.*", "state/", "deploy/hos.env"]) expect(ignore).toContain(p);
  });
});
