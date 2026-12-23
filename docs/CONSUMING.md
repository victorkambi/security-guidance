# Consuming these skills from another agent or tool

For anyone wiring `mobile-security-guidance` or `web-security-guidance` into an agent, a team setup, CI, or another tool. To work **on** this repository, read [AGENTS.md](../AGENTS.md) instead.

## What you get

Two [Agent Skills](https://agentskills.io/specification), each also a Claude Code plugin:

| Skill | Standards | Folder |
|---|---|---|
| `mobile-security-guidance` | OWASP MASVS → MASWE → MASTG | `plugins/mobile-security-guidance/skills/mobile-security-guidance/` |
| `web-security-guidance` | OWASP ASVS 5.0 (+ TCASVS for desktop) → MITRE CWE → OWASP WSTG | `plugins/web-security-guidance/skills/web-security-guidance/` |

Each folder is self-contained: `SKILL.md` (a short router, the only part loaded up front), `references/` (one playbook per mode, plus the report contract), `scripts/sg.mjs` (a zero-dependency CLI), `data/` (generated indexes), `evals/` (test cases; not needed at runtime).

## Install

Pick one channel per machine or repo. Every channel serves the same files; a tag `vX.Y.Z` is a release.

### Any agent: the `skills` CLI

[`npx skills`](https://github.com/vercel-labs/skills) installs into the skills folder of Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode and many other agents. It reads [`skills.sh.json`](../skills.sh.json) to find both skills.

```sh
npx skills add victorkambi/security-guidance                    # both skills, interactive
npx skills add victorkambi/security-guidance@v0.5.0             # pinned to a release
npx skills add victorkambi/security-guidance --skill web-security-guidance
npx skills add victorkambi/security-guidance -g                 # for your user, not just this project
npx skills add victorkambi/security-guidance@v0.5.0 -a claude-code -a codex -y   # unattended (CI, images)

npx skills check     # exit 1 when an update or a local edit exists
npx skills update
```

The CLI sends anonymous usage data; set `DISABLE_TELEMETRY=1` or `DO_NOT_TRACK=1` to turn it off. The skills themselves send none.

### Claude Code: the plugin marketplace

```
/plugin marketplace add victorkambi/security-guidance            # follows main
/plugin marketplace add victorkambi/security-guidance#v0.5.0     # pinned to a release
/plugin install mobile-security-guidance@security-guidance
/plugin install web-security-guidance@security-guidance
```

For everyone working in one repository, run `claude plugin marketplace add victorkambi/security-guidance --scope project` once and commit the `.claude/settings.json` it writes. Claude Code delivers a new copy only when the plugin `version` changes, and background auto-update for third-party marketplaces is off until a user turns it on in `/plugin` → Marketplaces. Plugins that depend on these can declare ranges such as `{ "name": "web-security-guidance", "version": "^0.5" }`: each release has the `<plugin>--v<version>` tags Claude Code resolves them against.

### No installer: release zips

Each [GitHub release](https://github.com/victorkambi/security-guidance/releases) attaches `mobile-security-guidance-<version>.zip` and `web-security-guidance-<version>.zip` (skill folder without `evals/`) and `SHA256SUMS`. Use them for air-gapped images, vendoring, or uploading a skill to a platform that takes a zip.

```sh
sha256sum -c SHA256SUMS
unzip web-security-guidance-0.5.0.zip -d ~/.claude/skills/   # or your agent's skills folder
```

### Vendoring with git

Copy a skill folder at a tag, or add the repo as a submodule and point your agent at the skill folder. Keep the folder intact: paths inside it are relative to the folder (`scripts/sg.mjs`, `references/audit.md`).

## Runtime contract

| | |
|---|---|
| Runtime | Node.js 18 or newer. No `npm install`, no dependencies. |
| Working directory | Commands in `SKILL.md` are relative to the skill folder. Run from there or prefix the folder path. |
| Network | `get` fetches one upstream page from `raw.githubusercontent.com` at the commit pinned for the release. `info --check` calls `api.github.com`. Nothing else. |
| Offline | `search`, `trace`, `related`, `checklist`, `list` and `info` read only the local index. `get` needs the network unless the page is in the cache; when a fetch fails it prints the index summary and says the page was not fetched. |
| Cache | `$XDG_CACHE_HOME/security-guidance` (default `~/.cache/security-guidance`), 24 h. `SG_CACHE_TTL_HOURS` changes the lifetime, `--no-cache` skips it. |
| Writes | Only the cache. The skills never modify the project under review. |
| Context cost | `SKILL.md` is about 65 lines; a typical lookup costs 2 to 5k tokens. |

Sandboxed agents without network (some hosted code-execution tools) still get search, trace and checklists; tell users that page text was not fetched, as rule 7 in each `SKILL.md` already instructs.

## Calling the CLI directly

Other tools (an MCP server, a CI step, a review bot) can call the CLI without the skill layer:

```sh
S=path/to/web-security-guidance
node $S/scripts/sg.mjs search "jwt validation" --platform api --json   # JSON array: score, id, kind, title, platforms, summary, src, path
node $S/scripts/sg.mjs trace CWE-89            # requirement → weakness → test → fix, as Markdown
node $S/scripts/sg.mjs get ASVS-6.2.1,CWE-639  # cleaned page text at the pinned revision
node $S/scripts/sg.mjs checklist web --level 2
node $S/scripts/sg.mjs info                    # the upstream set this copy was built from
```

`search --json` is the only machine-readable output; the rest is Markdown meant for a model. Exit status is 1 for a usage error and 0 otherwise. An unknown id prints `Not in this index` with exit 0, so check the text when you need to tell them apart.

## Output contract

Audits, fixes and design reviews follow `references/report.md` (identical in both skills). Downstream agents can rely on:

- each finding classified as *vulnerability*, *missing requirement*, *hardening*, *context-dependent* or *needs runtime verification*, with evidence (`file:line`) and confidence;
- ids marked as official mappings or inferred (`~related by search`, or `~suggested by this project` for the CWE of three TCASVS requirements);
- an assumptions list and a "not inspected" list: a clean report means "nothing found in what was read", not "secure";
- a closing `### OWASP references` section naming each id used.

Ids follow the upstream formats: `MASVS-STORAGE-1`, `MASWE-0001`, `MASTG-TEST-0287`, `MASTG-BEST-0050`, `MASTG-DEMO-0001`, `ASVS-6.2.1`, `TCASVS-3.3.1`, `CWE-89`, `WSTG-INJT-04`.

## Versions and updates

- **Version rule:** the project stays on 0.x. A release that renames or removes ids (marked breaking in its notes) or adds upstream content bumps the minor version, index or wording fixes the patch. Pin a minor version (`@v0.6.x`, `^0.6`) where your own prompts, evals or dashboards cite ids, and read the notes before moving to the next minor.
- **What changed:** every [release](https://github.com/victorkambi/security-guidance/releases) and [CHANGELOG.md](../CHANGELOG.md) entry lists the upstream set (MASTG, MASVS, MASWE, ASVS, TCASVS, WSTG, CWE), with compare links for every pin that moved, the ids added, removed, deprecated or retitled in each index, and the repository changes.
- **What you have:** `node scripts/sg.mjs info` prints the upstream set of the installed copy; `info --check` compares it with upstream now.
- **Between releases:** a weekly job moves the MASTG pin and CWE point releases on `main` (WSTG is held until its v5.0 release). Installs that follow `main` through the `skills` CLI pick those up with `npx skills update`; Claude Code marketplace installs and pinned installs get them with the next release.
- **Integrity:** the CWE catalog is checked against a pinned sha256 before an index is built, and release zips come with `SHA256SUMS`. Release commits are signed by the maintainer.

## Limits and licensing

These skills are guidance, not a scanner: they do not run the app, prove exploitability or replace SAST, DAST, dependency scanning or runtime testing (see the README's comparison table). Code is Apache-2.0. OWASP content is CC BY-SA 4.0 and CWE content © MITRE under the CWE Terms of Use: output that quotes fetched pages should keep the attribution the skills print. See [NOTICE.md](../NOTICE.md).
