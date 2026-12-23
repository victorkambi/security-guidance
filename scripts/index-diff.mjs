#!/usr/bin/env node
// Shows what an upstream move changed in the generated indexes: ids added,
// removed or newly deprecated, retitled entries, and mapping links gained or
// lost. Use it before adopting an upstream release (removed or renamed ids are
// breaking for anyone who cited them) and in the weekly refresh summary.
//
//   node scripts/index-diff.mjs [--against <git-ref>] [--markdown]   working tree vs. ref (default HEAD)
//   node scripts/index-diff.mjs <old.json> <new.json>                two index files
//   --breaking   exit 3 when an id was removed or retitled (an upstream renumbering
//                looks like a run of retitles), so the weekly refresh stops for review
//
// Exit status 0 otherwise; read the "removed" lines.

import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { INDEX_FILES } from './lib/sources.mjs';

const argv = process.argv.slice(2);
const flag = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i < 0 ? undefined : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv.splice(i, 2)[1] : (argv.splice(i, 1), true);
};
const against = flag('against') ?? 'HEAD';
const md = !!flag('markdown');
const breakingFlag = !!flag('breaking');
let breaking = 0;
const LINKS = ['cwe', 'asvs', 'tcasvs', 'wstg', 'maswe', 'masvs_v2', 'tests', 'best', 'demos', 'replaced_by'];

const fromGit = (file) => {
  try {
    return JSON.parse(execFileSync('git', ['show', `${against}:${file}`], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    return null;
  }
};

export function diffIndexes(a, b) {
  const A = new Map((a?.entries ?? []).map((e) => [e.id, e]));
  const B = new Map((b?.entries ?? []).map((e) => [e.id, e]));
  const out = { added: [], removed: [], deprecated: [], retitled: [], links: { added: 0, removed: 0 }, sources: [] };
  for (const [id, e] of B) {
    const o = A.get(id);
    if (!o) {
      out.added.push(`${id} (${e.kind}) ${e.title ?? ''}`.trim());
      continue;
    }
    if (o.status !== 'deprecated' && e.status === 'deprecated') out.deprecated.push(`${id} ${o.title ?? ''}`.trim());
    if (o.title !== e.title) out.retitled.push(`${id}: "${o.title}" -> "${e.title}"`);
    for (const f of LINKS) {
      const x = new Set(o[f] ?? []);
      const y = new Set(e[f] ?? []);
      for (const v of y) if (!x.has(v)) out.links.added++;
      for (const v of x) if (!y.has(v)) out.links.removed++;
    }
  }
  for (const [id, e] of A) if (!B.has(id)) out.removed.push(`${id} (${e.kind}) ${e.title ?? ''}`.trim());
  for (const k of new Set([...Object.keys(a?.sources ?? {}), ...Object.keys(b?.sources ?? {})])) {
    const s = a?.sources?.[k];
    const t = b?.sources?.[k];
    const pin = (x) => (x ? `${x.ref ?? x.version}${x.commit ? `@${x.commit.slice(0, 7)}` : ''}` : 'none');
    if (pin(s) !== pin(t)) out.sources.push(`${k}: ${pin(s)} -> ${pin(t)}`);
  }
  return out;
}

function print(name, d) {
  const list = (label, xs, n = 15) => xs.length && console.log(`${md ? `- **${label}** (${xs.length})` : `  ${label} (${xs.length})`}:${xs.slice(0, n).map((x) => `\n${md ? '  - ' : '    '}${x}`).join('')}${xs.length > n ? `\n${md ? '  - ' : '    '}… ${xs.length - n} more` : ''}`);
  console.log(md ? `\n### ${name}` : `${name}:`);
  if (d.sources.length) console.log(`${md ? '- ' : '  '}sources: ${d.sources.join(', ')}`);
  breaking += d.removed.length + d.retitled.length;
  list('REMOVED ids (breaking for anyone citing them)', d.removed);
  list('newly deprecated', d.deprecated);
  list('added', d.added);
  list('retitled', d.retitled, 8);
  console.log(`${md ? '- ' : '  '}mapping links: +${d.links.added} / -${d.links.removed}`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain && argv.length === 2) {
  print(`${argv[0]} -> ${argv[1]}`, diffIndexes(JSON.parse(readFileSync(argv[0], 'utf8')), JSON.parse(readFileSync(argv[1], 'utf8'))));
} else if (isMain) {
  for (const [profile, file] of Object.entries(INDEX_FILES)) {
    if (!existsSync(file)) continue;
    print(`${profile} (${against} -> working tree)`, diffIndexes(fromGit(file), JSON.parse(readFileSync(file, 'utf8'))));
  }
}
if (isMain && breakingFlag && breaking) {
  console.error(`${breaking} id(s) removed or retitled: review before adopting (docs/UPSTREAM.md).`);
  process.exit(3);
}
