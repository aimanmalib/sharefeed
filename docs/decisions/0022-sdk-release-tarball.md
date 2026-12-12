# 0022 — SDK ships as a GitHub release tarball, not on npm

Date: 12 Dec 2026 (MYT)

## Context
Judges and builders could not install `@sharefeed/sdk`: the package exported `./src/index.ts`, so even a git install needed
a TypeScript toolchain, and npm publishing is off for this project (`"private": true` everywhere). The repository became
public on 12 Dec 2026, which allows a GitHub release with an attached asset.

## Decision
- `packages/sdk` builds `dist/` (JS + `.d.ts`) with `tsconfig.build.json` (`rewriteRelativeImportExtensions`; the build
  script also rewrites `.ts` paths in the declarations). Version 0.1.0.
- Workspace code keeps importing `src/` through `exports`; `publishConfig.exports`/`types` point at `dist/`, and pnpm
  applies them when packing. `files` = `dist`, `README.md`. `"private": true` stays: the tarball installs with
  `npm i <url>` and cannot be published by accident.
- `scripts/sdk/pack-check.sh` packs the tarball and installs it in a clean folder outside the repo, then imports the
  package and checks `toSharePrice` against the SNDKc vector. With `SDK_URL=<asset url>` it installs from the release.
- The asset is attached to release `v0.1.0` of `aimanmalib/sharefeed`. Its URL lives in `config/sharefeed.json`
  `web.sdk.installUrl`; empty = no install line. The site (`apps/web/src/builders.ts`) and the three READMEs read or
  quote that value; `tests/sdk-install.test.ts` checks them against config.

## Rollback
Set `web.sdk.installUrl` to `""`, remove the install lines from the READMEs and redeploy the site; the release can be
deleted with `gh release delete v0.1.0`. Packaging changes are inert for the workspace (exports still point at `src/`).
