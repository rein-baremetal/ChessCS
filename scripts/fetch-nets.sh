#!/usr/bin/env bash
# Downloads the NNUE network file(s) that the chosen Stockfish source needs, checks them against the
# hash in their file name, and writes app/src/main/assets/nets/manifest.json for the app.
#
#   scripts/fetch-nets.sh [sf17|master]
#
# Set NET_DIR to a folder that already holds the .nnue files to skip the download.
set -euo pipefail
cd "$(dirname "$0")/.."

ENGINE="${1:-sf17}"
source scripts/engine-dir.sh
HDR="$(engine_dir "$ENGINE")/src/evaluate.h"
OUT="app/src/main/assets/nets"
if [ ! -f "$HDR" ]; then
  echo "Unknown engine '$ENGINE' (no $HDR). Trying to restore it first..."
  bash scripts/fetch-engine.sh "$ENGINE"
fi
[ -f "$HDR" ] || { echo "Unknown engine '$ENGINE' (no $HDR). Available: $(ls -d engine_*/* 2>/dev/null | tr '\n' ' ')"; exit 1; }
mkdir -p "$OUT"

sha12() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -c1-12; else shasum -a 256 "$1" | cut -c1-12; fi
}

declare -A WANT   # UCI option -> network file name
while read -r macro name; do
  case "$macro" in
    EvalFileDefaultName | EvalFileDefaultNameBig) WANT[EvalFile]="$name" ;;
    EvalFileDefaultNameSmall) WANT[EvalFileSmall]="$name" ;;
  esac
done < <(grep -E '^#define EvalFileDefaultName' "$HDR" | sed -E 's/^#define (EvalFileDefaultName[A-Za-z]*)[[:space:]]+"(nn-[0-9a-f]{12}\.nnue)".*/\1 \2/')

[ "${#WANT[@]}" -gt 0 ] || { echo "No network names found in $HDR"; exit 1; }

keep=" "
for opt in "${!WANT[@]}"; do
  name="${WANT[$opt]}"
  dst="$OUT/$name"
  stem="${name#nn-}"; stem="${stem%.nnue}"
  keep+="$name "
  if [ -f "$dst" ] && [ "$(sha12 "$dst")" = "$stem" ]; then
    echo "have   $name"
    continue
  fi
  rm -f "$dst"
  if [ -n "${NET_DIR:-}" ] && [ -f "$NET_DIR/$name" ]; then
    cp "$NET_DIR/$name" "$dst"
  else
    ok=0
    for url in \
      "https://github.com/official-stockfish/networks/raw/master/$name" \
      "https://tests.stockfishchess.org/api/nn/$name"; do
      echo "fetch  $url"
      if curl -fL --retry 3 --retry-delay 5 --max-time 1500 -o "$dst" "$url" && [ "$(sha12 "$dst")" = "$stem" ]; then
        ok=1
        break
      fi
      rm -f "$dst"
    done
    [ "$ok" -eq 1 ] || { echo "Could not download $name"; exit 1; }
  fi
  if [ "$(sha12 "$dst")" != "$stem" ]; then
    echo "Checksum mismatch for $name (file is not the expected network)"
    rm -f "$dst"
    exit 1
  fi
  echo "ready  $name ($(du -h "$dst" | cut -f1))"
done

# Remove networks that belong to another engine version.
for f in "$OUT"/*.nnue; do
  [ -e "$f" ] || continue
  case "$keep" in *" $(basename "$f") "*) ;; *) rm -f "$f" ;; esac
done

{
  printf '{'
  first=1
  for opt in "${!WANT[@]}"; do
    [ "$first" -eq 1 ] || printf ','
    first=0
    printf '"%s":"%s"' "$opt" "${WANT[$opt]}"
  done
  printf '}\n'
} > "$OUT/manifest.json"
echo "manifest: $(cat "$OUT/manifest.json")"
