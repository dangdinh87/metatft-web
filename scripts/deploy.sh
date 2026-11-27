#!/bin/bash
# Build + deploy MetaTFT to Cloudflare (Worker "metatft-web" → metatft.cc), then ping the Telegram
# deploy bot through the shared ~/.local/bin/deploy-notify (bot token + chat id live in
# ~/.config/deploy-notify/env, never in this repo).
#
#   npm run deploy                 # build, deploy, notify
#   npm run deploy -- "note"       # same, with a note line in the Telegram message
#
# New D1 migration? Apply it first: npx wrangler d1 migrations apply metatft-db --remote
set -euo pipefail
export PATH="$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")/.."

NOTE="${1:-}"
START=$(date +%s)

npm run build

LOG=$(mktemp)
trap 'rm -f "$LOG"' EXIT
npx wrangler deploy 2>&1 | tee "$LOG"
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
