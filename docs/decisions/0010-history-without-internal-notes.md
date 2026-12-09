# 0010 — Rewrite history so internal notes never reach the public repo

- Date: 2026-12-10 (MYT)
- Status: accepted

## Context
The repo becomes public through the owner's publishing gate before submission. Until P19a the tree tracked the build
plan (`docs/PELAN-*.md`) and agent notes (`CLAUDE.md`); P19a removed them from the tree, but every older commit still
carried them. The repo is private, has one branch, no forks and no pull requests, so rewriting it costs no one else a ref.

## Decision
1. `git filter-repo --invert-paths --path CLAUDE.md --path-glob 'docs/PELAN-*.md'` (git-filter-repo a40bce548d2c) on a
   fresh `--no-local` mirror clone in a temp folder. 24 commits became 21: three touched only those files and are gone.
2. The rewritten HEAD tree equals the old HEAD tree (`git diff --stat` empty), so the product did not change.
3. `git push --force-with-lease=main:<old HEAD>` to `origin` (GitHub and the local mirror `~/git-tempatan/sharefeed.git`),
   then the working copy reset to `origin/main` from a clean status.
4. Commit SHAs quoted in older docs (BUILD-LOG, ADRs, deploy image tags such as `e06d350-…`) refer to the old history.
   They stay as written; the old → new map for the last commits is in BUILD-LOG 2026-12-10 01:20.
5. The jury README is written now (it was a placeholder) so `gilap readme --profil kod` passes before anything goes public.

## Rollback
The old history is still in the local reflog of `~/sharefeed` (old HEAD `c80492d`) until git gc prunes it:
`git push --force origin c80492d:main` restores it. Never do that after the repo is public.
