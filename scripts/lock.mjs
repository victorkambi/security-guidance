#!/usr/bin/env node
// Pins every upstream source to an exact revision in sources.lock.json, so a
// release of this repo always maps to the same OWASP tags and CWE version.
//
//   node scripts/lock.mjs status [--json|--markdown] [--strict]
//                                   pinned vs. indexed vs. newest upstream (network)
//   node scripts/lock.mjs update [key...] [--track t]  move pins to the newest upstream
//                                   (--track tag,branch,version limits which kinds move)
//   node scripts/lock.mjs set <key> <ref>     pin to a tag or branch (cwe: a version, e.g. 5.0)
//   node scripts/lock.mjs hold <key> <tag>    keep a branch-tracked pin where it is until
//                                   upstream publishes that release tag or a newer one
//   node scripts/lock.mjs verify <key> <file> check a downloaded file against its pinned sha256
//   node scripts/lock.mjs plan                tab-separated fetch plan for fetch-sources.sh
//
// Adoption policy (see docs/UPSTREAM.md):
//   weekly      branch-tracked sources (MASTG for now) and CWE releases within
//               the pinned major version move in the refresh-index workflow.
//   deliberate  release tags (MASVS, MASWE, ASVS, TCASVS) and a new CWE major
//               version (new XML schema) move only when a maintainer runs update/set:
//               they can rename ids or change the format, so they are a release here.
//   held        a branch-tracked source with a "hold" tag in the lock never moves with
//               update. When upstream publishes the tag, it becomes a deliberate adoption.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SOURCES, LOCK_FILE, RELEASE_TAG, INDEX_FILES, NOTES, cweZipUrl, byVersionDesc, holdReleased, majorOf } from './lib/sources.mjs';
import { sha256, verifyFile, allowUnverified } from './lib/integrity.mjs';

const argv = process.argv.slice(2);
const flags = {};
const pos = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  else pos.push(argv[i]);
}
const cmd = pos.shift();

const die = (msg) => {
  console.error(msg);
  process.exit(1);
};

const readLock = () => (existsSync(LOCK_FILE) ? JSON.parse(readFileSync(LOCK_FILE, 'utf8')) : { schema: 1, sources: {} });
const writeLock = (lock) => {
  // Keep keys in SOURCES order so diffs stay stable.
  const sources = Object.fromEntries(Object.keys(SOURCES).filter((k) => lock.sources[k]).map((k) => [k, lock.sources[k]]));
  writeFileSync(LOCK_FILE, `${JSON.stringify({ schema: 1, sources }, null, 2)}\n`);
};

// ---------------------------------------------------------------- upstream lookups
const lsRemote = (repo, ...patterns) =>
  execFileSync('git', ['ls-remote', `https://github.com/${repo}.git`, ...patterns], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'));

/** Release tags, newest first, each with the commit it points at (annotated tags peeled). */
function releaseTags(repo) {
  const commit = new Map();
  for (const [sha, ref] of lsRemote(repo, 'refs/tags/*')) {
    const peeled = ref.endsWith('^{}');
    const name = ref.replace('refs/tags/', '').replace('^{}', '');
    if (!RELEASE_TAG.test(name)) continue;
    if (peeled || !commit.has(name)) commit.set(name, sha);
  }
  return [...commit.keys()].sort(byVersionDesc).map((name) => ({ name, commit: commit.get(name) }));
}

const branchHead = (repo, branch) => lsRemote(repo, `refs/heads/${branch}`)[0]?.[0] ?? null;

const UA = { headers: { 'user-agent': 'security-guidance-build' } };

/**
 * Numbered CWE releases, newest first. MITRE's downloads page only links
 * cwec_latest.xml.zip since 2024, so the versioned links come from the release
 * archive page (the downloads page is a fallback for older layouts).
 */
async function cweVersions() {
  const found = new Set();
  const errors = [];
  for (const page of ['https://cwe.mitre.org/data/archive.html', 'https://cwe.mitre.org/data/downloads.html']) {
    try {
      const res = await fetch(page, UA);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${page}`);
      for (const m of (await res.text()).matchAll(/cwec_v(\d+(?:\.\d+)+)\.xml\.zip/g)) found.add(m[1]);
      if (found.size) break;
    } catch (e) {
      errors.push(e.cause?.message ?? e.message);
    }
  }
  if (!found.size) throw new Error(errors.length ? errors.join('; ') : 'no cwec_v*.xml.zip links on the CWE archive or downloads pages');
  return [...found].sort(byVersionDesc);
}

async function sha256Of(url) {
  const res = await fetch(url, UA);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return sha256(Buffer.from(await res.arrayBuffer()));
}

/**
 * The newest revision upstream offers for a source, in lock-entry shape, plus
 * `newestTag` for branch-tracked repos. CWE: the newest release overall, and
 * `sameMajor`, the newest one the weekly job may adopt without a schema review.
 */
async function newest(key, current, { hash = true } = {}) {
  const s = SOURCES[key];
  const track = current?.track ?? s.track;
  if (track === 'version') {
    const versions = await cweVersions();
    const major = majorOf(current?.ref);
    const pick = async (v) => (current?.ref === v && current.sha256 ? current : { track, ref: v, url: cweZipUrl(v), sha256: hash ? await sha256Of(cweZipUrl(v)) : undefined });
    const top = versions[0];
    const same = versions.find((v) => majorOf(v) === major) ?? top;
    return { ...(await pick(top)), sameMajor: same === top ? undefined : await pick(same) };
  }
  if (track === 'tag') {
    const [tag] = releaseTags(s.repo);
    if (!tag) throw new Error(`${s.repo} has no release tags`);
    return { repo: s.repo, track, ref: tag.name, commit: tag.commit };
  }
  const [tag] = releaseTags(s.repo);
  // A held source skips the branch: the release it waits for is the next revision to adopt.
  if (holdReleased(current?.hold, tag?.name)) return { repo: s.repo, track: 'tag', ref: tag.name, commit: tag.commit };
  const ref = current?.ref ?? s.branch;
  const commit = branchHead(s.repo, ref);
  if (!commit) throw new Error(`${s.repo} has no branch ${ref}`);
  return { repo: s.repo, track, ref, commit, newestTag: tag?.name };
}

const short = (e) => (e ? `${e.ref}${e.commit ? ` (${e.commit.slice(0, 7)})` : ''}` : 'unpinned');
const same = (a, b) => a && b && a.ref === b.ref && (a.commit ?? a.sha256) === (b.commit ?? b.sha256);
const lockEntry = ({ sameMajor, newestTag, ...e }) => e;

/** What each plugin index says it was built from, by source key. */
function indexedSources() {
  const out = {};
  for (const [profile, file] of Object.entries(INDEX_FILES)) {
    if (!existsSync(file)) continue;
    // The index header sits on the first lines; parsing all of it is fine (< 1 MB).
    const idx = JSON.parse(readFileSync(file, 'utf8'));
    for (const [k, s] of Object.entries(idx.sources ?? {})) out[k] = { ...s, profile };
  }
  return out;
}

// ---------------------------------------------------------------- status report
/**
 * One row per source:
 *   state     current | behind | unavailable
 *   adoption  weekly (the refresh workflow moves it) | deliberate (a maintainer must)
 *   index     in-sync | stale (index not rebuilt at the pin) | missing
 *   integrity verified | unverified (CWE without sha256)
 */
async function statusReport() {
  const lock = readLock();
  const indexed = indexedSources();
  const rows = [];
  for (const key of Object.keys(SOURCES)) {
    const cur = lock.sources[key];
    const idx = indexed[key];
    const row = { key, track: cur?.track ?? SOURCES[key].track, pinned: cur ? lockEntry(cur) : null, notes: [...(NOTES[key] ?? [])] };
    row.indexed = idx ? { ref: idx.ref, commit: idx.commit, sha256: idx.sha256, committed: idx.committed, profile: idx.profile } : null;
    row.index = !idx ? 'missing' : idx.ref === cur?.ref && (!cur?.commit || idx.commit === cur.commit) ? 'in-sync' : 'stale';
    if (row.track === 'version') row.integrity = cur?.sha256 ? 'verified' : 'unverified';
    try {
      const up = await newest(key, cur, { hash: false });
      row.upstream = { ref: up.ref, commit: up.commit };
      if (up.newestTag) row.upstream.newest_tag = up.newestTag;
      const behind = cur?.ref !== up.ref || (cur?.commit && up.commit && cur.commit !== up.commit);
      row.state = behind ? 'behind' : 'current';
      const held = cur?.hold && up.track === 'branch';
      row.adoption = held ? 'held' : cur?.hold ? 'deliberate' : row.track === 'branch' ? 'weekly' : row.track === 'tag' ? 'deliberate' : majorOf(up.ref) === majorOf(cur?.ref) ? 'weekly' : 'deliberate';
      if (held) row.notes.push(`held at ${short(cur)} until release ${cur.hold}: update does not move it`);
      else if (cur?.hold) row.notes.push(`release ${up.ref} ends the hold: run update ${key} to adopt it`);
      if (row.track === 'version' && up.sameMajor) {
        row.upstream.same_major = up.sameMajor.ref;
        if (up.sameMajor.ref !== cur?.ref) row.notes.push(`${up.sameMajor.ref} is the newest ${majorOf(cur?.ref)}.x release (weekly job may adopt it)`);
      }
      if (row.track === 'version' && majorOf(up.ref) !== majorOf(cur?.ref)) row.notes.push(`CWE ${up.ref} is a new major version (new XML schema): review scripts/lib/cwe.mjs before adopting`);
      if (up.newestTag && row.track === 'branch') row.notes.push(`newest release tag: ${up.newestTag}`);
    } catch (e) {
      row.state = 'unavailable';
      row.error = String(e.message).split('\n')[0];
    }
    rows.push(row);
  }
  return { checked_at: new Date().toISOString(), lock: LOCK_FILE, rows };
}

const label = (r) => {
  if (r.state === 'unavailable') return `UNAVAILABLE (${r.error})`;
  if (r.state === 'current') return 'current';
  if (r.adoption === 'held') return `held, upstream is at ${short(r.upstream)}`;
  return `${r.adoption === 'deliberate' ? 'NEW RELEASE, adopt deliberately' : 'behind, weekly refresh adopts'}: ${short(r.upstream)}`;
};

function printText(rep) {
  for (const r of rep.rows) {
    const extra = [r.index !== 'in-sync' && `index ${r.index}`, r.integrity === 'unverified' && 'NO SHA256'].filter(Boolean);
    console.log(`${r.key.padEnd(7)} ${r.track.padEnd(8)} ${short(r.pinned).padEnd(26)} ${label(r)}${extra.length ? ` [${extra.join(', ')}]` : ''}`);
    for (const n of r.notes) console.log(`${''.padEnd(16)}- ${n}`);
  }
  const deliberate = rep.rows.filter((r) => r.state === 'behind' && r.adoption === 'deliberate');
  if (deliberate.length) console.log(`\n${deliberate.length} source(s) have a release to review: ${deliberate.map((r) => r.key).join(', ')}. See docs/UPSTREAM.md.`);
}

function printMarkdown(rep) {
  const cell = (s) => String(s ?? '').replace(/\|/g, '\\|');
  console.log(`| Source | Tracks | Pinned | Indexed | Upstream | State | Adoption |`);
  console.log(`|---|---|---|---|---|---|---|`);
  for (const r of rep.rows) {
    const state = r.state === 'unavailable' ? `unavailable: ${r.error}` : r.state;
    const indexed = r.indexed ? `${short(r.indexed)}${r.index === 'stale' ? ' (stale)' : ''}` : 'missing';
    console.log(`| ${r.key} | ${r.track} | ${cell(short(r.pinned))}${r.integrity === 'unverified' ? ' (no sha256)' : ''} | ${cell(indexed)} | ${cell(r.upstream ? short(r.upstream) : '?')} | ${cell(state)} | ${r.state === 'behind' ? r.adoption : ''} |`);
  }
  const notes = rep.rows.flatMap((r) => r.notes.map((n) => `- **${r.key}**: ${n}`));
  if (notes.length) console.log(`\n${notes.join('\n')}`);
  console.log(`\n_Checked ${rep.checked_at}._`);
}

// ---------------------------------------------------------------- commands
async function cmdStatus() {
  const rep = await statusReport();
  if (flags.json) console.log(JSON.stringify(rep, null, 2));
  else if (flags.markdown) printMarkdown(rep);
  else printText(rep);
  // --strict: fail when the repo can't vouch for what it ships (CI on releases).
  if (flags.strict) {
    const bad = rep.rows.filter((r) => r.index !== 'in-sync' || r.integrity === 'unverified');
    if (bad.length) die(`strict: ${bad.map((r) => `${r.key} (${r.index !== 'in-sync' ? `index ${r.index}` : 'no sha256'})`).join(', ')}`);
  }
}

async function cmdUpdate() {
  const lock = readLock();
  const tracks = flags.track ? new Set(String(flags.track).split(',')) : null;
  const keys = pos.length ? pos : Object.keys(SOURCES);
  for (const k of keys) if (!SOURCES[k]) die(`unknown source "${k}". Sources: ${Object.keys(SOURCES).join(', ')}`);
  const changes = [];
  const pending = [];
  const held = [];
  const failed = [];
  for (const key of keys) {
    const cur = lock.sources[key];
    const track = cur?.track ?? SOURCES[key].track;
    let up;
    try {
      up = await newest(key, cur);
    } catch (e) {
      failed.push(`${key}: kept ${short(cur)} (${e.message})`);
      continue;
    }
    // A new CWE major version means a new XML schema: the weekly job adopts only
    // the newest release within the pinned major and reports the rest.
    if (track === 'version' && tracks && majorOf(up.ref) !== majorOf(cur?.ref)) {
      pending.push(`${key} ${short(cur)} -> ${short(up)} (new major version: review the schema, then run update ${key})`);
      up = up.sameMajor ?? cur;
    }
    if (same(cur, up)) continue;
    if (cur?.hold && up.track === 'branch') {
      held.push(`${key}: kept ${short(cur)} until release ${cur.hold} (upstream is at ${short(up)})`);
      continue;
    }
    if (tracks && !tracks.has(up.track)) {
      pending.push(`${key} ${short(cur)} -> ${short(up)}`);
      continue;
    }
    lock.sources[key] = lockEntry(up);
    changes.push(`${key} ${short(cur)} -> ${short(up)}`);
  }
  writeLock(lock);
  console.log(changes.length ? changes.join('\n') : 'No pins moved.');
  if (pending.length) console.log(`\nNew upstream releases not applied (review, then run update <key> to adopt):\n${pending.join('\n')}`);
  if (held.length) console.log(`\nHeld:\n${held.join('\n')}`);
  if (failed.length) {
    console.error(`\nCould not check:\n${failed.join('\n')}`);
    if (flags.strict) process.exit(2);
  }
}

async function cmdSet() {
  const [key, ref] = pos;
  const s = SOURCES[key];
  if (!s || !ref) die(`usage: set <key> <ref>. Sources: ${Object.keys(SOURCES).join(', ')}`);
  const lock = readLock();
  if (s.track === 'version') {
    const url = cweZipUrl(ref);
    // --sha256 pins a checksum obtained out of band (where cwe.mitre.org is
    // unreachable); fetch-sources.sh still verifies the bytes against it.
    const digest = flags.sha256 ? String(flags.sha256).toLowerCase() : await sha256Of(url);
    if (!/^[0-9a-f]{64}$/.test(digest)) die(`--sha256 must be 64 hex characters`);
    lock.sources[key] = { track: 'version', ref, url, sha256: digest };
  } else {
    const tag = releaseTags(s.repo).find((t) => t.name === ref);
    const commit = tag?.commit ?? branchHead(s.repo, ref);
    if (!commit) die(`${s.repo} has no release tag or branch named ${ref}`);
    lock.sources[key] = { repo: s.repo, track: tag ? 'tag' : 'branch', ref, commit };
  }
  writeLock(lock);
  console.log(`${key} pinned to ${short(lock.sources[key])}`);
}

function cmdHold() {
  const [key, tag] = pos;
  const lock = readLock();
  const e = lock.sources[key];
  if (!e || !RELEASE_TAG.test(tag ?? '')) die('usage: hold <key> <tag>, where <tag> is the release to wait for, e.g. v5.0');
  if (e.track !== 'branch') die(`${key} tracks a ${e.track}, which moves only on purpose: hold is for branch-tracked sources`);
  e.hold = tag;
  writeLock(lock);
  console.log(`${key} held at ${short(e)} until release ${tag}`);
}

function cmdVerify() {
  const [key, file] = pos;
  const e = readLock().sources[key];
  if (!e || !file) die('usage: verify <key> <file>');
  const r = verifyFile(file, e.sha256 ?? null, { allowUnverified: allowUnverified() });
  if (!r.ok) die(`${key}: ${r.error}`);
  if (r.warning) console.error(`${key}: WARNING: ${r.warning}`);
  else console.log(`${key}: sha256 ${r.actual} matches ${LOCK_FILE}`);
}

function cmdPlan() {
  const lock = readLock();
  for (const [key, s] of Object.entries(SOURCES)) {
    const e = lock.sources[key];
    if (!e) die(`${key} is not pinned in ${LOCK_FILE}. Run: node scripts/lock.mjs update ${key}`);
    if (s.track === 'version') console.log([key, 'zip', e.url, e.sha256 ?? '-', s.dir].join('\t'));
    else console.log([key, 'git', `https://github.com/${e.repo}.git`, e.commit, s.dir].join('\t'));
  }
}

const COMMANDS = { status: cmdStatus, update: cmdUpdate, set: cmdSet, hold: cmdHold, verify: cmdVerify, plan: cmdPlan };
if (!COMMANDS[cmd]) die('usage: lock.mjs status [--json|--markdown] [--strict] | update [key...] [--track tag,branch,version] [--strict] | set <key> <ref> [--sha256 hex] | hold <key> <tag> | verify <key> <file> | plan');
await COMMANDS[cmd]();
