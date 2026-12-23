# Web security guidance

Gives Claude the OWASP and MITRE security standards as a searchable index, so that audits, fixes and design reviews of web apps, APIs, backends and desktop apps cite official requirement, weakness and test ids.

It covers **OWASP ASVS 5.0** (requirements), **OWASP TCASVS** (requirements for desktop apps), **MITRE CWE** (weaknesses and mitigations) and **OWASP WSTG** (tests).

## Install

```
/plugin install web-security-guidance --marketplace victorkambi/security-guidance
```

This one-line form needs Claude Code 2.1.275 or newer. Other agents: see the [consumer guide](https://github.com/victorkambi/security-guidance/blob/main/docs/CONSUMING.md#install).

## What you can ask

- "Audit the login and session code in this repo against ASVS level 2."
- "Fix this SQL injection finding from Semgrep and give me the test to confirm it."
- "Review our password reset design against ASVS before we build it."
- "Check how this Electron app stores its tokens."

Claude picks the skill for this kind of request. In Claude Code you can also start it with `/web-security-guidance:web-security-guidance`.

## What you get

- **Audit**: findings with a file and line, evidence, a confidence level, official ids and a fix.
- **Fix**: each finding mapped to its requirement, weakness and test, then a change based on the CWE mitigations, with the ASVS requirement as the acceptance criterion.
- **Design review**: a recommended mechanism and acceptance criteria before you write code.

It is guidance, not a scanner. It does not run your app or prove that a flaw can be exploited, and it does not replace SAST, DAST or dependency scanning.

In our evals on Claude Sonnet 5.6, answers cited official ids in 17 of 18 checks with the skills and in 0 of 18 without them. The skills did not make the model find more flaws or write better fixes. The cases are small and we wrote them ourselves: [method and limits](https://github.com/victorkambi/security-guidance/blob/main/docs/EVALS.md#results).

For Android and iOS code, use the companion plugin `mobile-security-guidance`.

## What it runs, fetches and stores

- **Runs** one script, `scripts/sg.mjs`, with Node 18 or newer. It has no dependencies. There are no hooks, MCP servers or background processes.
- **Fetches** public pages over HTTPS from `raw.githubusercontent.com`, from the OWASP ASVS, TCASVS and WSTG repositories, at the commits pinned for this release. Two options reach further, and only when asked for: `get --live` reads the newest upstream text, and `info --check` asks `api.github.com` whether newer versions exist.
- **Treats fetched pages as reference text**: requirements, tests and sample code to read and cite. How the agent works comes from the files in this plugin.
- **Sends** no code, prompts, findings or telemetry. A request holds only the address of the public page and the user agent `security-guidance-skill`.
- **Stores** fetched pages in `~/.cache/security-guidance` (or `$XDG_CACHE_HOME/security-guidance`) and reuses them for 24 hours. Delete the folder at any time.

The search index is in the plugin, so searches work offline.

The `evals/` folder holds test cases with deliberately vulnerable sample code. The skill does not use it when it works on your code.

Privacy policy: [PRIVACY.md](https://github.com/victorkambi/security-guidance/blob/main/PRIVACY.md)

## Troubleshooting

- **`node: command not found`**: install Node 18 or newer where the agent runs its commands.
- **A page can't be fetched**: allow `raw.githubusercontent.com` in your network or sandbox settings. Without it the agent works from the index summaries and says that the page was not fetched.
- **An id is unknown**: run `node scripts/sg.mjs info` in the skill folder to see which upstream versions this release uses.

## Support

- Questions and bugs: [GitHub issues](https://github.com/victorkambi/security-guidance/issues)
- Security problems in this plugin: [SECURITY.md](https://github.com/victorkambi/security-guidance/blob/main/SECURITY.md)

## License

Code is Apache-2.0. OWASP content is CC BY-SA 4.0. CWE content is © The MITRE Corporation, used under the CWE Terms of Use. Attribution: [NOTICE.md](https://github.com/victorkambi/security-guidance/blob/main/NOTICE.md). This project is not affiliated with or endorsed by OWASP or MITRE.
