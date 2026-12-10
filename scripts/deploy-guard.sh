#!/bin/bash
# Refuses a manual production deploy (`npm run deploy`) unless the checkout is exactly what main is:
#   - no uncommitted or untracked files (they would ship without being in git);
#   - HEAD == origin/main after a fetch (another worktree or an old branch would roll production back:
#     audit P1-7, 10/12/2026, ~/metatft-web was 193 commits behind with 63 files edited).
# The normal path is a push to main: CI tests and deploys it.
#
# Emergency override (hotfix while CI is down, deploy from a branch on purpose):
#   ALLOW_UNSAFE_DEPLOY=1 npm run deploy
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "${ALLOW_UNSAFE_DEPLOY:-}" = "1" ]; then
  echo "deploy guard: ALLOW_UNSAFE_DEPLOY=1, skipping the clean-tree / origin/main checks" >&2
  exit 0
fi

fail() {
  echo "deploy guard: $1" >&2
  echo "  Push to main and let CI deploy, or override on purpose: ALLOW_UNSAFE_DEPLOY=1 npm run deploy" >&2
  exit 1
}

dirty=$(git status --porcelain --untracked-files=normal)
if [ -n "$dirty" ]; then
  count=$(printf '%s\n' "$dirty" | wc -l | tr -d ' ')
  printf '%s\n' "$dirty" | head -10 >&2
  fail "the working tree has $count uncommitted or untracked file(s)."
fi

git fetch --quiet origin main || fail "could not fetch origin/main to compare (offline?)."
head=$(git rev-parse HEAD)
main=$(git rev-parse origin/main)
if [ "$head" != "$main" ]; then
  fail "HEAD ${head:0:12} is not origin/main ${main:0:12}."
fi
echo "deploy guard: clean tree at origin/main ${main:0:12}"
