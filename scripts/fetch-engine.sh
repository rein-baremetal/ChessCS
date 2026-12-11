#!/usr/bin/env bash
# Makes sure the engine folder (engine_b/sf17 or engine_a/master) holds a complete Stockfish source tree.
# If files are missing (for example a partial upload to GitHub), sf17 is restored from the official
# Stockfish tag sf_17.1, which is byte-identical to the copy shipped in this repository.
#
#   scripts/fetch-engine.sh [sf17|master]
#
# Set ENGINE_REF to override the git tag/commit to restore from.
set -euo pipefail
cd "$(dirname "$0")/.."

ENGINE="${1:-sf17}"
source scripts/engine-dir.sh
DIR="$(engine_dir "$ENGINE")"
REQUIRED=(evaluate.h evaluate.cpp search.cpp position.cpp uci.cpp main.cpp misc.cpp types.h
          nnue/network.cpp nnue/nnue_accumulator.cpp syzygy/tbprobe.cpp)

missing() {
  local m=()
  for f in "${REQUIRED[@]}"; do [ -s "$DIR/src/$f" ] || m+=("$f"); done
  printf '%s\n' "${m[@]:-}" | grep -v '^$' || true
}

gone="$(missing)"
if [ -z "$gone" ]; then
  echo "$DIR: sources present"
  exit 0
fi

echo "$DIR is incomplete. Missing:"; echo "$gone" | sed 's/^/  - /'

case "$ENGINE" in
  sf17) REF="${ENGINE_REF:-sf_17.1}" ;;
  *)
    if [ -z "${ENGINE_REF:-}" ]; then
      echo "Cannot restore '$ENGINE' automatically. Commit the full $DIR folder," >&2
      echo "or set ENGINE_REF to a Stockfish commit, or use the sf17 engine." >&2
      exit 1
    fi
    REF="$ENGINE_REF" ;;
esac

echo "Restoring $DIR from official-stockfish/Stockfish @ $REF"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
git init -q "$TMP/sf"
git -C "$TMP/sf" fetch -q --depth 1 https://github.com/official-stockfish/Stockfish.git "$REF"
git -C "$TMP/sf" checkout -q FETCH_HEAD

mkdir -p "$DIR"
rm -rf "$DIR/src"
cp -r "$TMP/sf/src" "$DIR/src"
cp "$TMP/sf/AUTHORS" "$TMP/sf/Copying.txt" "$DIR/"

gone="$(missing)"
if [ -n "$gone" ]; then
  echo "Still missing after restore:"; echo "$gone" | sed 's/^/  - /' >&2
  exit 1
fi
echo "$DIR restored."
