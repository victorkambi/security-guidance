// Commit subject rules (scripts/commit-check.mjs). Runs no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMessage } from '../scripts/commit-check.mjs';

const errs = (m) => checkMessage(m).errors;
const warns = (m) => checkMessage(m).warnings;

test('good subjects pass', () => {
  for (const m of ['feat(web): add TCASVS desktop checklist', 'fix(index): pin WSTG to e89dbd9', 'ci: check commit subjects', 'docs(mobile)!: rename the fix playbook']) {
    assert.deepEqual(errs(m), [], m);
    assert.deepEqual(warns(m), [], m);
  }
});

test('format, length, case, punctuation and mood are errors', () => {
  assert.match(errs('Add a thing')[0], /Conventional Commits/);
  assert.match(errs('feature: add x')[0], /type "feature"/);
  assert.match(errs(`feat: add ${'x'.repeat(80)}`).join(), /keep the header to 72/);
  assert.match(errs('feat: Add x').join(), /lowercase verb/);
  assert.match(errs('feat: add x.').join(), /punctuation/);
  assert.match(errs('feat: added x').join(), /imperative/);
  assert.match(errs('feat: adds x').join(), /imperative/);
  assert.match(errs('feat: adding x').join(), /imperative/);
});

test('wordy, multi-action, passive and non-STE wording are warnings', () => {
  assert.match(warns('feat: add a b c d e f g h i j k l m').join(), /words/);
  assert.match(warns('docs: explain pins and add a report contract').join(), /more than one action/);
  assert.match(warns('fix: make sure ids are mapped').join(), /passive/);
  assert.match(warns("feat: leverage the index to ensure robust lookups").join(), /"leverage" → use/);
});

test('release, bot refresh and merge commits are skipped', () => {
  for (const m of ['chore: release 0.6.0', 'chore(index): refresh from upstream', 'Merge branch x']) assert.deepEqual(checkMessage(m), { header: m, errors: [], warnings: [] });
});

test('the vendored avoid-ai-writing detector loads and scores subjects', async () => {
  const { detectorIssues } = await import('../scripts/commit-check.mjs');
  assert.ok(Array.isArray(detectorIssues(['add TCASVS desktop checklist'])));
  const loud = detectorIssues(Array(6).fill("leverage a robust, seamless, game-changing pipeline that doesn't just work, it delights"));
  assert.ok(loud.length > 0, 'detector should flag promotional filler');
});
