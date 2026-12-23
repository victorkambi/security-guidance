// Release tooling: version checks, notes building blocks, changelog upkeep. Runs no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cmpSemver, groupCommits, pinLabel, upstreamRows, upsertEntry, checkTag, manifestVersions, PLUGINS } from '../scripts/release.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const readJson = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));

test('semver ordering, pre-releases before releases', () => {
  const v = ['0.10.0', '0.2.0', '1.0.0-rc.1', '1.0.0', '0.9.9'];
  assert.deepEqual(v.sort(cmpSemver), ['0.2.0', '0.9.9', '0.10.0', '1.0.0-rc.1', '1.0.0']);
});

test('manifest versions agree in the working tree', () => {
  const vs = manifestVersions((f) => readJson(f));
  assert.equal(vs.length, PLUGINS.length, "versions belong in plugin.json only");
  assert.equal(new Set(vs.map((x) => x.version)).size, 1, JSON.stringify(vs));
  assert.deepEqual(checkTag(`v${vs[0].version}`, (f) => readJson(f)), []);
  assert.match(checkTag('v9.9.9', (f) => readJson(f))[0], /tag says 9\.9\.9/);
  assert.match(checkTag('latest', (f) => readJson(f))[0], /not v<semver>/);
});

test('commits are grouped by Conventional Commit type; release and bot refresh commits are summarised', () => {
  const { groups, breaking, refreshes } = groupCommits([
    { hash: 'a'.repeat(40), subject: 'feat(web): add X' },
    { hash: 'b'.repeat(40), subject: 'fix(cli)!: rename --foo' },
    { hash: 'c'.repeat(40), subject: 'chore: release 1.2.0' },
    { hash: 'd'.repeat(40), subject: 'chore(index): refresh from upstream' },
    { hash: 'e'.repeat(40), subject: 'chore(index): refresh from upstream' },
    { hash: 'f'.repeat(40), subject: 'tidy things' },
    { hash: '1'.repeat(40), subject: 'docs: y', body: 'BREAKING CHANGE: moved files' },
  ]);
  assert.deepEqual(groups.map((g) => g.title), ['Features', 'Fixes', 'Documentation', 'Other']);
  assert.equal(groups[0].items[0].scope, 'web');
  assert.deepEqual(breaking.map((b) => b.text), ['rename --foo', 'y']);
  assert.equal(refreshes, 2);
});

test('upstream rows label pins and link moved OWASP sources to a compare view', () => {
  const old = {
    masvs: { repo: 'OWASP/masvs', track: 'tag', ref: 'v2.1.0', commit: '8e133d09f4140518ed04cc254b18be9ff4990ffc' },
    wstg: { repo: 'OWASP/wstg', track: 'branch', ref: 'master', commit: 'e89dbd9da300a7acea1d3e6795bf59a0a09a0b29' },
    cwe: { repo: 'MITRE CWE', version: '4.14' },
  };
  const neu = {
    masvs: { ...old.masvs, ref: 'v2.2.0', commit: '1111111111111111111111111111111111111111' },
    wstg: old.wstg,
    cwe: { repo: 'MITRE CWE', version: '5.0', sha256: 'ab' },
    tcasvs: { repo: 'OWASP/TCASVS', track: 'tag', ref: 'v5.0.2', commit: '9c05d7ae8d7a5934688f8e396444c9e0b25a2074' },
  };
  const rows = Object.fromEntries(upstreamRows(old, neu).map((r) => [r.key, r]));
  assert.equal(rows.masvs.from, 'v2.1.0 (8e133d0)');
  assert.equal(rows.masvs.to, 'v2.2.0 (1111111)');
  assert.match(rows.masvs.change, /compare\/8e133d0.*\.\.\.1111111/);
  assert.match(rows.masvs.change, /releases\/tag\/v2\.2\.0/);
  assert.equal(rows.wstg.change, 'unchanged');
  assert.equal(rows.wstg.to, 'master@e89dbd9');
  assert.equal(rows.cwe.from, 'CWE 4.14');
  assert.equal(rows.cwe.to, 'CWE 5.0');
  assert.equal(rows.cwe.change, '**moved**');
  assert.equal(rows.tcasvs.change, 'added');
  assert.equal(pinLabel(undefined), '—');
});

test('changelog entries are upserted newest first, replacing the same version', () => {
  let c = upsertEntry('', '0.2.0', '## 0.2.0 (d)\n\nold');
  c = upsertEntry(c, '0.10.0', '## 0.10.0 (d)\n\nten');
  c = upsertEntry(c, '0.2.0', '## 0.2.0 (d)\n\nnew');
  assert.match(c, /^# Changelog/);
  assert.ok(c.indexOf('## 0.10.0') < c.indexOf('## 0.2.0'));
  assert.equal(c.match(/## 0\.2\.0/g).length, 1);
  assert.match(c, /new/);
  assert.doesNotMatch(c, /old/);
});

test('CHANGELOG.md has an entry for the current version', () => {
  const v = readJson(`plugins/${PLUGINS[0]}/.claude-plugin/plugin.json`).version;
  assert.match(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), new RegExp(`^## ${v.replace(/\./g, '\\.')} `, 'm'));
});

test('skills.sh.json points the skills CLI at every skill folder', () => {
  const { paths } = readJson('skills.sh.json');
  for (const p of PLUGINS) assert.ok(paths.includes(`./plugins/${p}/skills`), p);
});

test('each plugin folder has the README and icon that the plugin directory needs', () => {
  for (const p of PLUGINS) {
    const readme = readFileSync(new URL(`../plugins/${p}/README.md`, import.meta.url), 'utf8');
    assert.ok(readme.replace(/```[\s\S]*?```/g, '').split(/\s+/).length > 40, p);
    const icon = readFileSync(new URL(`../plugins/${p}/.claude-plugin/icon.png`, import.meta.url));
    const [w, h] = [icon.readUInt32BE(16), icon.readUInt32BE(20)];
    assert.ok(w === h && w >= 512 && w <= 2048, `${p}: ${w}x${h}`);
  }
});

test('notes build from git history when it is available', (t) => {
  const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (shallow === 'true') return t.skip('shallow clone');
  const out = execFileSync('node', ['scripts/release.mjs', 'notes', '--to', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /^## \d+\.\d+\.\d+ /);
  for (const h of ['### Upstream sources', '### Index changes', '### Repository changes']) assert.ok(out.includes(h), h);
  for (const k of ['MASTG', 'MASVS', 'MASWE', 'ASVS', 'TCASVS', 'WSTG', 'CWE']) assert.match(out, new RegExp(`\\| ${k} \\|`));
});
