// Eval cases, skill metadata and manifests. Runs no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validate, validateCase, listCases, report, compare, stage, runArgs, checkId, idsIn, frontmatter } from '../scripts/evals.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const PLUGINS = ['mobile-security-guidance', 'web-security-guidance'];
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

test('every eval case is well formed and cites only real, current ids', () => {
  const { errors, summary } = validate();
  assert.deepEqual(errors, []);
  const domains = new Set(Object.keys(summary).map((k) => k.split('/')[0]));
  assert.deepEqual([...domains].sort(), ['desktop', 'mobile', 'web']);
  const negatives = Object.values(summary).reduce((s, v) => s + v.negative, 0);
  assert.ok(negatives >= 3, `want negative cases, have ${negatives}`);
});

test('validator rejects broken cases', () => {
  const src = listCases('web-security-guidance').find((c) => c.name === 'sql-injection-fix');
  const tmp = mkdtempSync(join(tmpdir(), 'sg-eval-'));
  try {
    const dir = join(tmp, src.name);
    cpSync(src.dir, dir, { recursive: true });
    const exp = readJson(join(dir, 'expected.json'));
    exp.findings[0].ids = ['CWE-99999', 'CWE-613'];
    exp.findings[0].where = `${exp.findings[0].where.split(':')[0]}:9999`;
    exp.rubric['99-ghost'] = 'vibes';
    exp.id_titles['CWE-613'] = 'Some Other Weakness';
    writeFileSync(join(dir, 'expected.json'), JSON.stringify(exp));
    const { errors } = validateCase({ plugin: 'web-security-guidance', name: src.name, dir });
    const text = errors.join('\n');
    assert.match(text, /CWE-99999 not in the index/);
    assert.match(text, /CWE-613 deprecated upstream/);
    assert.match(text, /line 9999 past end/);
    assert.match(text, /criterion "vibes" not in vocabulary/);
    assert.match(text, /99-ghost has no grader file/);
    assert.match(text, /CWE-613 now means ".+", case expects "Some Other Weakness"/);
    assert.match(text, /CWE-99999 has no id_titles entry/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('id extraction and lookup', () => {
  assert.deepEqual(idsIn('see ASVS-9.1.1. and CWE-347, TCASVS-3.3.1, MASWE-0006 and MASVS-NETWORK'),
    ['ASVS-9.1.1', 'CWE-347', 'TCASVS-3.3.1', 'MASWE-0006', 'MASVS-NETWORK']);
  assert.equal(checkId('CWE-89'), null);
  assert.equal(checkId('MASVS-NETWORK'), null);
  assert.equal(checkId('ASVS-V9'), null);
  assert.equal(checkId('CWE-613'), 'deprecated upstream');
  assert.equal(checkId('MASWE-9999'), 'not in the index');
});

test('report groups by platform and flags false positives and unknown ids', () => {
  const agg = {
    model: 'test-model',
    cases: [
      { name: 'jwt-validation-audit', score: 0.9, pass_rate: 1, cost_usd: 0.4,
        runs: [{ last_message: 'Critical: ASVS-9.1.1 and CWE-347; also CWE-99999', graders: [{ name: '01-identification', passed: true }] }] },
      { name: 'bearer-api-csrf-negative', score: 0.25,
        runs: [{ graders: { '01-no-csrf': { passed: false }, '03-not-inspected': { passed: true } } }] },
      { name: 'android-token-storage-audit', score: 1, runs: [] },
      { name: 'not-a-case', runs: [] },
    ],
  };
  const r = report(agg);
  assert.deepEqual(Object.keys(r.byDomain).sort(), ['mobile', 'unknown', 'web']);
  const jwt = r.rows.find((x) => x.name === 'jwt-validation-audit');
  assert.deepEqual(jwt.incorrectRefs, ['CWE-99999 (not in the index)']);
  assert.ok(jwt.expected[0].includes('CWE-347'));
  const neg = r.rows.find((x) => x.name === 'bearer-api-csrf-negative');
  assert.deepEqual(neg.falsePositives, ['01-no-csrf']);
  assert.equal(r.totals.web.falsePositiveCases, 1);

  const c = compare(agg, { cases: [{ name: 'jwt-validation-audit', score: 0.5, runs: [] }] });
  assert.equal(c.rows[0].delta.toFixed(1), '-0.4');
  assert.ok(c.removed.includes('bearer-api-csrf-negative'));
});

test('report reads the two arms claude plugin eval writes', () => {
  const g = (name, passed, evidence) => ({ name, passed, evidence });
  const r = report({
    costUsd: 0.5,
    cases: [{
      name: 'jwt-validation-audit',
      aggregates: { score: 1, scoreWithout: 0.5, delta: 0.5 },
      arms: {
        with: [{ costUsd: 0.3, judgeCostUsd: 0.01, error: null, graders: [g('01-identification', true, 'CWE-99999'), g('99-skill-fired', true)] }],
        without: [{ costUsd: 0.2, judgeCostUsd: 0.01, error: 'timed out', graders: [g('01-identification', false)] }],
      },
    }],
  });
  const [row] = r.rows;
  assert.deepEqual([row.score, row.baseline, row.delta, row.runs], [1, 0.5, 0.5, 1]);
  assert.equal(row.cost.toFixed(2), '0.52');
  assert.deepEqual(row.skillFired, { pass: 1, total: 1 });
  assert.deepEqual(row.errors, ['timed out']);
  assert.deepEqual(row.incorrectRefs, ['CWE-99999 (not in the index)']);
  assert.deepEqual(r.criteria.identification, { with: { pass: 1, total: 1 }, without: { pass: 0, total: 1 } });
  assert.deepEqual(r.split.with, { answer: { pass: 1, total: 1 }, sources: { pass: 0, total: 0 } });
});

test('answer graders may not ask for ids or read the session log', () => {
  const c = listCases('web-security-guidance').find((x) => x.name === 'jwt-validation-audit');
  const tmp = mkdtempSync(join(tmpdir(), 'sg-eval-'));
  try {
    const dir = join(tmp, c.name);
    cpSync(c.dir, dir, { recursive: true });
    writeFileSync(join(dir, 'graders', '01-identification.md'), '---\ntype: llm\nfocus: trace\n---\n\nReports it and cites CWE-347.\n');
    const text = validateCase({ ...c, dir }).errors.join('\n');
    assert.match(text, /01-identification asks for CWE-347/);
    assert.match(text, /01-identification judges the session log/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a staged plugin holds each case once, and runs get the tools the skill needs', () => {
  for (const p of PLUGINS) {
    const { tmp, dir } = stage(p);
    try {
      assert.ok(!existsSync(join(dir, 'skills', p, 'evals')));
      for (const c of listCases(p)) assert.ok(existsSync(join(dir, 'evals', c.name, 'graders', '99-skill-fired.md')));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  const args = runArgs('d', ['--runs', '1']);
  assert.ok(args.indexOf('Bash') > args.indexOf('--allow-tools'));
});

test('SKILL.md frontmatter follows the Agent Skills spec', () => {
  for (const p of PLUGINS) {
    const fm = frontmatter(readFileSync(join(ROOT, 'plugins', p, 'skills', p, 'SKILL.md'), 'utf8'));
    assert.ok(fm, `${p}: no frontmatter`);
    assert.equal(fm.data.name, p);
    assert.match(fm.data.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(fm.data.description.length <= 1024, `${p}: description ${fm.data.description.length} chars`);
    assert.ok(fm.body.split('\n').length < 500);
    for (const link of fm.body.matchAll(/\]\(((?:references|scripts)\/[^)#]+)\)/g)) {
      assert.ok(existsSync(join(ROOT, 'plugins', p, 'skills', p, link[1])), `${p}: broken link ${link[1]}`);
    }
  }
});

test('manifests agree on names; versions live in plugin.json only and match', () => {
  const market = readJson(join(ROOT, '.claude-plugin', 'marketplace.json'));
  assert.deepEqual(market.plugins.map((x) => x.name).sort(), PLUGINS);
  const versions = new Set();
  for (const entry of market.plugins) {
    const plugin = readJson(join(ROOT, entry.source, '.claude-plugin', 'plugin.json'));
    assert.equal(plugin.name, entry.name);
    // Claude Code reads plugin.json first and warns when the entry sets a version too.
    assert.equal(entry.version, undefined, `${entry.name}: set the version in plugin.json, not the marketplace entry`);
    assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
    versions.add(plugin.version);
  }
  assert.equal(versions.size, 1, `plugins are released together: ${[...versions]}`);
});

test('trigger queries cover both directions', () => {
  for (const p of PLUGINS) {
    const q = readJson(join(ROOT, 'plugins', p, 'skills', p, 'evals', 'trigger-queries.json'));
    assert.ok(q.some((x) => x.should_trigger) && q.some((x) => !x.should_trigger), p);
  }
});
