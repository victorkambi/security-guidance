// Source integrity: checksum verification (fail closed), the CWE parser against
// schema 7 and 8 catalogs, and consistency between sources.lock.json and the
// metadata each generated index records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { verifyDownload, sha256, isZip } from '../scripts/lib/integrity.mjs';
import { parseCweCatalog, catalogHeader, SUPPORTED_SCHEMA_MAJORS } from '../scripts/lib/cwe.mjs';
import { INDEX_FILES, majorOf } from '../scripts/lib/sources.mjs';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const lock = JSON.parse(read('sources.lock.json')).sources;
const schema8 = read('test/fixtures/cwe/cwec_schema8.xml');
// The same content as CWE 4.x would ship it: schema 7 namespace, attributes reordered.
const schema7 = schema8
  .replace(/cwe-8/g, 'cwe-7')
  .replace('cwe_schema_v8.0.xsd', 'cwe_schema_v7.4.xsd')
  .replace('Version="5.0"', 'Version="4.21"')
  .replace(/<Weakness ID="(\d+)" Name="([^"]+)" Abstraction="([^"]+)"/g, '<Weakness Abstraction="$3" Name="$2" ID="$1"');

// A minimal valid ZIP: one stored (uncompressed) member.
function zipOf(name, content) {
  const data = Buffer.from(content);
  const n = Buffer.from(name);
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt32LE(data.length, 18);
  h.writeUInt32LE(data.length, 22);
  h.writeUInt16LE(n.length, 26);
  return Buffer.concat([h, n, data]);
}

test('integrity: correct checksum passes, wrong or missing checksum fails closed', () => {
  const zip = zipOf('cwec_v9.9.xml', '<Weakness_Catalog/>');
  const good = sha256(zip);
  assert.ok(isZip(zip));
  assert.deepEqual(verifyDownload(zip, good), { ok: true, actual: good });
  const wrong = verifyDownload(zip, 'f'.repeat(64));
  assert.equal(wrong.ok, false);
  assert.match(wrong.error, /sha256 mismatch/);
  const missing = verifyDownload(zip, null);
  assert.equal(missing.ok, false, 'no pinned checksum must not pass');
  assert.match(missing.error, /no sha256 pinned/);
  assert.equal(verifyDownload(zip, 'abc').ok, false, 'malformed pin');
});

test('integrity: development override accepts a missing checksum, never a wrong one', () => {
  const zip = zipOf('a.xml', 'x');
  const r = verifyDownload(zip, null, { allowUnverified: true });
  assert.equal(r.ok, true);
  assert.match(r.warning, /development override/);
  assert.equal(verifyDownload(zip, '0'.repeat(64), { allowUnverified: true }).ok, false);
});

test('integrity: an HTML error page saved as the zip is rejected', () => {
  const page = Buffer.from('<!DOCTYPE html><html><body>403 Forbidden</body></html>');
  const r = verifyDownload(page, sha256(page));
  assert.equal(r.ok, false);
  assert.match(r.error, /not a ZIP archive/);
});

test('lock.mjs verify: exit status follows the pinned checksum', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sg-verify-'));
  try {
    const file = join(dir, 'cwec.zip');
    writeFileSync(file, zipOf('cwec.xml', 'not the pinned catalog'));
    const run = (env = {}) => spawnSync('node', ['scripts/lock.mjs', 'verify', 'cwe', file], { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });
    const r = run();
    assert.equal(r.status, 1, 'mismatching download must fail');
    assert.match(r.stderr, /sha256 mismatch/);
    assert.equal(run({ SG_ALLOW_UNVERIFIED: '1' }).status, 1, 'the override never accepts a mismatch');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sources.lock.json: CWE is pinned by version and a real sha256', () => {
  assert.equal(lock.cwe.track, 'version');
  assert.match(lock.cwe.ref, /^\d+\.\d+(\.\d+)?$/);
  assert.match(lock.cwe.sha256 ?? '', /^[0-9a-f]{64}$/, 'CWE must carry a sha256');
  assert.equal(lock.cwe.url, `https://cwe.mitre.org/data/xml/cwec_v${lock.cwe.ref}.xml.zip`);
  for (const [k, e] of Object.entries(lock)) if (e.track !== 'version') assert.match(e.commit, /^[0-9a-f]{40}$/, `${k} commit`);
  const plan = execFileSync('node', ['scripts/lock.mjs', 'plan'], { cwd: root, encoding: 'utf8' });
  assert.match(plan, new RegExp(`^cwe\\tzip\\t\\S+\\t${lock.cwe.sha256}\\tcwe$`, 'm'), 'fetch plan passes the sha256 on');
});

test('lock.mjs: a held source stays put until upstream tags the release', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sg-hold-'));
  try {
    const up = join(dir, 'wstg.git');
    const git = (...a) => execFileSync('git', ['-C', up, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', ...a], { encoding: 'utf8' }).trim();
    execFileSync('git', ['init', '-q', '-b', 'master', up]);
    git('commit', '-q', '--allow-empty', '-m', 'one');
    git('tag', 'v4.2');
    const pinned = git('rev-parse', 'HEAD');
    git('commit', '-q', '--allow-empty', '-m', 'renumber');
    const file = join(dir, 'sources.lock.json');
    const pin = { repo: 'OWASP/wstg', track: 'branch', ref: 'master', commit: pinned };
    writeFileSync(file, JSON.stringify({ schema: 1, sources: { wstg: pin } }));
    // Serve github.com/OWASP/wstg from the local repository: no network.
    const env = { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${up}.insteadOf`, GIT_CONFIG_VALUE_0: 'https://github.com/OWASP/wstg.git' };
    const run = (...a) => execFileSync('node', [join(root, 'scripts/lock.mjs'), ...a], { cwd: dir, encoding: 'utf8', env });
    const wstg = () => JSON.parse(readFileSync(file, 'utf8')).sources.wstg;

    run('hold', 'wstg', 'v5.0');
    assert.deepEqual(wstg(), { ...pin, hold: 'v5.0' });
    assert.match(run('update', 'wstg', '--track', 'branch,version'), /Held:\nwstg: kept/);
    assert.match(run('update', 'wstg'), /No pins moved/, 'naming the source does not end the hold');
    assert.deepEqual(wstg(), { ...pin, hold: 'v5.0' });

    git('tag', 'v5.0');
    // The refresh workflow reads the moved pins from the lines before the first blank one.
    assert.equal(run('update', 'wstg', '--track', 'branch,version').split('\n\n')[0], 'No pins moved.', 'a release to review is not in the moved block');
    assert.match(run('update', 'wstg', '--track', 'branch,version'), /No pins moved[\s\S]*not applied[\s\S]*wstg .* -> v5\.0/, 'the weekly job reports the release');
    assert.equal(wstg().commit, pinned);
    run('update', 'wstg');
    assert.deepEqual(wstg(), { repo: 'OWASP/wstg', track: 'tag', ref: 'v5.0', commit: git('rev-parse', 'HEAD') });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fetch-sources.sh verifies the catalog and fails closed', () => {
  const src = read('scripts/fetch-sources.sh');
  assert.match(src, /lock\.mjs" verify/);
  assert.doesNotMatch(src, /no sha256 pinned yet/, 'the old warn-and-continue path is gone');
  assert.match(src, /set -euo pipefail/);
});

for (const [name, xml, version, major] of [
  ['schema 8 (CWE 5.x)', schema8, '5.0', 8],
  ['schema 7 (CWE 4.x)', schema7, '4.21', 7],
]) {
  test(`cwe parser: ${name}`, () => {
    const cat = parseCweCatalog(xml);
    assert.equal(cat.version, version);
    assert.equal(cat.schema.major, major);
    const byId = Object.fromEntries(cat.entries.map((e) => [e.id, e]));
    assert.deepEqual(Object.keys(byId).sort(), ['CWE-1039', 'CWE-613', 'CWE-89'], 'weaknesses only, no groupings or categories');
    assert.equal(byId['CWE-89'].abstraction, 'Base');
    assert.ok(byId['CWE-89'].parents.includes('CWE-943'));
    assert.ok(byId['CWE-89'].terms.includes('SQL Injection'));
    assert.deepEqual(byId['CWE-89'].aka, ['SQL Injection'], 'Common-Name alternate term kept as aka');
    assert.ok(cat.details['CWE-89'].mitigations.length > 0, 'mitigations survive');
    assert.ok(cat.details['CWE-89'].detection.length > 0, 'detection methods survive');
    assert.ok(cat.details['CWE-89'].mitigations.every((m) => m.text && m.phase));
    // Deprecated weaknesses stay resolvable and name MITRE's suggested replacements.
    assert.equal(byId['CWE-613'].status, 'deprecated');
    assert.ok(byId['CWE-613'].replaced_by.includes('CWE-1463'));
    assert.equal(cat.details['CWE-613'], undefined);
    // Schema 8 Custom_Phase ("AI: Training") is kept with the mitigation's phases.
    assert.ok(cat.details['CWE-1039'].mitigations.some((m) => /AI: /.test(m.phase)));
  });
}

test('cwe parser: rejects an unknown schema major and non-catalog input', () => {
  assert.deepEqual(SUPPORTED_SCHEMA_MAJORS, [7, 8]);
  assert.throws(() => catalogHeader(schema8.replace(/cwe-8/g, 'cwe-9')), /supports cwe-7, cwe-8/);
  assert.throws(() => parseCweCatalog('<html></html>'), /not a CWE catalog/);
  assert.throws(() => parseCweCatalog(schema8.replace(/<Weakness [\s\S]*<\/Weakness>/, '')), /no <Weakness> entries/);
});

test('indexes record the source versions they were built from', () => {
  const web = JSON.parse(read(INDEX_FILES.web));
  const mobile = JSON.parse(read(INDEX_FILES.mobile));
  const cwe = web.sources.cwe;
  assert.equal(cwe.version, lock.cwe.ref);
  assert.equal(cwe.ref, lock.cwe.ref);
  assert.equal(cwe.sha256, lock.cwe.sha256, 'index records the verified checksum');
  assert.equal(cwe.url, lock.cwe.url);
  assert.ok(SUPPORTED_SCHEMA_MAJORS.includes(Number(majorOf(cwe.schema))), `schema ${cwe.schema}`);
  for (const [k, s] of Object.entries({ ...mobile.sources, ...web.sources })) {
    if (k === 'cwe') continue;
    assert.equal(s.commit, lock[k].commit, `${k} commit`);
    assert.match(s.committed ?? '', /^\d{4}-\d{2}-\d{2}$/, `${k} commit date`);
  }
  assert.match(execFileSync('node', [join(root, INDEX_FILES.web.replace('data/index.json', 'scripts/sg.mjs')), 'info'], { encoding: 'utf8' }), new RegExp(`CWE ${lock.cwe.ref.replace('.', '\\.')}.*XML schema .*sha256 ${lock.cwe.sha256.slice(0, 12)}`, 's'));
});
