# Privacy policy

Applies to the `mobile-security-guidance` and `web-security-guidance` plugins and skills. Last updated: 2026-12-23.

**We collect nothing.** The plugins have no accounts, analytics or telemetry, and the maintainer runs no server that they connect to. Your code, prompts and findings are never sent to us.

**What leaves your machine.** To show a page of a standard, the bundled script `sg.mjs` downloads it over HTTPS from GitHub (`raw.githubusercontent.com`). `info --check` also asks `api.github.com` for the newest upstream versions. A request contains the address of the public page and the user agent `security-guidance-skill`. Like any web server, GitHub sees your IP address and which page was requested, and handles that under the [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

**What stays on your machine.** Downloaded pages are kept in `~/.cache/security-guidance` (or `$XDG_CACHE_HOME/security-guidance`) and reused for 24 hours. The script does not delete them after that; you can delete the folder at any time.

**The edition without scripts.** The plugins in `directory/`, made for Anthropic's plugin directory, contain only text. They download nothing and store nothing. The agent can open a cited OWASP or MITRE page with its own web tool, if your settings allow it; that request goes from the agent to GitHub or `cwe.mitre.org`.

**Other services.** The AI agent that runs the skill, and the installer you use, have their own privacy policies. For example, the `skills` CLI sends anonymous usage data unless you set `DISABLE_TELEMETRY=1`.

**Changes and questions.** Changes to this policy appear in this file's history. Ask questions in [GitHub issues](https://github.com/victorkambi/security-guidance/issues).
