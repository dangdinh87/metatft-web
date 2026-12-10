#!/bin/bash
# Prints "true" when the CI deploy must run `wrangler d1 migrations apply`, "false" when it can skip it (the reason
# goes to stderr). Skipping keeps D1 out of a deploy that adds no migration: on 08/12/2026 the step was blocked
# 4 minutes by "D1 DB is overloaded" with nothing to apply (audit P3-27).
#
#   scripts/ci-migrations-needed.sh <live-sha> [<head>]
#
# live = head commit of the last successful CI/CD run on main (ci-cd.yml looks it up), i.e. what production
# runs. Not the push's github.event.before: a push whose run failed or was cancelled never applied its
# migration, and the next push's range would not contain it.
# "true" when migrations/ changed between live and head, or when that cannot be told: no live commit found
# (lookup failed, first run), all zeros, a commit no longer fetchable (force push), any git error.
set -uo pipefail
BEFORE="${1:-}"
HEAD="${2:-HEAD}"

apply() {
  echo "migrations: $1: apply" >&2
  echo true
  exit 0
}

if [ -z "$BEFORE" ] || [[ "$BEFORE" =~ ^0+$ ]]; then apply "no previous commit for this run"; fi
if ! git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
  # Shallow CI checkout: fetch just that commit (its tree is all the diff needs)
  git fetch --quiet --no-tags --depth=1 origin "$BEFORE" 2>/dev/null || true
fi
git cat-file -e "$BEFORE^{commit}" 2>/dev/null || apply "previous commit ${BEFORE:0:12} not found"
changed=$(git diff --name-only "$BEFORE" "$HEAD" -- migrations/ 2>/dev/null) || apply "git diff failed"
if [ -n "$changed" ]; then
  apply "changed since ${BEFORE:0:12}: $(printf '%s' "$changed" | tr '\n' ' ')"
fi
echo "migrations: no change under migrations/ since ${BEFORE:0:12}: skip" >&2
echo false
