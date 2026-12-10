#!/bin/bash
# Build + deploy MetaTFT to Cloudflare (Worker "metatft-web" → metatft.cc), then ping the Telegram
# deploy bot through the shared ~/.local/bin/deploy-notify (bot token + chat id live in
# ~/.config/deploy-notify/env, never in this repo).
#
#   npm run deploy                 # build, deploy, notify
#   npm run deploy -- "note"       # same, with a note line in the Telegram message
#
# Refuses a dirty tree or a HEAD other than origin/main (scripts/deploy-guard.sh); the usual way to ship
# is a push to main (CI tests, then deploys). Override on purpose: ALLOW_UNSAFE_DEPLOY=1 npm run deploy
# The Worker version is tagged with the commit (and "-dirty" for an overridden dirty tree) and carries
# the commit subject, so `npx wrangler versions list` says what each version is.
#
# New D1 migration? Apply it first: npx wrangler d1 migrations apply metatft-db --remote
set -euo pipefail
export PATH="$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")/.."

NOTE="${1:-}"
START=$(date +%s)

bash scripts/deploy-guard.sh

# Version annotations (commit SHA + subject, within Cloudflare's length limits)
TAG=$(node scripts/worker-version-meta.mjs tag)
MESSAGE=$(node scripts/worker-version-meta.mjs message)

npm run build

LOG=$(mktemp)
trap 'rm -f "$LOG"' EXIT
npx wrangler deploy --tag "$TAG" --message "$MESSAGE" 2>&1 | tee "$LOG"
VERSION=$(grep -oE 'Current Version ID: [0-9a-f-]+' "$LOG" | awk '{print $4}' | head -1)

NOTIFY="$HOME/.local/bin/deploy-notify"
# Account id stays out of the repo: read it from the gitignored .env.local for the dashboard link
CF_ACCOUNT_ID=$(grep -E '^CLOUDFLARE_ACCOUNT_ID=' .env.local 2>/dev/null | cut -d= -f2 || true)
DASH_URL="https://dash.cloudflare.com/${CF_ACCOUNT_ID}${CF_ACCOUNT_ID:+/workers/services/view/metatft-web/production/deployments}"
if [ -x "$NOTIFY" ]; then
  DEPLOY_URL="https://metatft.cc" \
  DEPLOY_ENV="production" \
  DEPLOY_VERSION="${VERSION:0:8}" \
  DEPLOY_STARTED="$START" \
  DEPLOY_DASH_URL="$DASH_URL" \
  "$NOTIFY" "MetaTFT.cc" "$NOTE"
else
  echo "deploy-notify not found at $NOTIFY, skipped the Telegram ping"
fi
