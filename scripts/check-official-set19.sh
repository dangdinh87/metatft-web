#!/bin/bash
# Checks whether OFFICIAL TFT Set 19 data is out (Riot Data Dragon / CommunityDragon live).
# Run by crontab (see `crontab -l`, marker "metatft-check-set19"). When found: macOS notification,
# writes .cache/set19-official-found.txt and stops checking. Self-expires after 2026-12-15.
# Next step once found: review the roster and use `npm run assets:sync` with the Unreal source.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$ROOT/.cache/set19-official-check.log"
FOUND="$ROOT/.cache/set19-official-found.txt"
mkdir -p "$ROOT/.cache"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }
notify() { osascript -e "display notification \"$1\" with title \"MetaTFT: Mùa 19\" sound name \"Glass\"" >/dev/null 2>&1; }

[ "$(date +%Y%m%d)" -gt 20261215 ] && { log "expired; remove the crontab line"; exit 0; }

# 0) Cross-check provisional data against the League of Legends Wiki (CC BY-SA), every run.
#    Notifies only when the number of differences changes, so it does not spam.
NODE="$HOME/.nvm/versions/node/v22.20.0/bin/node"
WIKI_LAST="$ROOT/.cache/set19-wiki-last.txt"
if [ -x "$NODE" ]; then
  wiki_out=$(cd "$ROOT" && "$NODE" scripts/validate-set19-against-wiki.mjs 2>&1)
  log "wiki: $(echo "$wiki_out" | head -2 | tr '\n' ' ')"
  echo "$wiki_out" | grep '^  - ' >> "$LOG"
  summary=$(echo "$wiki_out" | sed -n 2p)
  if [ "$summary" != "$(cat "$WIKI_LAST" 2>/dev/null)" ]; then
    echo "$summary" > "$WIKI_LAST"
    echo "$summary" | grep -qE -e '-> [1-9]' && notify "Wiki LoL lệch dữ liệu Mùa 19 tạm: $(echo "$summary" | grep -oE '[0-9]+ difference')(s). Xem .cache/set19-official-check.log"
  fi
fi

[ -f "$FOUND" ] && exit 0

hits=""

# Riot's standalone TFT export has its own versions. Probe the pinned TFT release and its schema.
ver="${METATFT_TFT_EXPORT_VERSION:-19.1.0}"
if [[ "$ver" =~ ^19\.[0-9]+\.[0-9]+$ ]] && curl -sf -m 60 "https://ddragon.leagueoflegends.com/cdn/$ver/data/en_US/tft-champion.json" | python3 -I -c '
import json, sys
doc = json.load(sys.stdin)
data = doc.get("data", {})
ids = ("DA_19_Ahri", "DA_Ahri19")
sys.exit(0 if doc.get("version") == sys.argv[1] and any(
    data.get(key, {}).get("id") == key
    and data[key].get("image", {}).get("group") == "tft-champion"
    and data[key]["image"].get("full") and data[key]["image"].get("icon")
    for key in ids
) else 1)
' "$ver" 2>/dev/null; then
  hits=" DataDragon($ver)"
fi

# Log the standalone Live build as a candidate. A CommunityDragon build still needs asset review.
cver=$(curl -sf -m 30 https://explore.communitydragon.org/tft/latest/cdragon/export.json | python3 -I -c 'import json,sys; print(json.load(sys.stdin).get("meta",{}).get("pin", ""))' 2>/dev/null)

if [ -n "$hits" ]; then
  echo "Official Set 19 data found:$hits at $(date)" > "$FOUND"
  log "FOUND:$hits"
  notify "Đã có dữ liệu Mùa 19 chính thức:$hits. Mở Claude để chạy sync."
else
  log "not yet (ddragon=$ver cdragon=$cver)"
fi
