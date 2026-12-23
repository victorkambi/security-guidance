# security-guidance

[![CI](https://github.com/victorkambi/security-guidance/actions/workflows/ci.yml/badge.svg)](https://github.com/victorkambi/security-guidance/actions/workflows/ci.yml) [![Refresh indexes](https://github.com/victorkambi/security-guidance/actions/workflows/refresh-index.yml/badge.svg)](https://github.com/victorkambi/security-guidance/actions/workflows/refresh-index.yml) [![Release](https://img.shields.io/github/v/release/victorkambi/security-guidance)](https://github.com/victorkambi/security-guidance/releases)

OWASP security guidance for coding agents, loaded on demand. One marketplace, two plugins:

| Plugin | Covers | Requirement → Weakness → Test / Fix |
|---|---|---|
| **mobile-security-guidance** | Android, iOS, KMP/CMP, Flutter, React Native, macOS | OWASP **MASVS** → **MASWE** → **MASTG** (tests, best practices, code demos) |
| **web-security-guidance** | Web apps, APIs, backends, desktop apps (Windows, macOS, Linux) | OWASP **ASVS 5.0** (+ **TCASVS** for desktop) → MITRE **CWE** → OWASP **WSTG** |

Each plugin does four jobs:

1. **Audit** a codebase or diff and write findings that cite requirement, weakness and test ids, a file:line, and a fix.
2. **Fix** findings from that audit, a scanner or a pentest report: map each one to control → weakness → test, then write the change against the best practice (mobile: MASTG best practices and demos as reference code; web: CWE mitigations and the ASVS requirement as acceptance criterion) and verify it.
3. **Design review** before writing code: pick the mechanism the guidance recommends and write down what the code must meet.
4. **Reference** (mobile): find the MASTG demo for an API, secure or vulnerable, and adapt it.

## What this is and isn't

These plugins are **guidance, not a scanner**. They give an agent the right standard, weakness and test for what it is looking at, and a consistent way to report it. They don't execute the app, prove exploitability, or replace testing.

| Use | For |
|---|---|
| These plugins | Reviewing code and designs against OWASP/CWE, naming findings with official ids, choosing a fix, writing acceptance criteria |
| SAST (Semgrep, CodeQL) | Exhaustive pattern and data-flow search across a codebase |
| Mobile scanners (MobSF) | Static and dynamic analysis of built APKs/IPAs |
| DAST (OWASP ZAP, Burp) | Exercising a running web app or API |
| Dependency scanners (`npm audit`, OSV-Scanner, Dependabot, Trivy) | Known-vulnerable libraries |
| Runtime testing (Frida, objection, a proxy, a debugger) | Confirming what the code does on a device or server |

Feed scanner and pentest output into the **fix** mode; the agent treats it as evidence to triage, not as findings to copy. Every report follows one contract ([`references/report.md`](plugins/web-security-guidance/skills/web-security-guidance/references/report.md), the same in both skills): each finding is classified as *vulnerability*, *missing requirement*, *hardening*, *context-dependent* or *needs runtime verification*, carries its evidence and confidence, marks which ids are official mappings and which are the agent's inference, and the report lists its assumptions and what was not inspected. A clean review means "nothing found in what was read", not "secure".

### What the evals show

We ran 8 cases (web, desktop, Android, iOS; six with planted flaws, two with safe code that looks wrong) on Claude Sonnet 5.6, three times each, with and without the skills (2026-12-23):

| Checks passed | With the skills | Without |
|---|---|---|
| Cites official ids | 17/18 | 0/18 |
| Finds the planted flaws | 93/93 | 91/93 |
| All checks on the answer itself (finding, fixing, no false alarms, verification) | 172/186 | 173/186 |

So use these plugins to tie findings to official requirements, weaknesses and tests. Don't expect them to make a current model find more bugs or write better fixes: on these cases they didn't. The cases are small, we wrote them ourselves, and we ran the final set on one model only. Method and limits: [docs/EVALS.md](docs/EVALS.md#results).

## How the standards fit together

Both stacks have the same three layers. It helps to think of them as interface, failure mode and implementation:

| Layer | Mobile | Web | Role |
|---|---|---|---|
| **Requirement** (what must be true) | MASVS: 24 controls, e.g. `MASVS-STORAGE-1` *"The app securely stores sensitive data."* | ASVS 5.0: ~345 requirements in 17 chapters, levels L1 to L3, e.g. `ASVS-6.2.1` | Scope, audit checklist, acceptance criteria |
| **Weakness** (what goes wrong) | MASWE: ~80 weaknesses with modes of introduction and mitigations, mapped to MASVS and CWE | CWE 5.0: ~950 active weaknesses with mitigations and detection methods (deprecated ones kept as pointers to their replacements) | Names the finding; gives the fix strategy |
| **Procedure** (how to test / build) | MASTG: tests per platform, best practices, demos with Kotlin/Swift code | WSTG: ~135 test procedures | Confirms the bug; verifies the fix |

So, to the common questions:

- **Can MASVS tell you how to implement something?** No, by design. MASVS says *what* ("uses platform keystore"), not *how*. Implementation guidance lives in MASTG best practices (`MASTG-BEST-*`) and demos (`MASTG-DEMO-*`), which you reach from a MASVS control through its MASWE weaknesses. Use MASVS for scope and reporting, MASTG for building and fixing.
- **Where does MASWE come in?** It's the join between the two. A MASVS control is too broad to act on; a MASTG test is too narrow to explain the risk. MASWE names the specific failure ("keys stored outside the platform keystore"), lists its mitigations, and links down to the tests, best practices and demos, and sideways to CWE. Findings and design constraints are best expressed as MASWE ids.
- **Where do ASVS and WSTG come in?** They're the web equivalents of MASVS and MASTG's tests, for everything that isn't app code: your backend, APIs, web frontend, and the web layer of desktop apps. A mobile audit usually needs both plugins: mobile for the app, web for the API it talks to.
- **What's the web equivalent of MASWE?** CWE. The web plugin uses ASVS's own published CWE mapping to link requirements to weaknesses, and CWE's mitigations for fixes. There's no web equivalent of MASTG demos, so web fixes use CWE mitigations plus your framework's secure API.

## How it stays small and current

Each corpus is over 1,000 entries, too big to keep in an agent's context. So each skill works like a B-tree lookup:

```
SKILL.md (router, ~60 lines, the only part always loaded)
  └─ references/<mode>.md       loaded only for the mode in use
  └─ scripts/sg.mjs search ...  BM25 over data/index.json (ids, titles, summaries, API names, links)
       └─ get <ID>              fetches that one page from github.com/OWASP/* at the pinned revision
       └─ trace <ID>            walks requirement → weakness → test → fix in one call
```

- The indexes hold metadata only, built from the YAML front matter and tables the upstream repos already have. The agent never reads them directly.
- Every upstream source is pinned in [`sources.lock.json`](sources.lock.json): a release tag where OWASP tags releases, a commit where it doesn't. `get` fetches pages at those exact commits (cached 24 h), so a given version of these plugins always returns the same text. `get --live` reads the newest upstream text instead.
- `get` also tidies each page for an agent: MkDocs notes and tabs become plain Markdown, images and HTML comments go, and links to other indexed pages become ids. `--raw` skips that.
- A weekly GitHub Action moves the MASTG pin (on `master` for now) and CWE releases within the pinned major version, rebuilds both indexes and commits when they change, unless the move removes or retitles ids (an upstream renumbering): then it opens an issue instead. WSTG is held until its v5.0 release. Tag-tracked pins (MASVS, MASWE, ASVS, TCASVS) and new CWE major versions move only on purpose: the Action opens an issue when one is available, with the freshness report and the id diff. See [Upstream versions](#upstream-versions).
- The CWE catalog is verified against the sha256 in the lock file before it is parsed; a missing or wrong checksum stops the build.

A typical lookup costs 2 to 5k tokens instead of the whole corpus.

## Install

### Claude Code

```
/plugin marketplace add victorkambi/security-guidance          # or ...#v0.5.0 to pin a release
/plugin install mobile-security-guidance@security-guidance
/plugin install web-security-guidance@security-guidance
```

### Other agents (Codex, Cursor, Gemini CLI, Copilot, OpenCode, …)

```sh
npx skills add victorkambi/security-guidance                   # or ...@v0.5.0 to pin a release
```

Or unzip a skill from a [release](https://github.com/victorkambi/security-guidance/releases) into your agent's skills directory. Needs Node 18+ and network access to `raw.githubusercontent.com`.

Pinning, CI and team setups, the CLI and output contracts, and how updates arrive: [docs/CONSUMING.md](docs/CONSUMING.md). What each release changed upstream and here: [CHANGELOG.md](CHANGELOG.md).

## Use

Ask naturally: "audit this app against MASVS L2", "fix these MobSF findings", "how should I store the refresh token in our KMP app?", "review the password reset design against ASVS". The skills trigger on their own. You can also run the CLI:

```sh
M=plugins/mobile-security-guidance/skills/mobile-security-guidance/scripts/sg.mjs
W=plugins/web-security-guidance/skills/web-security-guidance/scripts/sg.mjs

node $M search "store refresh token" --mode design --platform kmp
node $M trace MASTG-TEST-0287            # control → weakness → tests → best practice → demos
node $M get MASTG-BEST-0050
node $M checklist android --profile L2

node $W trace CWE-89                     # ASVS requirement → CWE → WSTG test → mitigations
node $W get CWE-639
node $W checklist web --chapter V8 --level 2
```

MASTG covers Android and iOS only. For desktop apps on Windows, macOS and Linux, requirements come from OWASP [TCASVS](https://github.com/OWASP/TCASVS) (Thick Client ASVS, an Incubator project) in the web plugin: `node $W checklist desktop`. TCASVS has no testing guide, so test steps are borrowed from MASTG through the mobile plugin (macOS reuses the iOS material). The skills say so in their output.

## Upstream versions

Each release of these plugins maps to one set of upstream revisions. `node scripts/sg.mjs info` prints it, for example:

```
Upstream: MASTG master@eecafad · MASVS v2.1.0 (8e133d0) · MASWE v1.0.0 (308b82b)
Upstream: ASVS v5.0.0_release (5cf9b03) · TCASVS v5.0.6 (8cb435f) · WSTG master@e89dbd9 · CWE 5.0
```

| Source | Tracks | Why |
|---|---|---|
| MASVS, MASWE, ASVS, TCASVS | release tags | Stable, tagged releases. |
| MASTG | `master` for now | MASWE v1.0.0 renumbered its ids. MASTG v2.0.0 predates that and points at the old numbers, so it can't be paired with MASWE v1.0.0. Switch to the next MASTG tag once it exists: `node scripts/lock.mjs set mastg <tag>`. |
| WSTG | `master`, held at `e89dbd9` | The newest tag, v4.2, is from 2020. `master` is now the v5 draft, which renumbers tests, so the pin waits for the v5.0 release. |
| CWE | numbered catalog releases | Pinned by version and sha256; the build fails closed on a mismatch. 5.0 changed the XML schema (8.0), so new majors are adopted on purpose. |

Versioning: the project stays on 0.x. A release that renames or removes ids (marked breaking in its notes) or adds upstream content bumps the minor version, index or wording fixes the patch. So `^0.6` (0.6.x) never brings a breaking change.

```sh
node scripts/lock.mjs status              # pins vs. newest upstream (--markdown, --json, --strict)
node scripts/lock.mjs update masvs        # adopt the newest release of one source
node scripts/lock.mjs set mastg v2.1.0    # pin a specific tag or branch
npm run sources && npm run build && npm test
node scripts/index-diff.mjs --against HEAD   # what the move added, removed, deprecated or retitled
```

The full adoption process, the status report fields and the compatibility notes are in [docs/UPSTREAM.md](docs/UPSTREAM.md). Cutting a release, and what its notes contain: [docs/RELEASING.md](docs/RELEASING.md).

## Repository layout

```
AGENTS.md                     instructions for agents working on this repo
PRIVACY.md, SECURITY.md       what the plugins fetch and store; how to report a vulnerability
CHANGELOG.md                  per release: upstream set, index changes, repository changes
.claude-plugin/marketplace.json
skills.sh.json                where the skills CLI (npx skills) finds both skills
plugins/
  mobile-security-guidance/   .claude-plugin/{plugin.json, icon.png}, README.md, skills/mobile-security-guidance/{SKILL.md, references/, scripts/sg.mjs, data/, evals/}
  web-security-guidance/      .claude-plugin/{plugin.json, icon.png}, README.md, skills/web-security-guidance/{SKILL.md, references/, scripts/sg.mjs, data/, evals/}
directory/                    generated edition without scripts, for Anthropic's plugin directory; not in the marketplace
sources.lock.json             the upstream revisions both indexes are built from
shared/sg.mjs                 the CLI, copied into each plugin by scripts/sync-shared.mjs
scripts/                      lock.mjs, fetch-sources.sh, build-index.mjs, index-diff.mjs, evals.mjs, sync-shared.mjs, build-directory.mjs, release.mjs
shared/references/report.md   the report contract, copied into each skill
docs/                         CONSUMING.md (for integrators), RELEASING.md, UPSTREAM.md (pinning and adoption), EVALS.md (eval cases and model runs)
.github/workflows/            CI, the weekly index refresh, releases on tag push, and the manual model-eval run
test/
```

## Develop

```sh
npm run lock      # compare the pins in sources.lock.json with upstream
npm run sources   # check out the pinned OWASP revisions and CWE catalog into ./sources
npm run build     # rebuild both indexes and sync the CLI into the plugins, and rebuild directory/
npm test          # source integrity, index integrity, CLI and eval-case validation; runs no model
```

Behavioural evals (41 cases across mobile, web and desktop, including negative cases) run an agent against fixtures and are billed, so they only run by hand: see [docs/EVALS.md](docs/EVALS.md). Passing tests or evals show the skills behave as designed; they are not evidence that any code is secure.

Edit the CLI in `shared/sg.mjs` and the report contract in `shared/references/report.md`, then `npm run sync`. CI fails if a plugin's copy is stale.

## License

Code: [Apache-2.0](LICENSE). OWASP content: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). CWE excerpts: © MITRE, [CWE Terms of Use](https://cwe.mitre.org/about/termsofuse.html). See [NOTICE.md](NOTICE.md). Not affiliated with OWASP or MITRE.
