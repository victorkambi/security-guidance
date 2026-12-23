# Web security guidance

Gives Claude the OWASP and MITRE security standards as a searchable index, so that audits, fixes and design reviews of web apps, APIs, backends and desktop apps cite official requirement, weakness and test ids.

It covers **OWASP ASVS 5.0** (requirements), **OWASP TCASVS** (requirements for desktop apps), **MITRE CWE** (weaknesses and mitigations) and **OWASP WSTG** (tests).

## What you can ask

- "Audit the login and session code in this repo against ASVS level 2."
- "Fix this SQL injection finding from Semgrep and give me the test to confirm it."
- "Review our password reset design against ASVS before we build it."
- "Check how this Electron app stores its tokens."

Claude picks the skill for this kind of request.

## What you get

- **Audit**: findings with a file and line, evidence, a confidence level, official ids and a fix.
- **Fix**: each finding mapped to its requirement, weakness and test, then a change based on the CWE mitigations, with the ASVS requirement as the acceptance criterion.
- **Design review**: a recommended mechanism and acceptance criteria before you write code.

It is guidance, not a scanner. It does not run your app or prove that a flaw can be exploited, and it does not replace SAST, DAST or dependency scanning.

For Android and iOS code, use the companion plugin `mobile-security-guidance`.

## What it runs, sends and stores

- **Runs** nothing. The plugin is Markdown: instructions and index files that Claude reads and searches. It has no scripts, hooks or MCP servers.
- **Sends** nothing. It has no telemetry, and your code and prompts are not sent to us.
- **Stores** nothing.
- **Links** to public pages of the OWASP ASVS, TCASVS and WSTG repositories on GitHub, and of cwe.mitre.org. Claude may open one with its own web tool when a summary is too short, if your settings allow it. The pages are reference text to read and cite.

Privacy policy: [PRIVACY.md](https://github.com/victorkambi/security-guidance/blob/main/PRIVACY.md)

## Two editions

This is the edition without scripts. The [full edition](https://github.com/victorkambi/security-guidance) adds a search script that ranks results and walks from a finding to its requirement, test and fix in one step. The published evals cover the full edition, not this one. Install one of the two, not both.

## Troubleshooting

- **Claude does not use the skill**: name it in your request, for example "use web-security-guidance".
- **A page can't be opened**: allow web access for your session, or ask Claude to work from the summaries.
- **An id is unknown**: `index/sources.md` in the skill folder lists the versions this release covers.

## Support

- Questions and bugs: [GitHub issues](https://github.com/victorkambi/security-guidance/issues)
- Security problems in this plugin: [SECURITY.md](https://github.com/victorkambi/security-guidance/blob/main/SECURITY.md)

## License

Our own text is Apache-2.0. OWASP content is CC BY-SA 4.0. CWE content is © The MITRE Corporation, used under the CWE Terms of Use. Attribution: [NOTICE.md](https://github.com/victorkambi/security-guidance/blob/main/NOTICE.md). This project is not affiliated with or endorsed by OWASP or MITRE.
