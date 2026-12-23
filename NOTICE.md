# Notice and attribution

## Code

The scripts in this repository (`shared/`, `scripts/`, each plugin's `scripts/`, `test/`, `.github/`) are licensed under the Apache License 2.0. See [LICENSE](LICENSE).

## OWASP content (CC BY-SA 4.0)

The mobile index, and the ASVS, TCASVS and WSTG entries of the web index, are derived from these OWASP projects, and `sg.mjs get` fetches their pages at the revisions pinned in `sources.lock.json`. All are licensed under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/):

| Project | Repository |
|---|---|
| OWASP Mobile Application Security Testing Guide (MASTG) | https://github.com/OWASP/mastg |
| OWASP Mobile Application Security Verification Standard (MASVS) | https://github.com/OWASP/masvs |
| OWASP Mobile Application Security Weakness Enumeration (MASWE) | https://github.com/OWASP/maswe |
| OWASP Application Security Verification Standard (ASVS) | https://github.com/OWASP/ASVS |
| OWASP Thick Client Application Security Verification Standard (TCASVS) | https://github.com/OWASP/TCASVS |
| OWASP Web Security Testing Guide (WSTG) | https://github.com/OWASP/wstg |

Copyright © the respective OWASP project leaders and contributors. The indexes contain ids, titles, short excerpts (first paragraph or requirement text, truncated) and link metadata. The only changes are truncation and stripping Markdown. They're distributed under CC BY-SA 4.0, as is any adaptation of them. Each index records the release tag and commit of every project in its `sources` field. `sg.mjs get` also normalizes Markdown formatting (MkDocs notes and tabs, images, comments, links) in the pages it prints; the text is otherwise unchanged.

## MITRE CWE

The CWE entries in the web index and `cwe.json` (CWE 5.0, pinned with its sha256 in `sources.lock.json`), and the small catalog excerpt used as a parser test fixture in `test/fixtures/cwe/`, are excerpts of the Common Weakness Enumeration (CWE™), reproduced under the [CWE Terms of Use](https://cwe.mitre.org/about/termsofuse.html):

> Copyright © 2006–2026, The MITRE Corporation. CWE, CWSS, CWRAF, and the CWE logo are trademarks of The MITRE Corporation.
>
> CWE Usage: MITRE hereby grants you a non-exclusive, royalty-free license to use CWE for research, development, and commercial purposes. Any copy you make for such purposes is authorized on the condition that you reproduce MITRE's copyright designation and this license in any such copy.

The ASVS-to-CWE links come from the ASVS project's own published mapping (`5.0/mappings/v5.0.be_cwe_mapping.json`), and the TCASVS-to-CWE links from the TCASVS project's (`5.0/mappings/mapping_tasvs_to_tcasvs_v5.0.0.yml`). The chapter-level ASVS-to-WSTG map and the CWE ids suggested for three TCASVS requirements in `scripts/build-index.mjs`, the severity and classification calls in the playbooks, and the eval cases are this project's own work, not OWASP or MITRE guidance. When a playbook or report maps a finding to an id that no upstream mapping links, it says the mapping is inferred.

`tools/avoid-ai-writing/` holds the avoid-ai-writing detector by Conor Bronsdon (https://github.com/conorbronsdon/avoid-ai-writing), MIT License, copied unchanged with its `LICENSE`. It is a development tool for checking commit subjects and is not part of the skills.

This project is not affiliated with or endorsed by OWASP or MITRE.
