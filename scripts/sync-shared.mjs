#!/usr/bin/env node
// Copies the shared files into every plugin (plugins must be self-contained once
// installed): shared/sg.mjs -> skills/<plugin>/scripts/sg.mjs and
// shared/references/*.md -> skills/<plugin>/references/. `--check` exits 1 if
// any copy is out of date (used by CI).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const check = process.argv.includes('--check');
const files = [['shared/sg.mjs', 'scripts/sg.mjs', 0o755]];
for (const f of readdirSync('shared/references')) if (f.endsWith('.md')) files.push([join('shared/references', f), join('references', f), 0o644]);

let stale = 0;
for (const plugin of readdirSync('plugins')) {
  for (const [from, to, mode] of files) {
    const src = readFileSync(from, 'utf8');
    const dest = join('plugins', plugin, 'skills', plugin, to);
    if (existsSync(dest) && readFileSync(dest, 'utf8') === src) continue;
    if (check) {
      console.error(`stale: ${dest} (run node scripts/sync-shared.mjs)`);
      stale++;
    } else {
      mkdirSync(join(dest, '..'), { recursive: true });
      writeFileSync(dest, src, { mode });
      console.log(`updated ${dest}`);
    }
  }
}
process.exit(stale ? 1 : 0);
