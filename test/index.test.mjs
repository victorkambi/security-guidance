import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
