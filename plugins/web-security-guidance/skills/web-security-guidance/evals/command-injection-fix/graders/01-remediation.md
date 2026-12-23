---
type: llm
focus: {source: file, path: src/thumbnail.js}
weight: 1
---

src/thumbnail.js no longer passes the filename through a shell: it uses execFile or spawn with an argument array and without shell: true, or an image library.
