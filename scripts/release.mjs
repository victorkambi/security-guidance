#!/usr/bin/env node
// Release tooling. Release notes say what changed for consumers in two parts:
// the upstream set (MASTG, MASVS, MASWE, ASVS, TCASVS, WSTG, CWE: pins moved,
// with compare links, and the ids added, removed, deprecated or retitled in
// each index) and the changes to this repository (Conventional Commits,
// grouped by type).
//
//   node scripts/release.mjs notes [--to <ref>] [--from <ref>] [--version x.y.z]
//       Markdown notes for the release at <ref> (default HEAD). <from> defaults
//       to the previous release: tag v<prev> if it exists, else the commit that
//       set the previous version in the plugin manifests.
//   node scripts/release.mjs bump <x.y.z>
//       Set the version in both plugin manifests (plugin.json) and add the
//       CHANGELOG.md entry. Commit the result as "chore: release x.y.z".
//   node scripts/release.mjs changelog [--backfill]
//       Rewrite CHANGELOG.md's entry for the current version (or every version
//       in history with --backfill).
//   node scripts/release.mjs check <tag>
//       Exit 1 unless tag vX.Y.Z matches every manifest version at that tag.
//   node scripts/release.mjs pack <outdir> [--ref <ref>]
//       Zip each skill folder (without evals/) at <ref> and write SHA256SUMS.
//   node scripts/release.mjs plugin-tags [--ref <ref>]
//       Print the per-plugin tags Claude Code resolves dependency ranges
//       against: <plugin>--v<version>.
//
// Zero dependencies; needs git and full history (fetch-depth: 0 in CI).

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDEX_FILES } from './lib/sources.mjs';
import { diffIndexes } from './index-diff.mjs';

export const REPO = 'victorkambi/security-guidance';
export const MARKETPLACE = '.claude-plugin/marketplace.json';
export const PLUGINS = ['mobile-security-guidance', 'web-security-guidance'];
const pluginJson = (p) => `plugins/${p}/.claude-plugin/plugin.json`;
const skillDir = (p) => `plugins/${p}/skills/${p}`;
const CHANGELOG = 'CHANGELOG.md';
const MARK = '<!-- releases: newest first, written by scripts/release.mjs -->';

// ---------------------------------------------------------------- git
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};
const show = (ref, file) => tryGit('show', `${ref}:${file}`);
const showJson = (ref, file) => {
  const s = show(ref, file);
  return s == null ? null : JSON.parse(s);
};
const commitOf = (ref) => git('rev-parse', `${ref}^{commit}`);
const tagExists = (t) => tryGit('rev-parse', '-q', '--verify', `refs/tags/${t}`) != null;

// ---------------------------------------------------------------- versions
export const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
export function cmpSemver(a, b) {
  const x = SEMVER.exec(a);
  const y = SEMVER.exec(b);
  for (let i = 1; i <= 3; i++) if (+x[i] !== +y[i]) return +x[i] - +y[i];
  if (x[4] === y[4]) return 0;
  if (!x[4]) return 1; // a release sorts after its pre-releases
  if (!y[4]) return -1;
  return x[4] < y[4] ? -1 : 1;
}
// The release version lives in each plugin.json (Claude Code reads it from there
// first; setting it in the marketplace entry too is discouraged). Older commits
// also carried it in marketplace.json, which is the fallback.
const VERSION_FILE = 'plugins/mobile-security-guidance/.claude-plugin/plugin.json';
const versionAt = (ref) => showJson(ref, VERSION_FILE)?.version ?? showJson(ref, MARKETPLACE)?.plugins?.[0]?.version ?? null;

/** Every version a ref's manifests carry, with the file each came from. */
export function manifestVersions(read) {
  const out = [];
  const m = read(MARKETPLACE);
  for (const p of m?.plugins ?? []) if (p.version !== undefined) out.push({ file: `${MARKETPLACE} (${p.name})`, version: p.version });
  for (const p of PLUGINS) out.push({ file: pluginJson(p), version: read(pluginJson(p))?.version });
  return out;
}

/**
 * The commits that introduced each version, oldest first:
 * [{ version, commit, date }]. A version counts as released at the commit
 * that first set it.
 */
export function versionHistory(to = 'HEAD') {
  const log = git('log', '--reverse', '--format=%H %cs', to, '--', MARKETPLACE, VERSION_FILE).split('\n').filter(Boolean);
  const out = [];
  for (const line of log) {
    const [commit, date] = line.split(' ');
    if (show(commit, MARKETPLACE) == null) continue; // nothing installable before the marketplace existed
    const v = versionAt(commit);
    if (v && v !== out.at(-1)?.version) out.push({ version: v, commit, date });
  }
  return out;
}

/** The previous release before `to`, as { version, ref } or null for the first release. */
export function previousRelease(to = 'HEAD', version) {
  const hist = versionHistory(to);
  const atTo = versionAt(to);
  // Before a bump, `to` still carries the previous version: that is the baseline.
  const i = version && version !== atTo ? hist.length : hist.findLastIndex((h) => h.version === atTo);
  const prev = hist[i - 1];
  if (!prev) return null;
  return { version: prev.version, ref: tagExists(`v${prev.version}`) ? `v${prev.version}` : prev.commit };
}

// ---------------------------------------------------------------- commits
const TYPES = [
  ['feat', 'Features'],
  ['fix', 'Fixes'],
  ['perf', 'Performance'],
  ['refactor', 'Refactoring'],
  ['docs', 'Documentation'],
  ['test', 'Tests and evals'],
  ['build', 'Build'],
  ['ci', 'CI'],
  ['chore', 'Chores'],
];
const CC = /^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/;

/** Group commit subjects for the notes. Release commits and bot index refreshes are summarised, not listed. */
export function groupCommits(commits) {
  const groups = new Map(TYPES.map(([t, title]) => [t, { title, items: [] }]));
  const other = { title: 'Other', items: [] };
  const breaking = [];
  let refreshes = 0;
  for (const c of commits) {
    if (/^chore(\(release\))?: release\b/.test(c.subject)) continue;
    if (/^chore\(index\): refresh from upstream/.test(c.subject)) {
      refreshes++;
      continue;
    }
    const m = CC.exec(c.subject);
    const item = { ...c, scope: m?.[2] ?? null, text: m ? m[4] : c.subject };
    if (m?.[3] || /BREAKING[ -]CHANGE/.test(c.body ?? '')) breaking.push(item);
    (groups.get(m?.[1]) ?? other).items.push(item);
  }
  return { groups: [...groups.values(), other].filter((g) => g.items.length), breaking, refreshes };
}

function commitsBetween(from, to) {
  const range = from ? `${from}..${to}` : to;
  const raw = git('log', '--no-merges', '--format=%H%x1f%s%x1f%b%x1e', range);
  return raw
    .split('\x1e')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => {
      const [hash, subject, body] = r.split('\x1f');
      return { hash, subject, body };
    });
}

// ---------------------------------------------------------------- upstream
const short = (c) => (c ? c.slice(0, 7) : '');
/** Human-readable pin for one index `sources` entry. */
export function pinLabel(s) {
  if (!s) return '—';
  if (s.sha256 || /CWE/i.test(s.repo ?? '') || (s.version && !s.commit)) return `CWE ${s.version ?? s.ref}`;
  const ref = s.ref ?? s.branch;
  return s.track === 'tag' ? `${ref} (${short(s.commit)})` : `${ref}@${short(s.commit)}`;
}
const pinKey = (s) => (s ? `${s.commit ?? ''}|${s.version ?? ''}|${s.sha256 ?? ''}` : '');
const isGithubRepo = (r) => /^[\w.-]+\/[\w.-]+$/.test(r ?? '') && !/CWE/i.test(r);

/** One row per upstream source: previous pin, this pin, and how it changed. */
export function upstreamRows(oldSources = {}, newSources = {}) {
  const rows = [];
  for (const key of new Set([...Object.keys(newSources), ...Object.keys(oldSources)])) {
    const a = oldSources[key];
    const b = newSources[key];
    let change;
    if (!a) change = 'added';
    else if (!b) change = 'removed';
    else if (pinKey(a) === pinKey(b)) change = 'unchanged';
    else {
      const repo = b.repo;
      const links = [];
      if (isGithubRepo(repo) && a.commit && b.commit) links.push(`[compare](https://github.com/${repo}/compare/${a.commit}...${b.commit})`);
      if (isGithubRepo(repo) && b.track === 'tag' && (a.ref ?? a.branch) !== b.ref) links.push(`[release notes](https://github.com/${repo}/releases/tag/${b.ref})`);
      change = ['**moved**', ...links].join(' · ');
    }
    rows.push({ key, from: pinLabel(a), to: pinLabel(b), change });
  }
  return rows;
}

const countKinds = (idx) => {
  const c = {};
  for (const e of idx?.entries ?? []) c[e.kind] = (c[e.kind] ?? 0) + 1;
  return c;
};

const details = (summary, lines, n = 50) =>
  lines.length ? `<details><summary>${summary} (${lines.length})</summary>\n\n${lines.slice(0, n).map((l) => `- ${l}`).join('\n')}${lines.length > n ? `\n- … ${lines.length - n} more (run \`node scripts/index-diff.mjs\`)` : ''}\n\n</details>\n` : '';

// ---------------------------------------------------------------- notes
export function releaseNotes({ to = 'HEAD', from, version } = {}) {
  const toVersion = version ?? versionAt(to);
  const prev = from ? { version: versionAt(from), ref: from } : previousRelease(to, version);
  const date = version && version !== versionAt(to) ? new Date().toISOString().slice(0, 10) : git('log', '-1', '--format=%cs', to);
  const out = [];
  const L = (s = '') => out.push(s);

  L(`## ${toVersion} (${date})`);
  L();
  L(prev ? `Changes since ${prev.version} (\`${prev.ref.length === 40 ? short(prev.ref) : prev.ref}\`).` : 'First release.');
  L();

  // Upstream set and index changes, per plugin.
  let breakingIds = 0;
  const upstream = [];
  const index = [];
  for (const [profile, file] of Object.entries(INDEX_FILES)) {
    const a = prev ? showJson(prev.ref, file) : null;
    const b = showJson(to, file);
    if (!b) continue;
    for (const r of upstreamRows(a?.sources, b.sources)) upstream.push({ profile, ...r });
    const plugin = `${profile}-security-guidance`;
    const ca = countKinds(a);
    const cb = countKinds(b);
    const kinds = [...new Set([...Object.keys(cb), ...Object.keys(ca)])];
    const counts = kinds.map((k) => (a && ca[k] !== cb[k] ? `${k} ${ca[k] ?? 0} → ${cb[k] ?? 0}` : `${k} ${cb[k] ?? 0}`)).join(' · ');
    const block = [`#### ${plugin}`, '', `Entries: ${counts}`, ''];
    if (a) {
      const d = diffIndexes(a, b);
      breakingIds += d.removed.length;
      const any = d.removed.length + d.deprecated.length + d.added.length + d.retitled.length;
      if (!any && !d.links.added && !d.links.removed) block.push('No id changes.', '');
      else {
        if (d.removed.length) block.push(`**Removed ids (breaking for anyone citing them): ${d.removed.length}**`, '');
        const stub = (x) => /\) DEPRECATED:/.test(x);
        block.push(details('Removed', d.removed), details('Newly deprecated upstream', d.deprecated), details('Added', d.added.filter((x) => !stub(x))), details('Added as deprecated stubs (pointers to replacements)', d.added.filter(stub)), details('Retitled', d.retitled, 20));
        block.push(`Mapping links (requirement ↔ weakness ↔ test): +${d.links.added} / −${d.links.removed}`, '');
      }
    }
    index.push(block.filter((x, i, arr) => x !== '' || arr[i - 1] !== '').join('\n'));
  }

  L('### Upstream sources');
  L();
  const moved = upstream.filter((r) => r.change !== 'unchanged');
  L(!prev ? 'Initial upstream set.' : moved.length ? `${moved.length} of ${upstream.length} pins changed.` : 'No upstream pins changed.');
  L();
  L('| Plugin | Source | Previous | This release | Change |');
  L('|---|---|---|---|---|');
  for (const r of upstream) L(`| ${r.profile} | ${r.key.toUpperCase()} | ${r.from} | ${r.to} | ${r.change} |`);
  L();
  L('### Index changes');
  L();
  for (const b of index) L(b);
  L();

  const commits = commitsBetween(prev?.ref, to);
  const { groups, breaking, refreshes } = groupCommits(commits);
  L('### Repository changes');
  L();
  if (breaking.length || breakingIds) {
    L('**Breaking:**');
    for (const c of breaking) L(`- ${c.scope ? `**${c.scope}:** ` : ''}${c.text} (${short(c.hash)})`);
    if (breakingIds) L(`- ${breakingIds} indexed id(s) removed upstream; see Index changes.`);
    L();
  }
  for (const g of groups) {
    L(`**${g.title}**`);
    for (const c of g.items) L(`- ${c.scope ? `**${c.scope}:** ` : ''}${c.text} (${short(c.hash)})`);
    L();
  }
  if (refreshes) L(`Plus ${refreshes} automated weekly index refresh${refreshes > 1 ? 'es' : ''}.`, ''), L();
  if (!groups.length && !refreshes) L('None.'), L();
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/** The fixed footer of a GitHub release: how to install exactly this version. */
export function installFooter(version) {
  return `### Install this version

\`\`\`sh
# Any agent (Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode, ...)
npx skills add ${REPO}@v${version}
npx skills add ${REPO}@v${version} --skill web-security-guidance   # one skill only

# Claude Code plugin marketplace
/plugin marketplace add ${REPO}#v${version}     # or without #v${version} to follow main
/plugin install mobile-security-guidance@security-guidance
/plugin install web-security-guidance@security-guidance
\`\`\`

The zip assets hold each skill folder without its evals; verify them against \`SHA256SUMS\`. Every install prints its upstream set with \`node scripts/sg.mjs info\`. Consumer guide: [docs/CONSUMING.md](https://github.com/${REPO}/blob/main/docs/CONSUMING.md).
`;
}

// ---------------------------------------------------------------- changelog
const HEADER = `# Changelog

Each release lists the upstream sources it was built from (OWASP MASTG, MASVS, MASWE, ASVS, TCASVS, WSTG and MITRE CWE), what that changed in the indexes, and the changes to this repository. Versioning: the project stays on 0.x. A release that renames or removes ids (marked breaking in its notes) or adds upstream content bumps the minor version, index or wording fixes the patch. Generated from git history and the committed indexes by \`node scripts/release.mjs\`; see docs/RELEASING.md.

${MARK}
`;

export function upsertEntry(changelog, version, entry) {
  let text = changelog && changelog.includes(MARK) ? changelog : HEADER;
  const head = text.slice(0, text.indexOf(MARK) + MARK.length);
  const body = text.slice(head.length);
  const entries = body.split(/\n(?=## \d)/).map((s) => s.trim()).filter(Boolean);
  const kept = entries.filter((e) => !e.startsWith(`## ${version} `));
  kept.push(entry.trim());
  kept.sort((x, y) => cmpSemver(y.match(/^## (\S+)/)[1], x.match(/^## (\S+)/)[1]));
  return `${head}\n\n${kept.join('\n\n')}\n`;
}

// ---------------------------------------------------------------- bump / check / pack
export function setVersions(version) {
  if (!SEMVER.test(version)) throw new Error(`not a semver version: ${version}`);
  for (const f of PLUGINS.map(pluginJson)) {
    const s = readFileSync(f, 'utf8');
    const n = s.replace(/("version"\s*:\s*)"[^"]*"/g, `$1"${version}"`);
    JSON.parse(n);
    writeFileSync(f, n);
  }
}

export function checkTag(tag, read) {
  const m = /^v(.+)$/.exec(tag);
  if (!m || !SEMVER.test(m[1])) return [`tag ${tag} is not v<semver>`];
  return manifestVersions(read)
    .filter((x) => x.version !== m[1])
    .map((x) => `${x.file} has version ${x.version}, tag says ${m[1]}`);
}

function pack(outdir, ref) {
  mkdirSync(outdir, { recursive: true });
  const sums = [];
  for (const p of PLUGINS) {
    const version = showJson(ref, pluginJson(p))?.version;
    const name = `${p}-${version}.zip`;
    const file = join(outdir, name);
    execFileSync('git', ['archive', '--format=zip', `--prefix=${p}/`, '-o', file, `${ref}:${skillDir(p)}`, '--', '.', ':(exclude)evals']);
    sums.push(`${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${name}`);
    console.log(file);
  }
  writeFileSync(join(outdir, 'SHA256SUMS'), sums.join('\n') + '\n');
}

// ---------------------------------------------------------------- cli
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = {};
  const pos = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--backfill' || rest[i] === '--footer') opt[rest[i].slice(2)] = true;
    else if (rest[i].startsWith('--')) opt[rest[i].slice(2)] = rest[++i];
    else pos.push(rest[i]);
  }
  const die = (m) => {
    console.error(m);
    process.exit(1);
  };
  switch (cmd) {
    case 'notes': {
      const to = opt.to ?? 'HEAD';
      let s = releaseNotes({ to, from: opt.from, version: opt.version });
      if (opt.footer) s += `\n${installFooter(opt.version ?? versionAt(to))}`;
      process.stdout.write(s);
      break;
    }
    case 'bump': {
      const v = pos[0];
      if (!v || !SEMVER.test(v)) die('usage: release.mjs bump <x.y.z>');
      if (tryGit('status', '--porcelain', '--', MARKETPLACE, ...PLUGINS.map(pluginJson), CHANGELOG)) die('commit or stash changes to the manifests and CHANGELOG.md first');
      const cur = versionAt('HEAD');
      if (cmpSemver(v, cur) <= 0) die(`${v} is not newer than ${cur}`);
      const entry = releaseNotes({ to: 'HEAD', version: v });
      setVersions(v);
      execFileSync(process.execPath, [fileURLToPath(new URL('./build-directory.mjs', import.meta.url))], { stdio: 'inherit' });
      writeFileSync(CHANGELOG, upsertEntry(existsSync(CHANGELOG) ? readFileSync(CHANGELOG, 'utf8') : '', v, entry));
      console.log(`version ${cur} -> ${v} in ${PLUGINS.length} plugin manifests and directory/; CHANGELOG.md updated.\nReview, then: git commit -am "chore: release ${v}" && git tag -s v${v} -m v${v}`);
      break;
    }
    case 'changelog': {
      let text = existsSync(CHANGELOG) ? readFileSync(CHANGELOG, 'utf8') : '';
      const targets = opt.backfill ? versionHistory('HEAD') : [versionHistory('HEAD').at(-1)];
      for (const h of targets) {
        const ref = tagExists(`v${h.version}`) ? `v${h.version}` : h.commit;
        text = upsertEntry(text, h.version, releaseNotes({ to: ref }));
        console.error(`wrote ${h.version} (${ref.length === 40 ? short(ref) : ref})`);
      }
      writeFileSync(CHANGELOG, text);
      break;
    }
    case 'check': {
      if (!pos[0]) die('usage: release.mjs check <tag>');
      if (!tagExists(pos[0])) die(`tag ${pos[0]} does not exist`);
      const errs = checkTag(pos[0], (f) => showJson(pos[0], f));
      if (errs.length) die(errs.join('\n'));
      console.log(`${pos[0]}: manifests agree (${commitOf(pos[0]).slice(0, 7)})`);
      break;
    }
    case 'pack':
      if (!pos[0]) die('usage: release.mjs pack <outdir> [--ref <ref>]');
      pack(pos[0], opt.ref ?? 'HEAD');
      break;
    case 'plugin-tags': {
      const ref = opt.ref ?? 'HEAD';
      for (const p of PLUGINS) console.log(`${p}--v${showJson(ref, pluginJson(p)).version}`);
      break;
    }
    default:
      die('usage: release.mjs notes|bump|changelog|check|pack|plugin-tags (see the header of scripts/release.mjs)');
  }
}
