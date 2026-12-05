#!/usr/bin/env bash
# Fetches the upstream sources the indexes are built from into ./sources (or $1),
# at exactly the revisions pinned in sources.lock.json: a depth-1 checkout of
# each OWASP repo at its pinned commit, and the pinned CWE catalog release
# (checked against its sha256 when the lock has one).
# Move the pins with scripts/lock.mjs, not here.
set -euo pipefail
dest="${1:-sources}"
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$dest"

node "$here/lock.mjs" plan | while IFS=$'\t' read -r key kind url pin dir; do
  out="$dest/$dir"
  if [ "$kind" = git ]; then
    if [ "$(git -C "$out" rev-parse HEAD 2>/dev/null || true)" = "$pin" ]; then
      echo "$key: already at ${pin:0:7}"
      continue
    fi
    mkdir -p "$out"
    [ -d "$out/.git" ] || git -C "$out" init -q
    git -C "$out" remote remove origin 2>/dev/null || true
    git -C "$out" remote add origin "$url"
    git -C "$out" fetch -q --depth 1 origin "$pin"
    git -C "$out" checkout -q --force --detach FETCH_HEAD
    echo "$key: checked out ${pin:0:7}"
  else
    mkdir -p "$out"
    curl -fsSL "$url" -o "$out/cwec.zip"
    if [ "$pin" != "-" ]; then
      actual="$( (sha256sum "$out/cwec.zip" 2>/dev/null || shasum -a 256 "$out/cwec.zip") | cut -d' ' -f1)"
      if [ "$actual" != "$pin" ]; then
        echo "$key: sha256 mismatch for $url (expected $pin, got $actual)" >&2
        exit 1
      fi
    else
      echo "$key: no sha256 pinned yet; run: node scripts/lock.mjs update cwe" >&2
    fi
    unzip -o -p "$out/cwec.zip" '*.xml' > "$out/cwec.xml"
    rm "$out/cwec.zip"
    echo "$key: downloaded $(basename "$url")"
  fi
done
