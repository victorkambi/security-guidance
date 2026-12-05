#!/usr/bin/env node
// Pins every upstream source to an exact revision in sources.lock.json, so a
// release of this repo always maps to the same OWASP tags and CWE version.
//
//   node scripts/lock.mjs status                       pins vs. newest upstream (network)
//   node scripts/lock.mjs update [key...] [--track t]  move pins to the newest upstream
//                                                      (--track tag,branch,version limits which kinds move)
//   node scripts/lock.mjs set <key> <ref>              pin to a tag or branch (cwe: a version, e.g. 4.18)
//   node scripts/lock.mjs plan                         tab-separated fetch plan for fetch-sources.sh
//
// Tag-tracked sources (MASTG, MASVS, MASWE, ASVS) move only when you run
// update/set for them: that is a release decision. The weekly workflow moves
// branch- and version-tracked ones (WSTG, CWE) and only reports new tags.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { SOURCES, LOCK_FILE, RELEASE_TAG, cweZipUrl, byVersionDesc } from './lib/sources.mjs';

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
  execFileSync('git', ['ls-remote', `https://github.com/${repo}.git`, ...patterns], { encoding: 'utf8' })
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

async function latestCweVersion() {
  const res = await fetch('https://cwe.mitre.org/data/downloads.html', { headers: { 'user-agent': 'security-guidance-build' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for the CWE downloads page`);
  const versions = [...(await res.text()).matchAll(/cwec_v(\d+(?:\.\d+)+)\.xml\.zip/g)].map((m) => m[1]);
  if (!versions.length) throw new Error('no cwec_v*.xml.zip links on the CWE downloads page');
  return [...new Set(versions)].sort(byVersionDesc)[0];
}

async function sha256Of(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'security-guidance-build' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex');
}

/** The newest revision upstream offers for a source, in lock-entry shape. */
async function newest(key, current) {
  const s = SOURCES[key];
  const track = current?.track ?? s.track;
  if (track === 'version') {
    const version = await latestCweVersion();
    if (current?.ref === version && current.sha256) return current;
    const url = cweZipUrl(version);
    return { track, ref: version, url, sha256: await sha256Of(url) };
  }
  if (track === 'tag') {
    const [tag] = releaseTags(s.repo);
    if (!tag) throw new Error(`${s.repo} has no release tags`);
    return { repo: s.repo, track, ref: tag.name, commit: tag.commit };
  }
  const ref = current?.ref ?? s.branch;
  const commit = branchHead(s.repo, ref);
  if (!commit) throw new Error(`${s.repo} has no branch ${ref}`);
  return { repo: s.repo, track, ref, commit };
}

const short = (e) => (e ? `${e.ref}${e.commit ? ` (${e.commit.slice(0, 7)})` : ''}` : 'unpinned');
const same = (a, b) => a && b && a.ref === b.ref && (a.commit ?? a.sha256) === (b.commit ?? b.sha256);

// ---------------------------------------------------------------- commands
async function cmdStatus() {
  const lock = readLock();
  let behind = 0;
  for (const key of Object.keys(SOURCES)) {
    const cur = lock.sources[key];
    try {
      const up = await newest(key, cur);
      const ok = same(cur, up);
      if (!ok) behind++;
      console.log(`${key.padEnd(6)} ${short(cur).padEnd(28)} ${ok ? 'current' : `newest ${short(up)}`}`);
    } catch (e) {
      console.log(`${key.padEnd(6)} ${short(cur).padEnd(28)} could not check (${e.message})`);
    }
  }
  if (behind) console.log(`\n${behind} source(s) behind. Move them with: node scripts/lock.mjs update <key>`);
}

async function cmdUpdate() {
  const lock = readLock();
  const tracks = flags.track ? new Set(String(flags.track).split(',')) : null;
  const keys = pos.length ? pos : Object.keys(SOURCES);
  for (const k of keys) if (!SOURCES[k]) die(`unknown source "${k}". Sources: ${Object.keys(SOURCES).join(', ')}`);
  const changes = [];
  const pending = [];
  for (const key of keys) {
    const cur = lock.sources[key];
    const track = cur?.track ?? SOURCES[key].track;
    let up;
    try {
      up = await newest(key, cur);
    } catch (e) {
      console.error(`${key}: kept ${short(cur)} (${e.message})`);
      continue;
    }
    if (same(cur, up)) continue;
    if (tracks && !tracks.has(track)) {
      pending.push(`${key} ${short(cur)} -> ${short(up)}`);
      continue;
    }
    lock.sources[key] = up;
    changes.push(`${key} ${short(cur)} -> ${short(up)}`);
  }
  writeLock(lock);
  console.log(changes.length ? changes.join('\n') : 'No pins moved.');
  if (pending.length) console.log(`\nNew upstream releases not applied (run update <key> to adopt):\n${pending.join('\n')}`);
}

async function cmdSet() {
  const [key, ref] = pos;
  const s = SOURCES[key];
  if (!s || !ref) die(`usage: set <key> <ref>. Sources: ${Object.keys(SOURCES).join(', ')}`);
  const lock = readLock();
  if (s.track === 'version') {
    const url = cweZipUrl(ref);
    lock.sources[key] = { track: 'version', ref, url, sha256: await sha256Of(url) };
  } else {
    const tag = releaseTags(s.repo).find((t) => t.name === ref);
    const commit = tag?.commit ?? branchHead(s.repo, ref);
    if (!commit) die(`${s.repo} has no release tag or branch named ${ref}`);
    lock.sources[key] = { repo: s.repo, track: tag ? 'tag' : 'branch', ref, commit };
  }
  writeLock(lock);
  console.log(`${key} pinned to ${short(lock.sources[key])}`);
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

const COMMANDS = { status: cmdStatus, update: cmdUpdate, set: cmdSet, plan: cmdPlan };
if (!COMMANDS[cmd]) die('usage: lock.mjs status | update [key...] [--track tag,branch,version] | set <key> <ref> | plan');
await COMMANDS[cmd]();
