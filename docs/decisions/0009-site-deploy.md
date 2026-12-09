# 0009 — Demo site deploy: static nginx behind the host's traefik

- Date: 2026-12-10 (MYT)
- Status: accepted

## Context
P6 puts the P5 demo site (`apps/web`, ADR 0008) on `sharefeed.sasateguh.com`. The site is fully static (Vite build, reads
Base mainnet and Base Sepolia from the visitor's browser), so no app server is needed. The host runs traefik
(`coolify-proxy`) with a letsencrypt HTTP-01 resolver on the shared `coolify` network, and Cloudflare in front
(orange). Cloudflare injects a beacon into HTML without `no-transform` and rewrites cache headers for `.css`/`.js`.
Link previews (X, WhatsApp, Facebook) need an absolute `og:image` under ~300 KB and no `Disallow: /`.

## Decision
- **Image:** `Dockerfile` two stages — `node:22-alpine` builds `@sharefeed/web` and generates `headers.conf`, `nginx:alpine`
  serves `apps/web/dist` on 8080 (`/healthz` for health). Built by `deploy/deploy.sh` from a clean `git archive` of HEAD
  through `~/bin/bina-imej.sh` (Depot); `.dockerignore` keeps `.env`, `state/`, `deploy/hos.env` out of any build.
- **Container:** `deploy/compose.yaml`, one service `sharefeed-web` (prefixed: compose names are global aliases on the shared
  network), read-only root with tmpfs, 0.25 CPU / 128 MB, no published port.
- **Route:** `deploy/traefik.yaml.tmpl` copied into the proxy's dynamic folder as `sharefeed.yaml`; https router with the
  letsencrypt resolver and `compress`, http → https redirect. `deploy.sh` refuses to start when the name does not resolve
  (HTTP-01: one failing name breaks certificates for the router).
- **DNS:** A record `sharefeed.sasateguh.com`, proxied, same address as `ruangvr.sasateguh.com`, created with
  `~/ops/cloudflare/cf-dns.py` (allow-list entry `8e25f8865` in `~/ops`; undo file in `~/ops/cloudflare/rekod/`).
- **Headers:** `scripts/site/headers.mjs` writes the nginx header snippet at image build: CSP with `script-src 'self'` + the
  sha256 of each inline script in the built pages, `connect-src` = every RPC host in `config/sharefeed.json` `rpc.*` + the
  Blockscout API + `web.site.extraConnect`; no `unsafe-inline`, no wildcard. Pages `no-cache, no-transform`; `/assets/`
  immutable for a year. The snippet is included in every location that adds headers.
- **Pages and meta:** `apps/web/build/site-meta.ts` (Vite plugin) fills `%SF_*%` placeholders in `index.html` from
  `config/i18n` and `config/sharefeed.json` `web.site`, writes the BM page at `/ms/` (own `lang`, title, description,
  `og:locale`, preview card), `robots.txt` (all crawlers allowed) and `sitemap.xml` with hreflang. The site also reads the
  language from the address and keeps `/` ↔ `/ms/` in step with the switch.
- **Preview cards:** `apps/web/public/og.jpg` (EN) and `og-ms.jpg` (BM) are the real site's first screen at 1200×630,
  captured offline with the recorded values by `scripts/site/og-capture.mjs` (size cap and JPEG quality from
  `web.site.ogCapture`), linked with `?v=<content hash>`.
- **Rollback:** each deploy keeps the replaced image in the stopped container `sharefeed-pegang-undur`
  (`--network none --restart no`); `deploy/deploy.sh --rollback` runs it again. Only the current and previous
  `sharefeed:*` images are kept.

## Rollback
- Site: `deploy/deploy.sh --rollback` (previous image). Take the site down entirely: `docker rm -f sharefeed-web
  sharefeed-pegang-undur`, `docker exec coolify-proxy rm /traefik/dynamic/sharefeed.yaml`, `docker rmi` the `sharefeed:*`
  images, then `python3 ~/ops/cloudflare/cf-dns.py undur ~/ops/cloudflare/rekod/sharefeed.sasateguh.com-dns-20261209T165611Z.json`.
- Code: revert the P6 commit; the site then builds without the meta plugin and the `/ms/` page (BM stays on `?lang=ms`).
