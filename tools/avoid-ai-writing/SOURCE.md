# avoid-ai-writing detector (vendored)

- Upstream: https://github.com/conorbronsdon/avoid-ai-writing at commit `2b12691` (skills/avoid-ai-writing/scripts/detect.js and detector/patterns.js), copied unchanged.
- License: MIT, see `LICENSE` in this folder.
- Used by `scripts/commit-check.mjs` to flag AI-style wording in commit subjects, which become release-note lines. Rule-based: no model, no network. Findings are warnings.
- `package.json` here marks the folder CommonJS, because the repository root is an ES module package.
- To update: copy both files from a newer upstream commit and change the commit above.
