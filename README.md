# security-guidance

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

## How the standards fit together

Both stacks have the same three layers. It helps to think of them as interface, failure mode and implementation:

| Layer | Mobile | Web | Role |
|---|---|---|---|
| **Requirement** (what must be true) | MASVS: 24 controls, e.g. `MASVS-STORAGE-1` *"The app securely stores sensitive data."* | ASVS 5.0: ~345 requirements in 17 chapters, levels L1 to L3, e.g. `ASVS-6.2.1` | Scope, audit checklist, acceptance criteria |
| **Weakness** (what goes wrong) | MASWE: ~80 weaknesses with modes of introduction and mitigations, mapped to MASVS and CWE | CWE: ~940 weaknesses with mitigations and detection methods | Names the finding; gives the fix strategy |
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
- A weekly GitHub Action moves the branch-tracked pins (WSTG, MASTG for now) and the CWE catalog, rebuilds both indexes and commits when they change. Tag-tracked pins (MASVS, MASWE, ASVS, TCASVS) move only on purpose; see [Upstream versions](#upstream-versions).

A typical lookup costs 2 to 5k tokens instead of the whole corpus.

## Install

### Claude Code

```
/plugin marketplace add victorkambi/security-guidance
/plugin install mobile-security-guidance@security-guidance
/plugin install web-security-guidance@security-guidance
```

### Other agents (Codex, Cursor, Gemini CLI, Copilot, …)

```sh
npx skills add victorkambi/security-guidance
```

Or copy a plugin's `skills/<name>/` folder into your agent's skills directory. Needs Node 18+ and network access to `raw.githubusercontent.com`.

## Use

Ask naturally: "audit this app against MASVS L2", "fix these MobSF findings", "how should I store the refresh token in our KMP app?", "review the password reset design against ASVS". The skills trigger on their own. You can also run the CLI:

```sh
M=plugins/mobile-security-guidance/skills/mobile-security-guidance/scripts/sg.mjs
W=plugins/web-security-guidance/skills/web-security-guidance/scripts/sg.mjs

node $M search "store refresh token" --mode design --platform kmp
node $M trace MASTG-TEST-0287            # control → weakness → tests → best practice → demos
node $M get MASTG-BEST-0050,MASTG-DEMO-0060
node $M checklist android --profile L2

node $W trace CWE-89                     # ASVS requirement → CWE → WSTG test → mitigations
node $W get CWE-639
node $W checklist web --chapter V8 --level 2
```

MASTG covers Android and iOS only. For desktop apps on Windows, macOS and Linux, requirements come from OWASP [TCASVS](https://github.com/OWASP/TCASVS) (Thick Client ASVS, an Incubator project) in the web plugin: `node $W checklist desktop`. TCASVS has no testing guide, so test steps are borrowed from MASTG through the mobile plugin (macOS reuses the iOS material). The skills say so in their output.

## Upstream versions

Each release of these plugins maps to one set of upstream revisions. `node scripts/sg.mjs info` prints it, for example:

```
Upstream: MASTG master@6ebc1aa · MASVS v2.1.0 (8e133d0) · MASWE v1.0.0 (308b82b)
Upstream: ASVS v5.0.0_release (5cf9b03) · TCASVS v5.0.2 (9c05d7a) · WSTG master@e89dbd9 · CWE 4.14
```

| Source | Tracks | Why |
|---|---|---|
| MASVS, MASWE, ASVS, TCASVS | release tags | Stable, tagged releases. |
| MASTG | `master` for now | MASWE v1.0.0 renumbered its ids. MASTG v2.0.0 predates that and points at the old numbers, so it can't be paired with MASWE v1.0.0. Switch to the next MASTG tag once it exists: `node scripts/lock.mjs set mastg <tag>`. |
| WSTG | `master` | The newest tag, v4.2, is from 2020. |
| CWE | numbered catalog releases | Pinned by version and sha256. |

Versioning: an upstream release that renames or removes ids bumps the major version here, new upstream content the minor, index or wording fixes the patch.

```sh
node scripts/lock.mjs status              # pins vs. newest upstream
node scripts/lock.mjs update masvs        # adopt the newest release of one source
node scripts/lock.mjs set mastg v2.1.0    # pin a specific tag or branch
npm run sources && npm run build && npm test
```

## Repository layout

```
AGENTS.md                     instructions for agents working on this repo
.claude-plugin/marketplace.json
plugins/
  mobile-security-guidance/   .claude-plugin/plugin.json, skills/mobile-security-guidance/{SKILL.md, references/, scripts/sg.mjs, data/, evals/}
  web-security-guidance/      .claude-plugin/plugin.json, skills/web-security-guidance/{SKILL.md, references/, scripts/sg.mjs, data/, evals/}
sources.lock.json             the upstream revisions both indexes are built from
shared/sg.mjs                 the CLI, copied into each plugin by scripts/sync-shared.mjs
scripts/                      lock.mjs, fetch-sources.sh, build-index.mjs, sync-shared.mjs
.github/workflows/            CI and the weekly index refresh
test/
```

## Develop

```sh
npm run lock      # compare the pins in sources.lock.json with upstream
npm run sources   # check out the pinned OWASP revisions and CWE catalog into ./sources
npm run build     # rebuild both indexes and sync the CLI into the plugins
npm test
```

Edit the CLI in `shared/sg.mjs`, then `npm run sync`. CI fails if a plugin's copy is stale.

## License

Code: [Apache-2.0](LICENSE). OWASP content: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). CWE excerpts: © MITRE, [CWE Terms of Use](https://cwe.mitre.org/about/termsofuse.html). See [NOTICE.md](NOTICE.md). Not affiliated with OWASP or MITRE.
