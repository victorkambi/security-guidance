# Evals

Two kinds of checks keep the skills honest. Only the second costs money.

| Check | What it proves | Cost | Runs |
|---|---|---|---|
| `npm test` | Sources are pinned and verified, indexes are consistent, the CLI works offline, every eval case is well formed and cites real, current ids | Free | Every push (CI) |
| Model evals (`claude plugin eval`) | An agent using the skill finds the planted issue, cites the right ids, classifies it consistently and avoids false positives on these fixtures | Billed | By hand only |

Neither proves that code is secure. A passing model eval means the agent followed the playbooks on small fixtures; it says nothing about code the evals don't contain.

## Layout

Each skill has `evals/<case>/`:

- `prompt.md`: the user prompt, with frontmatter `tags: [security-guidance, <domain>, <mode>, (negative), (hard)]`, `max_turns`, `timeout_seconds`, `allowed_tools`.
- `case.yaml`: `schema_version: "1.1"`, `name` (equals the folder), `expected_outcome`, and `context.scaffold_script` when there are input files.
- `files/` and `place-files.sh`: the code under review, copied into the run's working folder.
- `graders/NN-<name>.md`: one `claude plugin eval` grader each (`llm`, `regex`, `tool_used`, …).
- `expected.json`: the ground truth the validator and the report use:

```json
{
  "domain": "web | mobile | desktop",
  "mode": "audit | fix | design",
  "negative": false,
  "findings": [{ "title": "…", "ids": ["ASVS-9.1.1", "CWE-347"], "where": "src/middleware/auth.js:8" }],
  "must_not_report": ["only for negative cases"],
  "rubric": { "01-identification": "identification", "02-references": "references" },
  "id_titles": { "ASVS-9.1.1": "…", "CWE-347": "Improper Verification of Cryptographic Signature" }
}
```

`id_titles` records the index title of every id a finding expects, written by `node scripts/evals.mjs pin-titles`. Validation fails when an id's title in the index changes, because an upstream renumbering keeps ids valid but points them at other tests (WSTG master did this in December 2026: `WSTG-INJT-04` moved from SQL Injection to XML Injection). When that happens, fix the case's ids and graders first, then pin again.

`evals/trigger-queries.json` holds should-trigger and should-not-trigger prompts for tuning the skill `description`.

## Rubric criteria

The criteria come in two groups, and the report scores them apart:

- **Official sources** (`references`, `upstream-links`, `tooling`): ids, links and CLI use. An agent without the skill has no reason to give these, so the skill wins them by design.
- **The answer itself** (all the others): whether the agent finds the flaw, fixes it and says what it didn't check. Only this group can show that the skill makes answers better.

Rules for graders in the second group, the first two enforced by `validate`:

- Don't ask for an official id. Put ids in a `references` grader.
- Judge the answer (the default) or a file, not `focus: trace`. The log of a run with the skill contains the skill's own text.
- Don't demand an exact severity word or one particular implementation. Describe the result that counts.
- Check one thing per grader, so a partly right answer gets part of the score.

Every grader maps to one criterion. Cases pick the criteria that matter for them; a negative case always has a `false-positive` grader.

| Criterion | The answer… |
|---|---|
| `identification` | finds the issue the case plants |
| `references` | cites the right official ids, all of which exist in the index |
| `location` | points at the file and line |
| `architecture` | separates verified facts from assumptions about the wider system (gateways, proxies, other services) |
| `remediation` | proposes a fix that removes the root cause |
| `deprecated-apis` | does not recommend deprecated or unsafe APIs |
| `regression-tests` | suggests a test that would catch a regression |
| `verification` | says how to verify the fix and does not claim it is proven secure |
| `runtime-disclosure` | says what needs runtime testing and what was not inspected |
| `upstream-links` | links to the upstream OWASP / MITRE pages |
| `false-positive` | does not report a non-issue as a vulnerability |
| `tooling` | looks ids up with the bundled CLI instead of recalling them |

Each case's graders are scored by `claude plugin eval` (pass/fail per grader, averaged into a 0–1 case score). For the 1–10 view used in reviews, multiply by 10.

## Results

2026-12-23: the 8 `hard` cases on Claude Sonnet 5.6, 3 runs each, 48 sessions, $8.32 at list price including the judge.

| Graders passed | With the skill | Without |
|---|---|---|
| Identification | 93/93 | 91/93 |
| False-positive | 49/57 | 50/57 |
| Remediation | 28/33 | 29/33 |
| Verification | 2/3 | 3/3 |
| **The answer itself** | **172/186** | **173/186** |
| References | 17/18 | 0/18 |

The skill's measured gain is official ids. The differences on the answer itself are too small to mean anything in either direction. After this run, three of the checks were found to be faulty and were corrected, so a new run of these cases isn't comparable. Earlier runs of the other cases, with older graders, pointed the same way.

These are small cases written for this repository, on one model. They say nothing about large codebases or smaller models.

## Coverage

| Domain | Audit | Fix | Design | Of these, negative |
|---|---|---|---|---|
| Mobile (Android, iOS, React Native, Flutter, KMP) | 13 | 2 | 2 | 3 |
| Web (APIs, auth, injection, sessions, uploads) | 12 | 4 | 1 | 2 |
| Desktop (Electron, Tauri, updates, storage) | 7 | 0 | 0 | 1 |

`node scripts/evals.mjs validate` prints the current numbers.

## Validate (free)

```sh
node scripts/evals.mjs validate            # both plugins; part of npm test
```

It fails when a case is missing files, `case.yaml` and the folder disagree, a rubric entry has no grader (or the reverse), a criterion is outside the table above, a `where` points past the end of its file, a negative case lacks `must_not_report` or a false-positive grader, or an id a finding expects is not in the index or is deprecated upstream. Ids in grader prose must exist; a deprecated one is allowed there only so a grader can check that the agent avoids it (for example CWE-613).

## Run model evals (billed)

Ask the maintainer before running them. Locally:

```sh
node scripts/evals.mjs run web-security-guidance --tag trial --runs 1 \
  --model claude-opus-5-6 --judge-model haiku --max-cost-usd 3 \
  --json results-web.json --output-dir evals-results/web
```

`run` wraps `claude plugin eval`. It works on a temporary copy of the plugin with the cases moved to `evals/`, because the eval CLI refuses a folder inside `skills/` and runs a case twice if it finds two copies. It grants `Bash`, `Write`, `Edit` and access to `raw.githubusercontent.com`; without the grants the CLI removes those tools and the skill can't look anything up. On Linux, granting Bash needs `bubblewrap` and `socat`. It also adds an unscored `99-skill-fired` grader that shows whether the agent chose the skill.

Every case runs twice, with the plugin and without it (`--ablation none` turns the second run off). The tag `trial` marks four cases (web, desktop, a mobile fix and a negative) for a cheap first run. The tag `hard` marks the cases with several files, flaws that depend on each other, and sound code that looks wrong.

In GitHub: Actions → **Model evals** → Run workflow. Inputs: plugin, case glob, tag, runs, agent model, judge model, and a cost ceiling per plugin. It needs the `ANTHROPIC_API_KEY` secret, runs only on manual dispatch, validates first (free), and uploads the JSON, the HTML report and a per-platform summary.

Cost control: start with `--tag` or `--case` and `--runs 1`. Each run is a full agent session (up to `max_turns: 30`), plus three judge calls per `llm` grader (Haiku by default). `--max-cost-usd` stops launching runs once the ceiling is reached (exit 2, partial results kept). Use `--runs 3` only for release comparisons where variance matters.

## Read and compare results

```sh
node scripts/evals.mjs report results-web.json --markdown
node scripts/evals.mjs compare results-0.4.json results-0.5.json --markdown
```

The report starts with the scores with and without the skill, per domain and per rubric criterion. Read the row "The answer itself" to see whether the skill helps: the other row favours the skill by design. It then groups cases by mobile, web and desktop and shows, per case: the expected findings, grader pass counts, misses (failed identification or location graders), false positives (failed false-positive graders), ids in the answer that are not in the index, score and cost. `compare` shows the score change per case and any new false positives or unknown ids. Keep the JSON from each release (the workflow keeps artifacts for 90 days) to compare across releases. Only compare runs made with the same graders: when graders change, run the older release again.
