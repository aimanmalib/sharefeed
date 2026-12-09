# 0011 — Fresh GitHub repo after the history rewrite

- Date: 2026-12-10 (MYT)
- Status: accepted
- Supplements: 0010 (step 3, where the rewritten history was pushed)

## Context
ADR 0010 force-pushed the rewritten history, but GitHub keeps serving commits that no ref points to: after the
force-push `repos/aimanmalib/sharefeed/commits/c80492dc` (old HEAD) still answered, and the tree of old commit
`dca059c` still listed `CLAUDE.md` and the build plan. GitHub only drops such commits through its support team or when
the repo itself is replaced ("Removing sensitive data from a repository"). Once the repo is public, anyone with an old
SHA could read the internal notes.

## Decision
1. Rename the old GitHub repo to `aimanmalib/sharefeed-old-history-20261209`, keep it private and archive it. Nothing
   is deleted; it had no forks, issues or pull requests.
2. Create a new private `aimanmalib/sharefeed` and push only the rewritten history (`~/bin/repo-baharu.sh`, which also
   re-adds the repo to the Depot CI app and keeps the push mirror `~/git-tempatan/sharefeed.git`).
3. Check before anything goes public: on `aimanmalib/sharefeed`, `commits/c80492dc`, `commits/c6127cd` and
   `commits/dca059c…` answer 422 "No commit found", and `git/trees/dca059c…` answers "Invalid object requested".
   `git ls-remote origin` = local HEAD.

## Rollback
Rename the new repo away and rename `sharefeed-old-history-20261209` back to `sharefeed` (un-archive first). The old
repo must stay private for good; deleting it is the owner's call, not the build's.
