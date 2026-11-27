#!/bin/bash
# Checks whether OFFICIAL TFT Set 19 data is out (Riot Data Dragon / CommunityDragon live).
# Run by crontab (see `crontab -l`, marker "metatft-check-set19"). When found: macOS notification,
# writes .cache/set19-official-found.txt and stops checking. Self-expires after 2026-12-15.
# Next step once found: update scripts/extract-cdragon.mjs to Set 19 and run `npm run sync-data`.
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

# 1) Riot Data Dragon: newest version's TFT champion file mentions Set 19 ids
ver=$(curl -sf -m 30 https://ddragon.leagueoflegends.com/api/versions.json | python3 -I -c 'import json,sys; print(json.load(sys.stdin)[0])' 2>/dev/null)
if [ -n "$ver" ] && [ "$ver" != "16.23.1" ]; then
  if curl -sf -m 60 "https://ddragon.leagueoflegends.com/cdn/$ver/data/vi_VN/tft-champion.json" | grep -qE 'TFT19_|Set19|_19"|19_'; then
    hits="$hits DataDragon($ver)"
  fi
fi

# 2) CommunityDragon live: TFT json lists set "19" (only download when content version changed)
cver=$(curl -sf -m 30 https://raw.communitydragon.org/latest/content-metadata.json | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["version"])' 2>/dev/null)
if [ -n "$cver" ] && [[ "$cver" != 16.23.* ]]; then
  if curl -sf -m 300 https://raw.communitydragon.org/latest/cdragon/tft/en_us.json | python3 -I -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if "19" in d.get("sets",{}) else 1)' 2>/dev/null; then
    hits="$hits CommunityDragon($cver)"
  fi
fi

if [ -n "$hits" ]; then
  echo "Official Set 19 data found:$hits at $(date)" > "$FOUND"
  log "FOUND:$hits"
  notify "Đã có dữ liệu Mùa 19 chính thức:$hits. Mở Claude để chạy sync."
else
  log "not yet (ddragon=$ver cdragon=$cver)"
fi
