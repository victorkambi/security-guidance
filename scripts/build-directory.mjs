#!/usr/bin/env node
// Builds directory/<plugin>/, the script-free edition for the Claude plugin
// directory, from plugins/<plugin>/. The directory takes scripts only from
// Verified organizations and caps text at 500 KiB, so this edition has no CLI
// and no evals: the JSON index becomes Markdown files that an agent searches
// with its own tools. `--check` exits 1 when the committed copy is out of date.
//
// Playbooks are the originals with their CLI steps replaced
// (scripts/lib/directory-text.mjs). A replacement that no longer matches stops
// the build, so an edited playbook cannot drift unnoticed.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EDITIONS } from './lib/directory-text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const uniq = (a) => [...new Set(a.filter(Boolean))];
const cut = (s = '', n) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();

// The directory's validator refuses settings of the `less` pager anywhere in the
// text, also inside longer names such as completeFileProtectionUnlessOpen.
export const LESS = /less(open|close|globaltags|edit|metachars|metaescape|key|filter)/i;
// The validator pairs text that reads as an environment dump (`env`, `set)`) in one
// file with text that can send data (XMLHttpRequest) in any other file, and calls
// the pair a credential leak. The index needs the second kind, so drop the first.
export const ENV_READ = /printenv|(?<![\w-])env(?![\w-])|export -p|\.environ|getenv|\$\{|(?<!\w)set\s*[)>|&;`]|[`(|&;]\s*set(?!\w)/i;
// It also reads eval followed by a backtick as shell command substitution, that is,
// as a command that downloads code and runs it.
export const EVAL_CODE = /\beval\b[^\n]*`/i;
// Names of downloads (fetch is also a BSD command) and of calls that run code. The
// index puts them next to each other and to `|`, which reads as "download | run".
export const RUN_CODE = /(?<![\w-])(?:fetch|curl|wget)(?![\w-])|importScripts|instantiateStreaming|WebAssembly\.(?:instantiate|compile)|(?<![\w-])(?:exec|execFile|spawn|popen)(?![\w-])|\bsystem\(|unserialize|document\.write|\/bin\/(?:ba|z)?sh|`(?:(?:ba|z|da|k|c)?sh|sudo|cmd|npm|npx|pip3?)`|`;/i;
// The directory refuses the plugin's icon when any text names an image or font file.
export const IMAGE_FILE = /\.(?:png|jpe?g|gif|webp|ico|icns|svg|bmp|tiff?|avif|heic|woff2?|[to]tf|eot)(?!\w)|image\/\w|icon\.|!\[|<img/i;
const SEND_COMMAND = /^(scp|ssh|nc|netcat|ftp|telnet)$/i;

const clean = (s) => oneLine(s).replace(/\S*less(?:open|close|globaltags|edit|metachars|metaescape|key|filter)\S*/gi, '').replace(/#(?=env)/gi, '');

function replaceAll(text, pairs, file) {
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: text to replace not found, update scripts/lib/directory-text.mjs:\n${from}`);
    text = text.replaceAll(from, () => to);
  }
  return text;
}

// End a summary before text that reads as a command.
const beforeCode = (s) => {
  const at = s.search(RUN_CODE);
  return at < 0 ? s : `${s.slice(0, at).replace(/[\s`(,;:]+$/, '')}…`;
};

// One entry per line, so that a search hit shows the whole entry.
function line(e, max) {
  const links = uniq([
    ...(e.masvs_v2 ?? []), !e.masvs_v2 && e.masvs, ...(e.maswe ?? []), ...(e.cwe ?? []),
    ...(e.asvs ?? []), ...(e.tcasvs ?? []), ...(e.wstg ?? []),
    ...(e.test ?? []), ...(e.tests ?? []), ...(e.best ?? []), ...(e.demos ?? []), ...(e.knowledge ?? []),
    ...(e.wstg_categories ?? []).map((c) => `WSTG category ${c}`),
  ]);
  const tags = [
    e.level && `L${e.level}`, ...(e.profiles ?? []), ...(e.kind === 'test' ? (e.type ?? []) : []),
    e.demo_kind === 'pass' && 'secure example', e.demo_kind === 'fail' && 'vulnerable example',
    ['placeholder', 'deprecated'].includes(e.status) && e.status,
  ];
  // API names only: no phrases, shell variables, regexes, payloads, shell commands or pager settings.
  // WSTG terms include payloads, sample URLs and paths. Keep only the plain names.
  const names = e.kind === 'wstg-test'
    ? uniq((e.terms ?? []).map((t) => t.replace(/\(\)$/, ''))).filter((t) => /^[A-Za-z_.][\w.-]*$/.test(t) && !/\.(js|exe|php5?|html|com|test|site)$/.test(t))
    : e.terms ?? [];
  const terms = names.filter((t) => t.length > 2 && !/[\s$!^|]|\(@/.test(t) && !LESS.test(t) && !ENV_READ.test(`\`${t}\``) && !EVAL_CODE.test(`${t}\``) && !RUN_CODE.test(`\`${t}\``) && !IMAGE_FILE.test(t) && !SEND_COMMAND.test(t));
  return [
    `- **${e.id}** ${clean(e.title)}`,
    [e.platforms.join(', '), ...tags].filter(Boolean).join(' · '),
    links.length && `links: ${links.join(', ')}`,
    e.cwe_suggested && `suggested by this project: ${e.cwe_suggested.join(', ')}`,
    e.cwe_dropped && `upstream names ${e.cwe_dropped.join(', ')}, a category that cannot be cited`,
    (e.covered_by ?? e.replaced_by) && `use instead: ${(e.covered_by ?? e.replaced_by).join(', ')}`,
    e.aka && `also called ${e.aka.join(', ')}`,
    terms.length && `APIs: ${terms.map((t) => `\`${t.replaceAll('`', '')}\``).join(' ')}`,
    e.summary && beforeCode(clean(cut(e.summary, max))),
    e.src !== 'cwe' && `page: ${e.path}`,
  ].filter(Boolean).join(' | ');
}

function cweBlock(e, detail) {
  const fixes = (detail?.mitigations ?? []).filter((m) => m.text).slice(0, 4)
    .map((m) => `  - ${[m.phase, m.strategy].filter(Boolean).join(', ') || 'Fix'}: ${clean(cut(oneLine(m.text), 300))}`);
  return [line(e, 220), ...fixes].join('\n');
}

const sourceLine = (key, s) =>
  s.repo.includes('/')
    ? `- ${key.toUpperCase()}: ${s.repo} ${s.track === 'tag' ? s.ref : `${s.ref}@${s.commit.slice(0, 7)}`}. Page address: https://github.com/${s.repo}/blob/${s.commit}/ followed by the entry's \`page\` path.`
    : `- ${key.toUpperCase()} ${s.version}. Page address: https://cwe.mitre.org/data/definitions/ followed by the number and \`.html\`.`;

export function buildEdition(plugin) {
  const from = (f) => readFileSync(join(ROOT, 'plugins', plugin, f), f.endsWith('.png') ? undefined : 'utf8');
  const skill = `skills/${plugin}/`;
  const text = EDITIONS[plugin];
  const index = JSON.parse(from(`${skill}data/index.json`));
  const out = new Map();

  out.set('.claude-plugin/icon.png', from('.claude-plugin/icon.png'));
  const manifest = JSON.parse(from('.claude-plugin/plugin.json'));
  manifest.description = text.description;
  out.set('.claude-plugin/plugin.json', `${JSON.stringify(manifest, null, 2)}\n`);
  out.set('README.md', text.readme);

  const files = ['SKILL.md', ...readdirSync(join(ROOT, 'plugins', plugin, skill, 'references')).map((f) => `references/${f}`)];
  for (const f of files) {
    const body = replaceAll(from(skill + f), text.replace[f] ?? [], `${plugin}/${f}`);
    const left = /sg\.mjs|`(trace|get|search|checklist|related|list|info)\b/.exec(body);
    if (left) throw new Error(`${plugin}/${f}: still names the CLI (${left[0]}), update scripts/lib/directory-text.mjs`);
    out.set(skill + f, body);
  }

  const sources = Object.entries(index.sources);
  out.set(`${skill}index/sources.md`, `# Sources of this index\n\nQuote these versions in the scope section of a report.\n\n${sources.map(([k, s]) => sourceLine(k, s)).join('\n')}\n\n${from(`${skill}data/LICENSE.md`).trim().replace('`index.json` is', 'The files in this folder are').replace('`cwe.json` and the CWE entries', 'The CWE entries')}\n`);

  const page = (file, title, note, lines) => out.set(`${skill}index/${file}`, `# ${title}\n\n${note}\n\n${lines.join('\n')}\n`);
  for (const p of text.pages) {
    const entries = index.entries.filter((e) => p.kinds.includes(e.kind));
    page(p.file, p.title, p.note, entries.map((e) => (p.brief ? `- ${e.id}: ${e.covered_by?.join(', ') ?? 'no replacement'}` : line(e, p.max ?? 160))));
  }
  if (index.sources.cwe) {
    const detail = JSON.parse(from(`${skill}data/cwe.json`));
    const linked = new Set(index.entries.filter((e) => e.kind !== 'cwe').flatMap((e) => [...(e.cwe ?? []), ...(e.cwe_suggested ?? [])]));
    const cwes = index.entries.filter((e) => e.kind === 'cwe');
    for (const e of cwes) if (linked.has(e.id)) for (const r of e.replaced_by ?? []) linked.add(r);
    page('cwe.md', 'CWE weaknesses that ASVS, TCASVS or WSTG link to', 'One entry per line, with fixes from MITRE\'s potential mitigations below it.', cwes.filter((e) => linked.has(e.id)).map((e) => cweBlock(e, detail[e.id])));
    page('cwe-other.md', 'Other CWE weaknesses', 'Ids and titles only. Open the page on cwe.mitre.org for the description and mitigations.', cwes.filter((e) => !linked.has(e.id)).map((e) => `- ${e.id} ${clean(e.title)}${e.replaced_by ? ` | use instead: ${e.replaced_by.join(', ')}` : ''}`));
  }
  return out;
}

export const PLUGINS = Object.keys(EDITIONS);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const p of PLUGINS) {
    const dir = join(ROOT, 'directory', p);
    const files = buildEdition(p);
    const have = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => join(d.parentPath ?? d.path, d.name).slice(dir.length + 1)) : [];
    const old = [...files].filter(([f, body]) => !existsSync(join(dir, f)) || !readFileSync(join(dir, f)).equals(Buffer.from(body))).map(([f]) => f);
    const extra = have.filter((f) => !files.has(f));
    if (check) {
      for (const f of [...old, ...extra]) console.error(`stale: directory/${p}/${f} (run node scripts/build-directory.mjs)`);
      stale += old.length + extra.length;
      continue;
    }
    for (const f of extra) rmSync(join(dir, f));
    for (const f of old) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), files.get(f));
    }
    const size = [...files].reduce((n, [f, b]) => n + (f.endsWith('.png') ? 0 : Buffer.byteLength(b)), 0);
    console.log(`directory/${p}: ${old.length} updated, ${extra.length} removed, ${(size / 1024).toFixed(0)} KiB of text`);
  }
  process.exit(stale ? 1 : 0);
}
