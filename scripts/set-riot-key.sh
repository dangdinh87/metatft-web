#!/usr/bin/env bash
# Daily dev-key refresh (until the Production key is approved).
# 1. developer.riotgames.com → REGENERATE API KEY → Copy
# 2. riotkey   (alias in ~/.zshrc for: bash ~/metatft-web/scripts/set-riot-key.sh)
# Reads the key from the clipboard, checks it against Riot, uploads it as the Worker secret,
# then runs one VN2 sync. The key is never printed.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

# Key from the first argument (riotkey RGAPI-…) or, without one, from the clipboard
KEY="$(printf '%s' "${1:-$(pbpaste)}" | tr -d '[:space:]')"
if [[ ! "$KEY" =~ ^RGAPI-[0-9a-f-]{36}$ ]]; then
  echo "✗ Clipboard does not hold a Riot key (RGAPI-…). Copy it from developer.riotgames.com first."
  exit 1
fi

CODE="$(curl -s -o /dev/null -w '%{http_code}' -H "X-Riot-Token: $KEY" \
  https://vn2.api.riotgames.com/tft/league/v1/challenger)"
if [[ "$CODE" != "200" ]]; then
  echo "✗ Riot rejected this key (HTTP $CODE). Press REGENERATE API KEY, copy the new one, run again."
  exit 1
fi
echo "✓ Key valid"

# Key + upload time in one go (one new Worker version); the time drives the cron's Telegram
# reminder ~2h before Riot expires the key (24h after it was generated)
SECRETS="$(mktemp)"
trap 'rm -f "$SECRETS"' EXIT
chmod 600 "$SECRETS"
printf '{"RIOT_API_KEY":"%s","RIOT_KEY_SET_AT":"%s"}' "$KEY" "$(($(date +%s) * 1000))" > "$SECRETS"
npx wrangler secret bulk "$SECRETS" >/dev/null
echo "✓ Uploaded to Cloudflare (reminder on Telegram ~2h before it expires)"

# Same key for local dev (npm run dev reads .env.local)
if [[ -f .env.local ]]; then
  if grep -q '^RIOT_API_KEY=' .env.local; then
    sed -i '' "s/^RIOT_API_KEY=.*/RIOT_API_KEY=$KEY/" .env.local
  else
    printf '\nRIOT_API_KEY=%s\n' "$KEY" >> .env.local
  fi
  echo "✓ .env.local updated"
fi

TOKEN="$(grep '^ADMIN_SYNC_TOKEN=' .env.local | cut -d= -f2- | tr -d '"')"
sleep 5
curl -s -m 200 -X POST https://metatft.cc/api/tft/sync \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"region":"VN2"}' \
  | python3 -c "import json,sys; d=json.load(sys.stdin); s=d.get('sync',{}); print('✓ Sync: +%s matches' % d.get('addedMatches'), '| error:', s.get('lastError') or 'none')"
