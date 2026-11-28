#!/usr/bin/env bash
# Daily dev-key refresh (until the Production key is approved).
# 1. developer.riotgames.com → REGENERATE API KEY → Copy
# 2. bash scripts/set-riot-key.sh
# Reads the key from the clipboard, checks it against Riot, uploads it as the Worker secret,
# then runs one VN2 sync. The key is never printed.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

KEY="$(pbpaste | tr -d '[:space:]')"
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

printf '%s' "$KEY" | npx wrangler secret put RIOT_API_KEY >/dev/null
echo "✓ Uploaded to Cloudflare"

TOKEN="$(grep '^ADMIN_SYNC_TOKEN=' .env.local | cut -d= -f2- | tr -d '"')"
sleep 5
curl -s -m 200 -X POST https://metatft.cc/api/tft/sync \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"region":"VN2"}' \
  | python3 -c "import json,sys; d=json.load(sys.stdin); s=d.get('sync',{}); print('✓ Sync: +%s matches' % d.get('addedMatches'), '| error:', s.get('lastError') or 'none')"
