#!/bin/bash
# Watches Riot's official Set 19 data while Set 19 is the live set.
# Run by crontab (see `crontab -l`, marker "metatft-check-set19").
#
# 1) Cross-checks the dataset against the League of Legends Wiki (notifies when the difference count changes).
# 2) Data Dragon: TFT ships inside the LoL Data Dragon versions (16.x in 2026, 17.x in 2027; there is no "19.1.0"
#    build, that URL answers 403). Finds the newest version that carries Set 19 (DA_19_Ahri) and compares its
#    tft-augments.json (en_US, vi_VN) with the version last reviewed (`source` of
#    scripts/data/set19-riot-ddragon-corrections.json). A difference means Riot changed augment text: review it and
#    run `npm run fix:set19-riot -- --refresh`. Notifies once per new version.
#    Mid-patch balance changes (champions, traits, items) are NOT in Data Dragon: they come from the patch
#    notes into scripts/data/set19-midpatch-corrections.json.
# Stops on its own once Set 19 is no longer the live set in src/data/set-registry.ts.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$ROOT/.cache/set19-official-check.log"
SEEN="$ROOT/.cache/set19-ddragon-seen.txt"
mkdir -p "$ROOT/.cache"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }
notify() { osascript -e "display notification \"$1\" with title \"MetaTFT: Mùa 19\" sound name \"Glass\"" >/dev/null 2>&1; }

if ! grep -qE "setNumber: 19, patch: '[0-9.]+', status: 'live'" "$ROOT/src/data/set-registry.ts"; then
  log "Set 19 is no longer live; remove the crontab line"
  exit 0
fi

# 0) Cross-check provisional data against the League of Legends Wiki (CC BY-SA), every run.
#    Notifies only when the number of differences changes, so it does not spam.
NODE="$HOME/.nvm/versions/node/v22.20.0/bin/node"
[ -x "$NODE" ] || NODE="/opt/homebrew/bin/node"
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

# 1) Data Dragon
pinned=$(sed -nE 's/.*"source": "Riot Data Dragon ([0-9.]+).*/\1/p' "$ROOT/scripts/data/set19-riot-ddragon-corrections.json" | head -1)
latest=$(curl -sf -m 30 https://ddragon.leagueoflegends.com/api/versions.json | python3 -I -c '
import json, re, sys
versions = [v for v in json.load(sys.stdin) if re.fullmatch(r"\d+\.\d+\.\d+", v)]
print(versions[0] if versions else "")
' 2>/dev/null)
if [ -z "$pinned" ] || [ -z "$latest" ]; then
  log "ddragon: could not read versions (pinned=${pinned:-?} latest=${latest:-?})"
  exit 0
fi

has_set19() {
  curl -sf -m 60 "https://ddragon.leagueoflegends.com/cdn/$1/data/en_US/tft-champion.json" | python3 -I -c '
import json, sys
doc = json.load(sys.stdin)
data = doc.get("data", {})
sys.exit(0 if doc.get("version") == sys.argv[1] and any(
    data.get(key, {}).get("id") == key and data[key].get("image", {}).get("group") == "tft-champion"
    for key in ("DA_19_Ahri", "DA_Ahri19")
) else 1)
' "$1" 2>/dev/null
}

augments_digest() {
  for loc in en_US vi_VN; do
    curl -sf -m 60 "https://ddragon.leagueoflegends.com/cdn/$1/data/$loc/tft-augments.json" | python3 -I -c '
import json, sys
print(json.dumps(json.load(sys.stdin).get("data", {}), sort_keys=True, ensure_ascii=False))
' 2>/dev/null || return 1
  done | shasum -a 256 | cut -d' ' -f1
}

if [ "$latest" = "$pinned" ]; then
  log "ddragon: latest $latest = pinned"
  exit 0
fi
if ! has_set19 "$latest"; then
  log "ddragon: latest $latest has no Set 19 TFT data (pinned $pinned)"
  exit 0
fi
a=$(augments_digest "$pinned"); b=$(augments_digest "$latest")
if [ -z "$a" ] || [ -z "$b" ]; then
  log "ddragon: could not download tft-augments for $pinned / $latest"
  exit 0
fi
if [ "$a" = "$b" ]; then
  log "ddragon: $latest has the same augment text as pinned $pinned"
  exit 0
fi
log "ddragon: $latest augment text differs from pinned $pinned"
if [ "$(cat "$SEEN" 2>/dev/null)" != "$latest" ]; then
  echo "$latest" > "$SEEN"
  notify "Data Dragon $latest đổi chữ lõi so với $pinned. Duyệt rồi chạy npm run fix:set19-riot -- --refresh."
fi
