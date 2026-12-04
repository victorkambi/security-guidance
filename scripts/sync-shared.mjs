#!/usr/bin/env node
// Copies shared/sg.mjs into every plugin (plugins must be self-contained once
// installed). `--check` exits 1 if any copy is out of date (used by CI).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const check = process.argv.includes('--check');
const src = readFileSync('shared/sg.mjs', 'utf8');
let stale = 0;
for (const plugin of readdirSync('plugins')) {
  const dir = join('plugins', plugin, 'skills', plugin, 'scripts');
  const dest = join(dir, 'sg.mjs');
  const same = existsSync(dest) && readFileSync(dest, 'utf8') === src;
  if (same) continue;
  if (check) {
    console.error(`stale: ${dest} (run node scripts/sync-shared.mjs)`);
    stale++;
  } else {
    mkdirSync(dir, { recursive: true });
    writeFileSync(dest, src, { mode: 0o755 });
    console.log(`updated ${dest}`);
  }
}
process.exit(stale ? 1 : 0);
