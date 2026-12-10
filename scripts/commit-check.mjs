#!/usr/bin/env node
// Checks commit subjects. Release notes and CHANGELOG.md list subjects word for
// word, so the rules for the notes are the rules for the subjects: Conventional
// Commits, short, one action, active voice, imperative verb, simple words
// (ASD-STE100 style). Errors fail; warnings point at wording to reconsider.
//
//   node scripts/commit-check.mjs                 commits since the newest v* tag
//   node scripts/commit-check.mjs <range>         e.g. origin/main..HEAD
//   node scripts/commit-check.mjs --file <path>   one message (commit-msg hook)
//   --strict                                      warnings fail too
//
// The subjects together also go through the avoid-ai-writing detector
// (tools/avoid-ai-writing, MIT, no model, no network); its findings are warnings.
//
// Rules and examples: AGENTS.md, "Commits".

import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

export const TYPES = ['feat', 'fix', 'perf', 'refactor', 'docs', 'test', 'build', 'ci', 'chore', 'revert'];
export const MAX_HEADER = 72;
export const MAX_WORDS = 12;
const HEADER = /^(\w+)(?:\(([a-z0-9-]+)\))?(!)?: (.+)$/;
const SKIP = [/^Merge /, /^chore(\(release\))?: release \d/, /^chore\(index\): refresh from upstream/, /^Revert "/];
// Third-person and past forms of verbs that open subjects in this repo.
const NOT_IMPERATIVE = new Set(['adds', 'fixes', 'updates', 'removes', 'makes', 'uses', 'keeps', 'moves', 'changes', 'improves', 'allows', 'ensures', 'introduces', 'implements', 'creates', 'sets', 'gets', 'shows']);
// Words ASD-STE100 does not approve, or that make a subject vague or promotional,
// with the plain word to use instead.
export const AVOID = {
  leverage: 'use', utilize: 'use', utilise: 'use', facilitate: 'help', enable: 'let', ensure: 'make sure',
  robust: 'strong (or name the property)', seamless: '(remove)', seamlessly: '(remove)', comprehensive: 'full',
  enhance: 'improve (or say what changed)', enhanced: '(say what changed)', streamline: 'simplify', various: '(name them)',
  numerous: 'many', additional: 'more', prior: 'before', via: 'through', 'in order to': 'to',
  very: '(remove)', really: '(remove)', just: '(remove)', simply: '(remove)', basically: '(remove)',
  significantly: '(give the number)', crucial: 'important', essential: 'necessary', delve: '(remove)', holistic: '(remove)',
  'and more': '(name them)', etc: '(name them)', misc: '(name it)', stuff: '(name it)', tweak: 'change', tweaks: 'changes',
};

/** Problems in one commit message: { errors: [], warnings: [] }. */
export function checkMessage(message) {
  const header = message.split('\n')[0].trim();
  const out = { header, errors: [], warnings: [] };
  if (SKIP.some((r) => r.test(header))) return out;
  const m = HEADER.exec(header);
  if (!m) {
    out.errors.push('not "type(scope): subject" (Conventional Commits; scope optional, lowercase)');
    return out;
  }
  const [, type, , , subject] = m;
  if (!TYPES.includes(type)) out.errors.push(`type "${type}" is not one of ${TYPES.join(', ')}`);
  if (header.length > MAX_HEADER) out.errors.push(`${header.length} characters; keep the header to ${MAX_HEADER}`);
  if (/[.!?]$/.test(subject)) out.errors.push('ends with punctuation');
  if (!/^[a-z]/.test(subject)) out.errors.push('subject starts with a capital or a symbol; start with a lowercase verb');
  const first = subject.split(/\s+/)[0].toLowerCase();
  if (/(ed|ing)$/.test(first) || NOT_IMPERATIVE.has(first)) out.errors.push(`starts with "${first}"; use the imperative ("add", "fix", "remove")`);
  const words = subject.split(/\s+/).filter(Boolean);
  if (words.length > MAX_WORDS) out.warnings.push(`${words.length} words; STE keeps an instruction to about ${MAX_WORDS}. Split the change or cut words`);
  if (/;|\band also\b|\bas well as\b|\band (add|remove|fix|update|make|keep|move|show|use|drop|report|open|set|document|explain)\b/.test(subject)) out.warnings.push('more than one action; one commit per change keeps the notes precise');
  if (/\b(is|are|was|were|be|been|being)\s+\w+ed\b/i.test(subject)) out.warnings.push('passive voice; say who or what does the action');
  const lower = ` ${subject.toLowerCase().replace(/[^a-z0-9' -]/g, ' ')} `;
  for (const [w, instead] of Object.entries(AVOID)) if (lower.includes(` ${w} `)) out.warnings.push(`"${w}" → ${instead}`);
  return out;
}

/** avoid-ai-writing findings for a list of subjects, or [] when the detector is absent. */
export function detectorIssues(subjects) {
  const engine = fileURLToPath(new URL('../tools/avoid-ai-writing/patterns.js', import.meta.url));
  if (!existsSync(engine) || !subjects.length) return [];
  const AIDetector = createRequire(import.meta.url)(engine);
  const text = subjects.map((s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`).join('\n');
  const r = AIDetector.analyzeText(text, { contextMode: 'technical', sourceMode: 'plain', destination: null });
  return (r.issues || []).map((i) => `${i.type}: ${i.text}${i.suggestion ? ` (${i.suggestion})` : ''}`);
}

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function defaultRange() {
  try {
    return `${git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*')}..HEAD`;
  } catch {
    return 'HEAD~20..HEAD';
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict');
  const fi = args.indexOf('--file');
  let items;
  if (fi >= 0) {
    const text = readFileSync(args[fi + 1], 'utf8').split('\n').filter((l) => !l.startsWith('#')).join('\n');
    items = [{ hash: 'message', message: text }];
  } else {
    const range = args.find((a) => !a.startsWith('--')) ?? defaultRange();
    const raw = git('log', '--no-merges', '--format=%h%x1f%B%x1e', range);
    items = raw.split('\x1e').map((r) => r.trim()).filter(Boolean).map((r) => {
      const [hash, message] = r.split('\x1f');
      return { hash, message };
    });
    console.log(`Checking ${items.length} commit(s) in ${range}`);
  }
  let errors = 0;
  let warnings = 0;
  for (const it of items) {
    const r = checkMessage(it.message);
    if (!r.errors.length && !r.warnings.length) continue;
    console.log(`\n${it.hash}  ${r.header}`);
    for (const e of r.errors) console.log(`  error:   ${e}`);
    for (const w of r.warnings) console.log(`  warning: ${w}`);
    errors += r.errors.length;
    warnings += r.warnings.length;
  }
  const subjects = items.map((it) => HEADER.exec(checkMessage(it.message).header)?.[4]).filter(Boolean);
  const found = detectorIssues(subjects);
  if (found.length) {
    console.log('\navoid-ai-writing on the subjects (as release-note lines):');
    for (const f of found) console.log(`  warning: ${f}`);
    warnings += found.length;
  }
  console.log(`\n${errors} error(s), ${warnings} warning(s)`);
  process.exit(errors || (strict && warnings) ? 1 : 0);
}
