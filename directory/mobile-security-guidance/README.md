# Mobile security guidance

Gives Claude the OWASP mobile security standards as a searchable index, so that audits, fixes and design reviews of Android, iOS, Kotlin Multiplatform, Flutter, React Native and macOS code cite official requirement, weakness and test ids.

It covers three OWASP projects: **MASVS** (requirements), **MASWE** (weaknesses) and **MASTG** (tests, best practices and demos).

## What you can ask

- "Audit the token storage in this Android app against MASVS and cite the ids."
- "Fix these MobSF findings and tell me how to verify each fix."
- "How should our KMP app store the refresh token on Android and iOS?"
- "Find the MASTG demo for a biometric prompt bound to a key."

Claude picks the skill for this kind of request.

## What you get

- **Audit**: findings with a file and line, evidence, a confidence level, official ids and a fix.
- **Fix**: each finding mapped to its control, weakness and test, then a change based on the MASTG best practice.
- **Design review**: a recommended mechanism and acceptance criteria before you write code.
- **Samples**: links to MASTG demos, found by API.

It is guidance, not a scanner. It does not run your app or prove that a flaw can be exploited, and it does not replace MobSF, static analysis or runtime testing.

For the API behind the app, use the companion plugin `web-security-guidance`.

## What it runs, sends and stores

- **Runs** nothing. The plugin is Markdown: instructions and index files that Claude reads and searches. It has no scripts, hooks or MCP servers.
- **Sends** nothing. It has no telemetry, and your code and prompts are not sent to us.
- **Stores** nothing.
- **Links** to public pages of the OWASP MASTG, MASVS and MASWE repositories on GitHub. Claude may open one with its own web tool when a summary is too short, if your settings allow it. The pages are reference text to read and cite.

Privacy policy: [PRIVACY.md](https://github.com/victorkambi/security-guidance/blob/main/PRIVACY.md)

## Two editions

This is the edition without scripts. The [full edition](https://github.com/victorkambi/security-guidance) adds a search script that ranks results and walks from a finding to its requirement, test and fix in one step. The published evals cover the full edition, not this one. Install one of the two, not both.

## Troubleshooting

- **Claude does not use the skill**: name it in your request, for example "use mobile-security-guidance".
- **A page can't be opened**: allow web access for your session, or ask Claude to work from the summaries.
- **An id is unknown**: `index/sources.md` in the skill folder lists the versions this release covers.

## Support

- Questions and bugs: [GitHub issues](https://github.com/victorkambi/security-guidance/issues)
- Security problems in this plugin: [SECURITY.md](https://github.com/victorkambi/security-guidance/blob/main/SECURITY.md)

## License

Our own text is Apache-2.0. OWASP content is CC BY-SA 4.0. Attribution: [NOTICE.md](https://github.com/victorkambi/security-guidance/blob/main/NOTICE.md). This project is not affiliated with or endorsed by OWASP.
