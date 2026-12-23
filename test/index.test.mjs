import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { parseFrontMatter } from '../scripts/lib/frontmatter.mjs';

const plugin = (p) => new URL(`../plugins/${p}-security-guidance/skills/${p}-security-guidance/`, import.meta.url);
const load = (p) => JSON.parse(readFileSync(new URL('data/index.json', plugin(p))));
const cli = (p) => (...a) => execFileSync('node', [new URL('scripts/sg.mjs', plugin(p)).pathname, ...a], { encoding: 'utf8' });
const mobile = load('mobile');
const web = load('web');
const M = cli('mobile');
const W = cli('web');

test('front matter: nested map with block list keeps sibling keys', () => {
  const { data } = parseFrontMatter(`---\nid: X\nplatform: [android, ios]\nmappings:\n  masvs-v2: [A-1, B-2]\n  risks:\n  - one\n  cwe: [200]\nrefs:\n- https://a\n---\nbody`);
  assert.deepEqual(data.platform, ['android', 'ios']);
  assert.deepEqual(data.mappings['masvs-v2'], ['A-1', 'B-2']);
  assert.deepEqual(data.mappings.risks, ['one']);
  assert.deepEqual(data.mappings.cwe, ['200']);
  assert.deepEqual(data.refs, ['https://a']);
});

for (const [name, index, kinds] of [
  ['mobile', mobile, { 'masvs-control': 20, weakness: 50, test: 150, demo: 100, 'best-practice': 50 }],
  ['web', web, { 'asvs-requirement': 250, 'asvs-chapter': 14, 'tcasvs-requirement': 120, 'tcasvs-chapter': 6, cwe: 800, 'wstg-test': 80 }],
]) {
  test(`${name}: counts, unique ids, paths`, () => {
    assert.equal(index.profile, name);
    for (const [k, min] of Object.entries(kinds)) assert.ok(index.counts[k] >= min, `${k} >= ${min}`);
    const ids = new Set(index.entries.map((e) => e.id));
    assert.equal(ids.size, index.entries.length);
    for (const e of index.entries) assert.ok(e.path && e.title, e.id);
  });
}

test('mobile: graph links resolve and tests inherit controls', () => {
  const ids = new Set(mobile.entries.map((e) => e.id));
  let dangling = 0;
  for (const e of mobile.entries) for (const f of ['maswe', 'best', 'knowledge', 'tests', 'demos', 'test', 'masvs_v2']) for (const id of e[f] ?? []) if (!ids.has(id)) dangling++;
  assert.ok(dangling < 25, `${dangling} dangling links`);
  assert.ok(mobile.entries.filter((e) => e.kind === 'test').every((t) => t.masvs_v2?.length));
});

test('web: ASVS requirements carry CWE links that resolve', () => {
  const ids = new Set(web.entries.map((e) => e.id));
  const reqs = web.entries.filter((e) => e.kind === 'asvs-requirement');
  assert.ok(reqs.filter((r) => r.cwe).length > 100, 'most requirements mapped to CWE');
  for (const r of reqs) for (const c of r.cwe ?? []) assert.ok(ids.has(c), `${r.id} -> ${c}`);
  const details = JSON.parse(readFileSync(new URL('data/cwe.json', plugin('web'))));
  assert.ok(details['CWE-89']?.mitigations?.length > 0);
});

test('mobile: search, trace, checklist run offline', () => {
  assert.match(M('search', 'FLAG_SECURE', '--limit', '3').split('\n')[0], /MASTG-BEST-0014|MASWE-0038|MASTG-TEST-0291/);
  assert.match(M('search', 'MASWE-0001', '--limit', '1'), /^MASWE-0001/);
  for (const e of JSON.parse(M('search', 'biometric', '--platform', 'ios', '--json', '--limit', '10'))) {
    assert.ok(e.platforms.some((p) => ['ios', 'generic', 'network'].includes(p)), e.id);
  }
  const t = M('trace', 'MASTG-TEST-0287');
  assert.match(t, /MASVS-STORAGE-1/);
  assert.match(t, /MASTG-BEST-0050/);
  assert.match(t, /secure example/);
  assert.match(M('checklist', 'android', '--control', 'MASVS-STORAGE'), /MASVS-STORAGE-1/);
});

test('web: search, get CWE, trace, checklist run offline', () => {
  assert.match(W('search', 'sql injection', '--limit', '5'), /CWE-89/);
  assert.match(W('get', 'CWE-89'), /Potential mitigations/);
  const t = W('trace', 'ASVS-1.2.4');
  assert.match(t, /CWE-89/);
  assert.match(t, /WSTG-INJT-04/);
  assert.match(W('checklist', 'web', '--chapter', 'V6', '--level', '1'), /ASVS-6\.2\.1/);
});

test('web: desktop draws on TCASVS, kept apart from ASVS ids', () => {
  const t = web.entries.filter((e) => e.kind.startsWith('tcasvs'));
  assert.ok(t.every((e) => /^TCASVS-/.test(e.id) && e.platforms.join() === 'desktop'));
  assert.match(W('get', 'TCASVS-3.3.1'), /Credential Manager/);
  const c = W('checklist', 'desktop');
  assert.match(c, /TCASVS-V3 Data Storage/);
  assert.match(c, /ASVS-V3 Web Frontend/);
  assert.match(W('checklist', 'desktop', '--chapter', 'TCASVS-V3', '--level', '1'), /TCASVS-3\.3\.1/);
  assert.match(W('search', 'auto update signature', '--platform', 'desktop', '--limit', '3'), /TCASVS-2\.3\./);
  assert.doesNotMatch(W('search', 'auto update signature', '--platform', 'web', '--limit', '8'), /TCASVS-/);
  assert.match(W('trace', 'TCASVS-3.3.1'), /no testing guide/);
});

test('indexes were built from the revisions pinned in sources.lock.json', () => {
  const lock = JSON.parse(readFileSync(new URL('../sources.lock.json', import.meta.url))).sources;
  for (const index of [mobile, web]) {
    for (const [k, s] of Object.entries(index.sources)) {
      assert.ok(lock[k], `${k} pinned`);
      if (lock[k].commit) assert.equal(s.commit, lock[k].commit, `${k}: index built from ${s.commit}, lock pins ${lock[k].commit}`);
      assert.equal(s.ref, lock[k].ref, `${k} ref`);
    }
  }
  // MASWE renumbered its ids for v1.0.0. A MASTG revision from before that
  // points at the old numbers, so every test must still resolve to a weakness.
  const weaknesses = new Set(mobile.entries.filter((e) => e.kind === 'weakness').map((e) => e.id));
  const tests = mobile.entries.filter((e) => e.kind === 'test');
  assert.ok(tests.every((t) => t.maswe?.some((w) => weaknesses.has(w))), 'MASTG and MASWE pins are compatible');
  assert.match(M('info'), /^Upstream: MASTG .* MASVS .* MASWE /m);
});

test('clean: MkDocs markup becomes plain Markdown, code stays untouched', () => {
  const page = [
    '<!-- editor note -->',
    'See ![diagram](img/a.png) and <img src="x.png" width="10"/> here.{: .center}',
    '!!! warning "Deprecated"',
    '    Use [the best practice](../../best-practices/MASTG-BEST-0050.md) instead.',
    '',
    '    Second paragraph.',
    '',
    '=== "Kotlin"',
    '    ```kotlin',
    '    val x = 1 // [not a link](foo.md)',
    '    ```',
    '',
    'Read [MASWE-0001](https://mas.owasp.org/MASWE/MASVS-STORAGE/MASWE-0001/) and [the chapter](../Document/0x05d.md#a).',
    '```html',
    '<!-- kept --><img src="kept.png">',
    '```',
  ].join('\n');
  const out = execFileSync('node', [new URL('scripts/sg.mjs', plugin('mobile')).pathname, 'clean', 'MASTG-TEST-0287'], { input: page, encoding: 'utf8' });
  assert.doesNotMatch(out, /editor note|img\/a\.png|x\.png|\{:/);
  assert.match(out, /\(image: diagram\)/);
  assert.match(out, /> \*\*Warning: Deprecated\*\*\n> Use the best practice \(MASTG-BEST-0050\) instead\.\n>\n> Second paragraph\./);
  assert.match(out, /\*\*Kotlin\*\*\n\n```kotlin\nval x = 1 \/\/ \[not a link\]\(foo\.md\)\n```/);
  assert.match(out, /Read MASWE-0001 and the chapter\./);
  assert.match(out, /```html\n<!-- kept --><img src="kept\.png">\n```/);
});

// ---------------------------------------------------------------- index integrity
const ID_FORMAT = {
  'masvs-control': /^MASVS-(STORAGE|CRYPTO|AUTH|NETWORK|PLATFORM|CODE|RESILIENCE|PRIVACY)-\d$/,
  weakness: /^MASWE-\d{4}$/,
  test: /^MASTG-TEST-\d{4}$/,
  'test-v1': /^MASTG-TEST-\d{4}$/,
  'best-practice': /^MASTG-BEST-\d{4}$/,
  knowledge: /^MASTG-KNOW-\d{4}$/,
  demo: /^MASTG-DEMO-\d{4}$/,
  technique: /^MASTG-TECH-\d{4}$/,
  tool: /^MASTG-TOOL-\d{4}$/,
  app: /^MASTG-APP-\d{4}$/,
  'asvs-chapter': /^ASVS-V\d{1,2}$/,
  'asvs-requirement': /^ASVS-\d{1,2}\.\d{1,2}\.\d{1,2}$/,
  'tcasvs-chapter': /^TCASVS-V\d$/,
  'tcasvs-requirement': /^TCASVS-\d\.\d{1,2}\.\d{1,2}$/,
  cwe: /^CWE-\d+$/,
  'wstg-test': /^WSTG-[A-Z]{4}-\d{2}$/,
};
const ID_LIKE = /^(MAS(VS|WE|TG)|T?C?ASVS|CWE|WSTG)-/;

test('ids: every entry has a known kind, a well-formed id, and ids are unique across both plugins', () => {
  const seen = new Map();
  for (const [name, index] of [['mobile', mobile], ['web', web]]) {
    for (const e of index.entries) {
      assert.ok(ID_FORMAT[e.kind], `${e.id}: unknown kind ${e.kind}`);
      assert.match(e.id, ID_FORMAT[e.kind], `${e.id} (${e.kind})`);
      assert.ok(!seen.has(e.id), `${e.id} in both ${seen.get(e.id)} and ${name}`);
      seen.set(e.id, name);
      assert.ok(index.sources[e.src], `${e.id}: source ${e.src} not recorded`);
    }
  }
});

test('mobile: id-shaped cross references all resolve (MASVS <-> MASWE <-> MASTG)', () => {
  const byId = new Map(mobile.entries.map((e) => [e.id, e]));
  const bad = [];
  for (const e of mobile.entries) {
    for (const f of ['maswe', 'best', 'knowledge', 'tests', 'demos', 'test', 'masvs_v2', 'covered_by', 'prerequisites']) {
      for (const id of e[f] ?? []) if (ID_LIKE.test(id) && !byId.has(id)) bad.push(`${e.id}.${f} -> ${id}`);
    }
  }
  assert.deepEqual(bad, []);
  for (const w of mobile.entries.filter((e) => e.kind === 'weakness')) {
    for (const c of w.masvs_v2 ?? []) assert.equal(byId.get(c)?.kind, 'masvs-control', `${w.id} -> ${c}`);
  }
  for (const t of mobile.entries.filter((e) => e.kind === 'test')) for (const w of t.maswe ?? []) assert.equal(byId.get(w)?.kind, 'weakness', `${t.id} -> ${w}`);
});

test('web: ASVS/CWE/WSTG links resolve; deprecated CWEs in mappings name a replacement', () => {
  const byId = new Map(web.entries.map((e) => [e.id, e]));
  const bad = [];
  for (const e of web.entries) for (const f of ['cwe', 'asvs', 'wstg', 'parents', 'replaced_by']) for (const id of e[f] ?? []) if (!byId.has(id)) bad.push(`${e.id}.${f} -> ${id}`);
  assert.deepEqual(bad, []);
  for (const e of web.entries.filter((x) => x.kind === 'cwe' && x.status === 'deprecated')) {
    assert.ok(!(e.asvs?.length && !e.replaced_by?.length), `${e.id} is mapped but has no replacement`);
    for (const r of e.replaced_by ?? []) assert.notEqual(byId.get(r).status, 'deprecated', `${e.id} -> ${r} is deprecated too`);
  }
  // Reverse links are symmetric.
  for (const r of web.entries.filter((x) => x.kind === 'asvs-requirement')) for (const c of r.cwe ?? []) assert.ok(byId.get(c).asvs?.includes(r.id), `${c}.asvs lacks ${r.id}`);
});

test('web: every TCASVS requirement carries its published CWE, or says why not', () => {
  const byId = new Map(web.entries.map((e) => [e.id, e]));
  const reqs = web.entries.filter((e) => e.kind === 'tcasvs-requirement');
  assert.deepEqual(reqs.filter((r) => !r.cwe && !r.cwe_dropped).map((r) => r.id), [], 'missing from the TCASVS mapping file');
  const live = (c) => byId.get(c)?.kind === 'cwe' && byId.get(c).status !== 'deprecated';
  for (const r of reqs) {
    for (const c of r.cwe ?? []) assert.ok(byId.get(c)?.tcasvs?.includes(r.id), `${c}.tcasvs lacks ${r.id}`);
    for (const c of r.cwe_suggested ?? []) assert.ok(live(c), `${r.id}: suggested ${c} is not a current weakness`);
    // A suggestion only stands in for a link that can't be cited.
    if (r.cwe_suggested) assert.ok(!r.cwe?.some(live), `${r.id}: TCASVS now maps it to a current CWE, remove the suggestion`);
  }
  // Requirements with no citable CWE upstream. A change here needs a look at TCASVS_CWE_SUGGESTED.
  assert.deepEqual(reqs.filter((r) => !r.cwe?.some(live)).map((r) => r.id), ['TCASVS-2.4.6', 'TCASVS-3.5.2', 'TCASVS-5.1.1', 'TCASVS-5.2.1']);
  assert.deepEqual(byId.get('TCASVS-3.2.1').cwe, ['CWE-798', 'CWE-200']);
});

test('trace: TCASVS CWE links are official unless marked', () => {
  assert.match(W('trace', 'TCASVS-3.3.1'), /^  CWE-522 [^~\n]*$/m);
  assert.match(W('trace', 'TCASVS-2.4.6'), /CWE-653 .*~suggested by this project\n.*TCASVS-2\.4\.6 to CWE-265, a CWE category/);
  const policy = W('trace', 'TCASVS-5.1.1');
  assert.match(policy, /CWE-320, a CWE category.*without a CWE/);
  assert.doesNotMatch(policy, /^  CWE-/m);
  assert.match(W('trace', 'CWE-494', '--platform', 'desktop'), /^  TCASVS-2\.3\.3 [^~\n]*$/m);
  assert.match(W('checklist', 'desktop', '--chapter', 'TCASVS-V3'), /TCASVS-3\.3\.1 L1 \[CWE-522\]/);
});

test('mobile -> web: MASWE CWE ids exist in the CWE catalog', () => {
  const cwe = new Map(web.entries.filter((e) => e.kind === 'cwe').map((e) => [e.id, e]));
  for (const w of mobile.entries.filter((e) => e.kind === 'weakness')) {
    for (const c of w.cwe ?? []) {
      assert.ok(cwe.has(c), `${w.id} -> ${c} not in CWE ${web.sources.cwe.version}`);
      if (cwe.get(c).status === 'deprecated') assert.ok(cwe.get(c).replaced_by?.length, `${w.id} -> deprecated ${c} without replacement`);
    }
  }
});

test('TCASVS ids stay isolated from ASVS ids', () => {
  const asvs = new Set(web.entries.filter((e) => e.kind.startsWith('asvs')).map((e) => e.id));
  for (const e of web.entries.filter((x) => x.kind.startsWith('tcasvs'))) {
    assert.ok(!asvs.has(e.id.replace(/^TC/, '')) || e.id.startsWith('TCASVS-'), e.id);
    assert.equal(e.src, 'tcasvs');
  }
  for (const e of web.entries.filter((x) => x.kind.startsWith('asvs'))) assert.ok(!e.id.startsWith('TCASVS'), e.id);
});

// Needs the upstream checkouts (npm run sources); the weekly refresh has them.
const SOURCES_DIR = process.env.SG_SOURCES ?? new URL('../sources', import.meta.url).pathname;
test('every indexed path exists in the pinned upstream checkout', { skip: !existsSync(join(SOURCES_DIR, 'mastg')) && 'no ./sources checkout' }, () => {
  const dirs = { mastg: 'mastg', masvs: 'masvs', maswe: 'maswe', asvs: 'ASVS', tcasvs: 'TCASVS', wstg: 'wstg' };
  const missing = [];
  for (const e of [...mobile.entries, ...web.entries]) if (dirs[e.src] && !existsSync(join(SOURCES_DIR, dirs[e.src], e.path))) missing.push(`${e.id}: ${e.src}/${e.path}`);
  assert.deepEqual(missing.slice(0, 10), []);
});

// ---------------------------------------------------------------- CLI behaviour
test('search relevance: known queries rank the canonical entry in the top 3', () => {
  const cases = [
    [W, ['sql injection'], 'CWE-89'],
    [W, ['server-side request forgery', '--kind', 'cwe'], 'CWE-918'],
    [W, ['path traversal', '--kind', 'cwe'], 'CWE-22'],
    [W, ['cross-site request forgery', '--kind', 'cwe'], 'CWE-352'],
    [W, ['insecure direct object reference', '--kind', 'cwe'], 'CWE-639'],
    [M, ['certificate pinning', '--kind', 'weakness'], 'MASWE-0028'],
    [M, ['allowBackup', '--platform', 'android'], 'MASTG-TEST-'],
  ];
  for (const [cli, args, want] of cases) {
    const top = cli('search', ...args, '--limit', '3').split('\n').filter((l) => ID_LIKE.test(l)).map((l) => l.split(/\s/)[0]);
    assert.ok(top.some((id) => id.startsWith(want)), `${args[0]}: ${want} not in ${top.join(', ')}`);
  }
});

test('platform filtering: web never returns desktop-only entries; mobile ios excludes android-only', () => {
  for (const e of JSON.parse(W('search', 'secure storage of credentials', '--platform', 'web', '--json', '--limit', '20'))) assert.notDeepEqual(e.platforms, ['desktop'], e.id);
  for (const e of JSON.parse(M('search', 'keystore', '--platform', 'ios', '--json', '--limit', '20'))) assert.ok(!(e.platforms.length === 1 && e.platforms[0] === 'android'), e.id);
  assert.throws(() => W('search', 'x', '--platform', 'android'), /unknown platform/);
});

test('trace: deprecated CWE mappings point at MITRE replacements, marked as such', () => {
  const dep = web.entries.find((e) => e.kind === 'cwe' && e.status === 'deprecated' && e.asvs?.length);
  if (!dep) return;
  const t = W('trace', dep.asvs[0]);
  assert.match(t, new RegExp(`${dep.id} .*deprecated by MITRE`));
  for (const r of dep.replaced_by) assert.match(t, new RegExp(`${r} .*~replacement suggested by MITRE`));
  assert.match(W('get', dep.id), /Don't cite it as the weakness for a new finding/);
});

test('checklist: profile filter keeps L2-only weaknesses out of L1', () => {
  const l2Only = mobile.entries.find((e) => e.kind === 'weakness' && e.profiles?.join() === 'L2' && e.status !== 'deprecated');
  assert.ok(l2Only);
  assert.match(M('checklist', 'android', '--profile', 'L2'), new RegExp(l2Only.id));
  assert.doesNotMatch(M('checklist', 'android', '--profile', 'L1'), new RegExp(`${l2Only.id}\\b`));
  const v8 = W('checklist', 'web', '--chapter', 'V8', '--level', '1');
  assert.ok(v8.split('\n').filter((l) => /^- ASVS-8\./.test(l)).every((l) => / L1/.test(l)), 'level filter');
});

test('source-version reporting: info names every pinned source', () => {
  const lock = JSON.parse(readFileSync(new URL('../sources.lock.json', import.meta.url))).sources;
  assert.match(M('info'), new RegExp(`MASTG ${lock.mastg.ref}@${lock.mastg.commit.slice(0, 7)}`));
  assert.match(W('info'), new RegExp(`CWE ${lock.cwe.ref.replace('.', '\\.')}`));
  assert.match(W('info'), /TCASVS v\d/);
});

test('offline: search, trace, checklist, list, info and get CWE/ASVS make no network calls', () => {
  const offline = (p, ...a) =>
    execFileSync('node', ['--import', 'data:text/javascript,globalThis.fetch=()=>{throw new Error("network disabled in test")}', new URL('scripts/sg.mjs', plugin(p)).pathname, ...a], {
      encoding: 'utf8',
      env: { ...process.env, XDG_CACHE_HOME: join(tmpdir(), `sg-offline-${process.pid}`) },
    });
  offline('web', 'search', 'csrf');
  offline('web', 'trace', 'CWE-89');
  offline('web', 'checklist', 'desktop');
  offline('web', 'list', 'tcasvs');
  offline('web', 'info');
  assert.match(offline('web', 'get', 'CWE-89'), /Potential mitigations/);
  assert.match(offline('web', 'get', 'ASVS-1.2.4'), /Level 1/);
  offline('mobile', 'trace', 'MASWE-0001');
  // Upstream pages need the network; offline, get degrades to the index summary.
  assert.match(offline('mobile', 'get', 'MASWE-0001'), /Could not fetch live content .*network disabled/);
});
