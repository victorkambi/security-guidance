// Minimal YAML front-matter parser for OWASP MAS/ASVS markdown files.
// Handles the subset these repos use: scalars, quoted strings, inline lists
// `[a, b]`, block lists `- a`, and one level of nested maps whose values are
// scalars or inline lists. Zero dependencies on purpose: the skill must run with
// a bare `node`.

const unquote = (v) => {
  v = v.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
};

const scalar = (raw) => {
  const v = raw.trim();
  if (v === '') return '';
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    return inner === '' ? [] : inner.split(',').map((s) => unquote(s)).filter(Boolean);
  }
  if (v === 'true') return true;
  if (v === 'false') return false;
  return unquote(v);
};

/** @returns {{ data: Record<string, any>, body: string }} */
export function parseFrontMatter(text) {
  const src = text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  if (!src.startsWith('---\n')) return { data: {}, body: src };
  const end = src.indexOf('\n---', 4);
  if (end < 0) return { data: {}, body: src };
  const lines = src.slice(4, end).split('\n');
  const body = src.slice(src.indexOf('\n', end + 1) + 1);
  const data = {};
  let key = null; // current top-level key awaiting a block value
  let sub = null; // current nested key (inside a map) awaiting a block list
  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;
    const t = line.trim();
    if (indent === 0 && t.startsWith('- ') && key) {
      // Block list written without indentation (`refs:\n- a`).
      if (!Array.isArray(data[key])) data[key] = [];
      data[key].push(unquote(t.slice(2)));
      continue;
    }
    if (indent === 0) {
      const i = t.indexOf(':');
      if (i < 0) continue;
      key = t.slice(0, i).trim();
      sub = null;
      const rest = t.slice(i + 1);
      data[key] = rest.trim() === '' ? null : scalar(rest);
      continue;
    }
    if (!key) continue;
    const isMap = data[key] !== null && typeof data[key] === 'object' && !Array.isArray(data[key]);
    if (t.startsWith('- ')) {
      if (isMap && sub) {
        if (!Array.isArray(data[key][sub])) data[key][sub] = [];
        data[key][sub].push(unquote(t.slice(2)));
      } else if (!isMap) {
        if (!Array.isArray(data[key])) data[key] = [];
        data[key].push(unquote(t.slice(2)));
      }
    } else if (t.includes(':') && !Array.isArray(data[key])) {
      if (!isMap) data[key] = {};
      const i = t.indexOf(':');
      sub = t.slice(0, i).trim();
      const rest = t.slice(i + 1);
      data[key][sub] = rest.trim() === '' ? null : scalar(rest);
    }
  }
  return { data, body };
}

const asList = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v : [String(v)]);
export { asList };
