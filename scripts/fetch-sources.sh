#!/usr/bin/env bash
# Fetches the upstream sources the indexes are built from into ./sources (or $1),
# at exactly the revisions pinned in sources.lock.json: a depth-1 checkout of
# each OWASP repo at its pinned commit, and the pinned CWE catalog release.
#
# The CWE download is verified against the sha256 in sources.lock.json and the
# script fails closed: a missing or different checksum, or a download that isn't
# a ZIP, stops it. Overrides:
#   SG_CWE_ZIP=<file>      use an already-downloaded cwec_vX.Y.xml.zip (still verified),
#                          e.g. where cwe.mitre.org is unreachable
#   SG_ALLOW_UNVERIFIED=1  development only: accept a catalog with no pinned sha256
#                          (never a mismatching one). CI and the weekly refresh never set it.
# Move the pins with scripts/lock.mjs, not here.
set -euo pipefail
dest="${1:-sources}"
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$dest"

plan="$(node "$here/lock.mjs" plan)"
while IFS=$'\t' read -r key kind url pin dir; do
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
    zip="$out/cwec.zip"
    if [ -n "${SG_CWE_ZIP:-}" ]; then
      cp "$SG_CWE_ZIP" "$zip"
      echo "$key: using local $SG_CWE_ZIP"
    else
      curl -fsSL "$url" -o "$zip"
    fi
    # Exits non-zero (and the script stops) unless the bytes match the pinned sha256.
    node "$here/lock.mjs" verify "$key" "$zip"
    members="$(unzip -Z1 "$zip" | grep -c '\.xml$' || true)"
    if [ "$members" != 1 ]; then
      echo "$key: expected exactly one .xml in $(basename "$url"), found $members" >&2
      rm -f "$zip"
      exit 1
    fi
    unzip -o -p "$zip" '*.xml' > "$out/cwec.xml"
    rm "$zip"
    echo "$key: downloaded and verified $(basename "$url")"
  fi
done <<< "$plan"
