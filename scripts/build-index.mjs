#!/usr/bin/env node
// Builds the two plugin indexes from local copies of the upstream sources:
//
//   plugins/mobile-security-guidance/.../data/index.json   MASVS, MASWE, MASTG
//   plugins/web-security-guidance/.../data/index.json      ASVS, TCASVS, CWE, WSTG (+ cwe.json details)
//
//   node scripts/build-index.mjs --src <dir> [--reuse-cwe]
//
// <dir> holds checkouts named mastg, masvs, maswe, ASVS, TCASVS, wstg and cwe/cwec.xml,
// fetched by scripts/fetch-sources.sh at the revisions pinned in
// sources.lock.json. Each checkout must be at its pinned commit. The indexes
// hold metadata only (ids, titles, short summaries, links, upstream paths);
// sg.mjs fetches OWASP pages at the same pinned commits.
//
// --reuse-cwe keeps the CWE entries and details of the current web index when
// cwe/cwec.xml is not available (for offline rebuilds of the OWASP parts).

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, relative, dirname, basename, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseFrontMatter, asList } from './lib/frontmatter.mjs';
import { SOURCES, LOCK_FILE, RELEASE_TAG, byVersionDesc } from './lib/sources.mjs';
import { parseCweCatalog } from './lib/cwe.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const SRC = args.src ?? 'sources';
const OUT = {
  mobile: 'plugins/mobile-security-guidance/skills/mobile-security-guidance/data',
  web: 'plugins/web-security-guidance/skills/web-security-guidance/data',
};

const REPOS = Object.fromEntries(Object.entries(SOURCES).filter(([, r]) => r.track !== 'version'));
const LOCK = JSON.parse(readFileSync(LOCK_FILE, 'utf8')).sources;

const git = (dir, ...a) => {
  try {
    return execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
};

const walk = (dir) => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
};

const posix = (p) => p.split(sep).join('/');

// ---------- text helpers ----------
const stripMd = (s) =>
  s
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/@(MAS[A-Z]+-[A-Z]+-\d+|MASWE-\d+)/g, '$1')
    .replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** First prose paragraph, optionally after a given heading. */
const summarize = (body, max = 260) => {
  const blocks = body.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  for (const b of blocks) {
    const t = b.trim();
    if (!t || t.startsWith('#') || t.startsWith('|') || t.startsWith('```') || t.startsWith('{{') || t.startsWith('!') || t.startsWith('<') || t.startsWith('>')) continue;
    if (/^[-*\d]/.test(t) && t.split('\n').length > 1 && !/[a-z]\.\s/.test(t)) continue;
    const s = stripMd(t);
    if (s.length < 25) continue;
    return s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : s;
  }
  return '';
};

/** Code identifiers in backticks: the API names an auditor would grep for. */
const codeTerms = (body, limit = 14) => {
  const counts = new Map();
  for (const m of body.matchAll(/`([^`\n]{3,60})`/g)) {
    const t = m[1].trim();
    if (/\s/.test(t) && t.split(/\s+/).length > 3) continue;
    if (/^(true|false|null|yes|no)$/i.test(t)) continue;
    if (/\.(sh|txt|md|yml|yaml)$|^\.\//.test(t)) continue;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([t]) => t);
};

const platformsOf = (v) => asList(v).map((p) => String(p).toLowerCase());
const statusOf = (d) => (d.status ? String(d.status).toLowerCase() : undefined);
const masvsCatFromPath = (p) => (p.match(/MASVS-[A-Z]+/) ?? [])[0];

let entries = []; // the index currently being filled (mobile or web)
const add = (e) => {
  for (const k of Object.keys(e)) {
    const v = e[k];
    if (v == null || v === '' || (Array.isArray(v) && v.length === 0)) delete e[k];
  }
  entries.push(e);
};

// ---------- MASTG ----------
const KIND_DIRS = [
  ['tests-beta', 'test'],
  ['tests', 'test-v1'],
  ['techniques', 'technique'],
  ['tools', 'tool'],
  ['knowledge', 'knowledge'],
  ['best-practices', 'best-practice'],
  ['apps', 'app'],
];

function indexMastg(root) {
  for (const [dir, kind] of KIND_DIRS) {
    for (const file of walk(join(root, dir))) {
      if (!file.endsWith('.md') || basename(file) === 'index.md') continue;
      const { data, body } = parseFrontMatter(readFileSync(file, 'utf8'));
      const id = data.id ?? basename(file, '.md');
      if (!/^MASTG-/.test(id)) continue;
      const path = posix(relative(root, file));
      const status = kind === 'test-v1' ? 'deprecated' : statusOf(data);
      add({
        id,
        kind,
        title: data.title,
        platforms: platformsOf(data.platform),
        masvs: masvsCatFromPath(path) ?? data.masvs_category,
        masvs_v2: asList(data.masvs_v2_id),
        status,
        summary: kind === 'test-v1' ? undefined : summarize(body),
        terms: kind === 'test-v1' ? undefined : [...new Set([...asList(data.apis), ...codeTerms(body)])].slice(0, 16),
        type: asList(data.type),
        profiles: asList(data.profiles),
        maswe: asList(data.maswe),
        best: asList(data['best-practices']),
        knowledge: asList(data.knowledge),
        covered_by: asList(data.covered_by),
        prerequisites: asList(data.prerequisites),
        src: 'mastg',
        path,
      });
    }
  }
  // Demos: one directory per demo, the .md plus its sample files.
  for (const file of walk(join(root, 'demos'))) {
    if (!/MASTG-DEMO-\d+\.md$/.test(file)) continue;
    const { data, body } = parseFrontMatter(readFileSync(file, 'utf8'));
    const dir = dirname(file);
    const files = readdirSync(dir).filter((n) => !n.endsWith('.md') && statSync(join(dir, n)).isFile());
    const path = posix(relative(root, file));
    add({
      id: data.id ?? basename(file, '.md'),
      kind: 'demo',
      title: data.title,
      platforms: platformsOf(data.platform),
      masvs: masvsCatFromPath(path),
      status: statusOf(data),
      summary: summarize(body),
      terms: codeTerms(body, 8),
      code: asList(data.code),
      demo_kind: data.kind,
      test: asList(data.test),
      files,
      src: 'mastg',
      path,
    });
  }
}

// ---------- MASVS ----------
function indexMasvs(root) {
  for (const file of walk(join(root, 'controls'))) {
    if (!file.endsWith('.md')) continue;
    const text = readFileSync(file, 'utf8');
    const id = basename(file, '.md');
    const control = (text.match(/## Control\s+([\s\S]*?)\n\s*\n/) ?? [])[1];
    const desc = (text.match(/## Description\s+([\s\S]*?)(\n\s*\n|$)/) ?? [])[1] ?? '';
    add({
      id,
      kind: 'masvs-control',
      title: control ? stripMd(control) : id,
      platforms: ['android', 'ios'],
      masvs: id.replace(/-\d+$/, ''),
      summary: summarize(desc),
      src: 'masvs',
      path: posix(relative(root, file)),
    });
  }
}

// ---------- MASWE ----------
function indexMaswe(root) {
  for (const file of walk(join(root, 'weaknesses'))) {
    if (!/MASWE-\d+\.md$/.test(file)) continue;
    const { data, body } = parseFrontMatter(readFileSync(file, 'utf8'));
    const m = data.mappings ?? {};
    const path = posix(relative(root, file));
    add({
      id: data.id ?? basename(file, '.md'),
      kind: 'weakness',
      title: data.title,
      platforms: platformsOf(data.platform),
      masvs: masvsCatFromPath(path),
      masvs_v2: asList(m['masvs-v2']),
      cwe: asList(m.cwe).map((c) => `CWE-${c}`),
      status: statusOf(data),
      profiles: asList(data.profiles),
      summary: data.requirement ? stripMd(String(data.requirement)) : summarize(body),
      terms: codeTerms(body, 10),
      src: 'maswe',
      path,
    });
  }
}

// ---------- ASVS 5.0 (one entry per chapter and per requirement) ----------
function indexAsvs(root) {
  const versions = existsSync(root) ? readdirSync(root).filter((d) => /^\d+\.\d+(\.\d+)?$/.test(d)) : [];
  const ver = versions.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
  if (!ver) return null;
  const dir = join(root, ver, 'en');
  for (const file of readdirSync(dir).sort()) {
    const m = file.match(/^0x\d+-V(\d+)-(.+)\.md$/);
    if (!m) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    const chapter = `V${m[1]}`;
    const path = `${ver}/en/${file}`;
    const objective = (text.match(/## Control Objective\s+([\s\S]*?)\n## /) ?? [])[1] ?? '';
    add({
      id: `ASVS-${chapter}`,
      kind: 'asvs-chapter',
      title: m[2].replace(/-/g, ' '),
      platforms: ['web'],
      chapter,
      summary: summarize(objective),
      src: 'asvs',
      path,
    });
    let section = '';
    for (const line of text.split('\n')) {
      const h = line.match(/^## (V\d+\.\d+) (.+)/);
      if (h) section = `${h[1]} ${h[2].trim()}`;
      const r = line.match(/^\|\s*\*\*(\d+\.\d+\.\d+)\*\*\s*\|\s*(.+?)\s*\|\s*(\d)\s*\|\s*$/);
      if (!r) continue;
      add({
        id: `ASVS-${r[1]}`,
        kind: 'asvs-requirement',
        title: section,
        platforms: ['web'],
        chapter,
        level: Number(r[3]),
        summary: stripMd(r[2]),
        src: 'asvs',
        path,
      });
    }
  }
  return ver;
}

// ---------- TCASVS (Thick Client ASVS): the desktop requirement source ----------
// Same chapter layout as ASVS 5.0, but its own V1..V6 numbering, so ids carry
// the TCASVS- prefix (TCASVS-V3 chapter, TCASVS-3.3.1 requirement) to stay
// distinct from ASVS-V3 / ASVS-3.3.1. Rows: | V3.3.1 | text | level | source |
function indexTcasvs(root) {
  const versions = existsSync(root) ? readdirSync(root).filter((d) => /^\d+\.\d+(\.\d+)?$/.test(d)) : [];
  const ver = versions.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
  if (!ver) return null;
  const dir = join(root, ver, 'en');
  for (const file of readdirSync(dir).sort()) {
    const m = file.match(/^0x\d+-V(\d+)-(.+)\.md$/);
    if (!m) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    const chapter = `V${m[1]}`;
    const path = `${ver}/en/${file}`;
    const objective = (text.match(/## Control Objective\s+([\s\S]*?)\n## /) ?? [])[1] ?? '';
    add({
      id: `TCASVS-${chapter}`,
      kind: 'tcasvs-chapter',
      title: m[2].replace(/-/g, ' '),
      platforms: ['desktop'],
      chapter,
      summary: summarize(objective),
      src: 'tcasvs',
      path,
    });
    let section = '';
    for (const line of text.split('\n')) {
      const h = line.match(/^## (V\d+\.\d+) (.+)/);
      if (h) section = `${h[1]} ${h[2].trim()}`;
      const r = line.match(/^\|\s*V(\d+\.\d+\.\d+)\s*\|\s*(.+?)\s*\|\s*(\d)\s*\|\s*[^|]*\|\s*$/);
      if (!r) continue;
      add({
        id: `TCASVS-${r[1]}`,
        kind: 'tcasvs-requirement',
        title: section,
        platforms: ['desktop'],
        chapter,
        level: Number(r[3]),
        summary: stripMd(r[2]),
        terms: codeTerms(r[2], 6),
        src: 'tcasvs',
        path,
      });
    }
  }
  return ver;
}

// ---------- WSTG ----------
function indexWstg(root) {
  for (const file of walk(join(root, 'document'))) {
    if (!file.endsWith('.md') || basename(file) === 'README.md') continue;
    const text = readFileSync(file, 'utf8');
    const id = (text.match(/\|\s*(WSTG-[A-Z]+-\d+)\s*\|/) ?? [])[1];
    if (!id) continue;
    const title = (text.match(/^# (.+)$/m) ?? [])[1];
    const summary = summarize((text.split(/## Summary/)[1] ?? text).split(/\n## /)[0]);
    const path = posix(relative(root, file));
    add({
      id,
      kind: 'wstg-test',
      title,
      platforms: ['web'],
      chapter: path.split('/')[1],
      summary,
      terms: codeTerms(text, 8),
      cwe: [...new Set([...text.matchAll(/CWE-(\d+)/g)].map((m) => `CWE-${m[1]}`))],
      src: 'wstg',
      path,
    });
  }
}

// ---------- CWE (MITRE) ----------
// Parsing lives in scripts/lib/cwe.mjs (tested against schema 7 and 8 fixtures).
function indexCwe(file) {
  if (!existsSync(file)) {
    console.error(`missing ${file}: run scripts/fetch-sources.sh`);
    process.exit(1);
  }
  let cat;
  try {
    cat = parseCweCatalog(readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`cwe: ${e.message}`);
    process.exit(1);
  }
  for (const e of cat.entries) add({ ...e });
  return cat;
}

/** Offline fallback: the CWE entries and details from the current web index. */
function reuseCwe() {
  const prev = JSON.parse(readFileSync(join(OUT.web, 'index.json'), 'utf8'));
  for (const e of prev.entries) if (e.kind === 'cwe') add({ ...e, asvs: undefined, tcasvs: undefined, wstg: undefined });
  console.warn(`cwe: ${SRC}/cwe/cwec.xml missing; reusing CWE ${prev.sources.cwe.version} from the current index`);
  return { version: prev.sources.cwe.version, date: prev.sources.cwe.committed, schema: prev.sources.cwe.schema, details: JSON.parse(readFileSync(join(OUT.web, 'cwe.json'), 'utf8')) };
}

// ASVS 5.0 dropped the CWE column. Its repo keeps the last mapping, keyed by the
// pre-renumbering "5.0.be" ids, plus a be -> 5.0.0 id map. Join the two.
function asvsCweMap(root) {
  const dir = join(root, '5.0', 'mappings');
  const cweFile = join(dir, 'v5.0.be_cwe_mapping.json');
  const mapFile = join(dir, 'mapping_v5.0.be_to_v5.0.0.yml');
  if (!existsSync(cweFile) || !existsSync(mapFile)) return new Map();
  const be = JSON.parse(readFileSync(cweFile, 'utf8'));
  const out = new Map();
  for (const line of readFileSync(mapFile, 'utf8').split('\n')) {
    const m = line.match(/^v5\.0\.be-([\d.]+):\s*v5\.0\.0-([\d.]+)/);
    if (!m || !be[`v5.0.be-${m[1]}`]) continue;
    const ids = String(be[`v5.0.be-${m[1]}`]).split(/[,\s]+/).filter(Boolean).map((c) => `CWE-${c}`);
    out.set(`ASVS-${m[2]}`, [...new Set([...(out.get(`ASVS-${m[2]}`) ?? []), ...ids])]);
  }
  return out;
}

// TCASVS publishes its CWE ids in the TASVS -> TCASVS migration file, not in the
// requirement tables. A requirement built from two TASVS ones is listed twice; the
// entry that moved in from another chapter goes last, because the other one is
// about the requirement itself.
function tcasvsCweMap(root) {
  const dir = join(root, '5.0', 'mappings');
  const file = existsSync(dir) && readdirSync(dir).find((f) => /^mapping_tasvs_to_tcasvs_.*\.yml$/.test(f));
  if (!file) {
    console.error(`tcasvs: no mapping_tasvs_to_tcasvs_*.yml in ${dir}: check where this TCASVS revision keeps its CWE mapping`);
    process.exit(1);
  }
  const rows = [];
  for (const block of readFileSync(join(dir, file), 'utf8').split(/\n(?=\S)/)) {
    const field = (k) => (block.match(new RegExp(`^  ${k}:\\s*(\\S+)\\s*$`, 'm')) ?? [])[1];
    const id = (field('tcasvs-id') ?? '').match(/^V(\d+\.\d+\.\d+)$/);
    if (id && /^\d+$/.test(field('cwe') ?? '')) rows.push({ id: `TCASVS-${id[1]}`, cwe: `CWE-${field('cwe')}`, moved: field('action') === 'move' });
  }
  const out = new Map();
  for (const r of rows.sort((a, b) => a.moved - b.moved)) out.set(r.id, [...new Set([...(out.get(r.id) ?? []), r.cwe])]);
  return out;
}

// Four TCASVS requirements name a CWE that can't be cited: three CWE categories
// (265, 310, 320), which are not weaknesses, and the deprecated CWE-377, for which
// MITRE names no replacement. These are this project's picks, not TCASVS's, and
// `trace` marks them so. TCASVS-5.1.1 (a key management policy, CWE-320) has none:
// no current weakness describes a missing policy.
const TCASVS_CWE_SUGGESTED = {
  'TCASVS-2.4.6': ['CWE-653'], // CWE-265: sandboxing is isolation between privilege levels
  'TCASVS-3.5.2': ['CWE-379'], // CWE-377: its child for temporary files in shared directories
  'TCASVS-5.2.1': ['CWE-636'], // CWE-310: "fail securely"; TCASVS uses CWE-636 for 6.5.2
};

// No official ASVS <-> WSTG mapping exists. This is a curated chapter-level map
// so `trace` can point from a requirement to the WSTG category that tests it.
const ASVS_TO_WSTG = {
  V1: ['11-Injection', '15-Client-side'],
  V2: ['14-Business_Logic', '11-Injection'],
  V3: ['15-Client-side'],
  V4: ['16-API_Testing'],
  V5: ['14-Business_Logic', '06-Configuration_and_Deployment_Management'],
  V6: ['08-Authentication', '07-Identity_Management'],
  V7: ['10-Session_Management'],
  V8: ['09-Authorization'],
  V9: ['10-Session_Management'],
  V10: ['09-Authorization', '08-Authentication'],
  V11: ['13-Weak_Cryptography'],
  V12: ['13-Weak_Cryptography'],
  V13: ['06-Configuration_and_Deployment_Management', '05-Information_Gathering'],
  V14: ['06-Configuration_and_Deployment_Management', '13-Weak_Cryptography'],
  V15: ['11-Injection', '14-Business_Logic'],
  V16: ['12-Error_Handling'],
  V17: ['15-Client-side'],
};

// ---------- reverse links ----------
const DROPPED = new Set();
function link() {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const push = (id, field, v) => {
    const e = byId.get(id);
    if (!e) return;
    e[field] ??= [];
    if (!e[field].includes(v)) e[field].push(v);
  };
  for (const e of entries) {
    if (e.kind === 'test') {
      e.maswe?.forEach((w) => push(w, 'tests', e.id));
      e.best?.forEach((b) => push(b, 'tests', e.id));
    }
    if (e.kind === 'demo') e.test?.forEach((t) => push(t, 'demos', e.id));
    if (e.kind === 'weakness') e.masvs_v2?.forEach((c) => push(c, 'maswe', e.id));
    if (e.kind === 'asvs-requirement') e.cwe?.forEach((c) => push(c, 'asvs', e.id));
    if (e.kind === 'wstg-test') e.cwe?.forEach((c) => push(c, 'wstg', e.id));
    if (e.kind === 'tcasvs-requirement') e.cwe?.forEach((c) => push(c, 'tcasvs', e.id));
  }
  // Tests inherit their MASVS controls from their weaknesses.
  for (const e of entries) {
    if (e.kind === 'test' && e.maswe) {
      const ctl = new Set(e.maswe.flatMap((w) => byId.get(w)?.masvs_v2 ?? []));
      if (ctl.size) e.masvs_v2 = [...ctl];
    }
    // Drop CWE links that point outside the weakness catalog (categories, views,
    // ids MITRE never published). Deprecated weaknesses stay: they are indexed as
    // stubs that name their replacements.
    if (e.kind === 'wstg-test' || e.kind === 'asvs-requirement' || e.kind === 'tcasvs-requirement') {
      if (e.cwe) {
        // Keep what TCASVS said, so `trace` can explain why it shows no official CWE.
        const outside = e.cwe.filter((c) => !byId.has(c));
        if (e.kind === 'tcasvs-requirement' && outside.length) e.cwe_dropped = outside;
        for (const c of e.cwe) if (!byId.has(c)) DROPPED.add(`${e.id} -> ${c}`);
        e.cwe = e.cwe.filter((c) => byId.has(c));
      }
      if (!e.cwe?.length) delete e.cwe;
    }
    // MITRE sometimes suggests a category as the replacement; keep weakness ids only.
    if (e.replaced_by) e.replaced_by = e.replaced_by.filter((c) => byId.has(c));
    if (e.replaced_by && !e.replaced_by.length) delete e.replaced_by;
    for (const f of ['tests', 'demos', 'maswe', 'asvs', 'tcasvs', 'wstg']) if (e[f]) e[f].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }
}

// ---------- main ----------
const sources = {};
for (const [key, r] of Object.entries(REPOS)) {
  const dir = join(SRC, r.dir);
  const pin = LOCK[key];
  if (!pin) {
    console.error(`${key} is not pinned in ${LOCK_FILE}: run node scripts/lock.mjs update ${key}`);
    process.exit(1);
  }
  const head = existsSync(dir) ? git(dir, 'rev-parse', 'HEAD') : null;
  if (head !== pin.commit) {
    console.error(`${dir} is at ${head ?? 'nothing'}, but ${LOCK_FILE} pins ${pin.commit}: run scripts/fetch-sources.sh ${SRC}`);
    process.exit(1);
  }
  // Newest release tag upstream, so `sg info` can say whether the pin is behind.
  const tags = (git(dir, 'ls-remote', '--tags', '--refs', 'origin') ?? '')
    .split('\n')
    .map((l) => l.split('refs/tags/')[1])
    .filter((t) => t && RELEASE_TAG.test(t))
    .sort(byVersionDesc);
  sources[key] = {
    repo: r.repo,
    track: pin.track,
    ref: pin.ref,
    commit: pin.commit,
    committed: git(dir, 'log', '-1', '--format=%cs'),
    branch: r.branch,
    latest_tag: tags[0],
    web: r.web,
  };
}
const ORDER = ['masvs-control', 'weakness', 'test', 'best-practice', 'knowledge', 'demo', 'technique', 'tool', 'app', 'test-v1', 'asvs-chapter', 'asvs-requirement', 'tcasvs-chapter', 'tcasvs-requirement', 'cwe', 'wstg-test'];

function write(profile, srcKeys, license, extra = {}) {
  entries.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  const counts = entries.reduce((acc, e) => ((acc[e.kind] = (acc[e.kind] ?? 0) + 1), acc), {});
  const index = { schema: 3, profile, license, sources: Object.fromEntries(srcKeys.map((k) => [k, sources[k]])), counts, ...extra };
  mkdirSync(OUT[profile], { recursive: true });
  // One entry per line: compact, but diffs stay readable in the weekly commit.
  const json = `{\n${Object.entries(index)
    .map(([k, v]) => `"${k}":${JSON.stringify(v)},`)
    .join('\n')}\n"entries":[\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]}\n`;
  writeFileSync(join(OUT[profile], 'index.json'), json);
  console.log(`${profile}: ${entries.length} entries`, counts);
}

// Mobile: MASVS -> MASWE -> MASTG.
entries = [];
indexMastg(join(SRC, REPOS.mastg.dir));
indexMasvs(join(SRC, REPOS.masvs.dir));
indexMaswe(join(SRC, REPOS.maswe.dir));
link();
write('mobile', ['mastg', 'masvs', 'maswe'], 'Derived from OWASP MASTG, MASVS and MASWE. CC BY-SA 4.0. See NOTICE.md.');

// Web: ASVS -> CWE -> WSTG, plus TCASVS for desktop clients.
entries = [];
sources.asvs.version = indexAsvs(join(SRC, REPOS.asvs.dir));
sources.tcasvs.version = indexTcasvs(join(SRC, REPOS.tcasvs.dir));
const cweMap = new Map([...asvsCweMap(join(SRC, REPOS.asvs.dir)), ...tcasvsCweMap(join(SRC, REPOS.tcasvs.dir))]);
for (const e of entries) {
  if (cweMap.has(e.id)) e.cwe = cweMap.get(e.id);
  if (TCASVS_CWE_SUGGESTED[e.id]) e.cwe_suggested = TCASVS_CWE_SUGGESTED[e.id];
  if (e.kind === 'asvs-chapter') e.wstg_categories = ASVS_TO_WSTG[e.chapter];
}
indexWstg(join(SRC, REPOS.wstg.dir));
const cweXml = join(SRC, 'cwe', 'cwec.xml');
const cwe = !existsSync(cweXml) && 'reuse-cwe' in args ? reuseCwe() : indexCwe(cweXml);
if (LOCK.cwe && cwe.version !== LOCK.cwe.ref) {
  console.error(`CWE catalog is ${cwe.version}, but ${LOCK_FILE} pins ${LOCK.cwe.ref}: run scripts/fetch-sources.sh ${SRC}`);
  process.exit(1);
}
sources.cwe = { repo: 'MITRE CWE', track: 'version', ref: cwe.version, version: cwe.version, committed: cwe.date, schema: cwe.schema?.xsd, url: LOCK.cwe?.url, sha256: LOCK.cwe?.sha256 ?? undefined, web: SOURCES.cwe.web };
link();
if (DROPPED.size) console.log(`web: dropped ${DROPPED.size} upstream CWE links to ids outside the weakness catalog (categories or views), e.g. ${[...DROPPED].slice(0, 3).join(', ')}`);
write('web', ['asvs', 'tcasvs', 'wstg', 'cwe'], 'Derived from OWASP ASVS, TCASVS and WSTG (CC BY-SA 4.0) and MITRE CWE (CWE Terms of Use). See NOTICE.md.');
writeFileSync(join(OUT.web, 'cwe.json'), `{\n${Object.entries(cwe.details).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`);
