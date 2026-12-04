#!/usr/bin/env bash
# Fetches the upstream sources the indexes are built from into ./sources (or $1):
# shallow clones of the OWASP repos and the latest MITRE CWE catalog.
set -euo pipefail
dest="${1:-sources}"
mkdir -p "$dest/cwe"
for repo in mastg masvs maswe ASVS wstg; do
  if [ -d "$dest/$repo/.git" ]; then
    git -C "$dest/$repo" fetch --depth 1 origin HEAD && git -C "$dest/$repo" reset --hard FETCH_HEAD
  else
    git clone --depth 1 "https://github.com/OWASP/$repo.git" "$dest/$repo"
  fi
done
curl -fsSL https://cwe.mitre.org/data/xml/cwec_latest.xml.zip -o "$dest/cwe/cwec.zip"
unzip -o -p "$dest/cwe/cwec.zip" '*.xml' > "$dest/cwe/cwec.xml"
rm "$dest/cwe/cwec.zip"
