#!/usr/bin/env node
// sg.mjs: search a security-guidance index and fetch the matching pages from
// upstream, at the revisions the index was built from (see sources.lock.json).
// One script serves both plugins; the index's `profile` field decides the
// behaviour:
//   mobile  OWASP MASVS (controls) -> MASWE (weaknesses) -> MASTG (tests, best practices, demos)
//   web     OWASP ASVS (requirements) -> MITRE CWE (weaknesses) -> OWASP WSTG (tests),
//           plus OWASP TCASVS (requirements) for desktop / thick clients
// Zero dependencies, Node >= 18. Source of truth: shared/sg.mjs in
// github.com/victorkambi/security-guidance (copied into each plugin).
//
//   node sg.mjs search "<query>" [--platform p] [--mode m] [--kind k] [--limit n] [--json]
//   node sg.mjs get <ID>[,<ID>...] [--live] [--raw] [--no-code] [--full]
//   node sg.mjs trace <ID> [--platform p]      control -> weakness -> test -> fix, for a finding
//   node sg.mjs related <ID> [--platform p]
//   node sg.mjs checklist <platform> [...]
//   node sg.mjs list <kind> [--platform p]
//   node sg.mjs info [--check]

import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, extname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.SG_DATA ?? join(HERE, '..', 'data');

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2);
const cmd = argv[0];
const pos = [];
const opt = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const [k, v] = a.slice(2).split('=');
    if (v !== undefined) opt[k] = v;
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) opt[k] = argv[++i];
    else opt[k] = true;
  } else pos.push(a);
}
const die = (msg, code = 1) => {
  console.error(msg);
  process.exit(code);
};

// ---------------------------------------------------------------- index
let INDEX;
try {
  INDEX = JSON.parse(readFileSync(join(DATA, 'index.json'), 'utf8'));
} catch (e) {
  die(`cannot read index in ${DATA}: ${e.message}`);
}
const PROFILE = INDEX.profile ?? 'mobile';
const MOBILE = PROFILE === 'mobile';
const ENTRIES = INDEX.entries;
const BY_ID = new Map(ENTRIES.map((e) => [e.id.toUpperCase(), e]));
const get = (id) => BY_ID.get(String(id).toUpperCase().replace(/^CWE(\d)/, 'CWE-$1'));
let CWE_DETAILS;
const cweDetails = () => {
  if (CWE_DETAILS === undefined) {
    try {
      CWE_DETAILS = JSON.parse(readFileSync(join(DATA, 'cwe.json'), 'utf8'));
    } catch {
      CWE_DETAILS = {};
    }
  }
  return CWE_DETAILS;
};
const OTHER = MOBILE ? 'web-security-guidance' : 'mobile-security-guidance';

// ---------------------------------------------------------------- platforms
// Target platform -> index platforms it draws from. MASTG covers Android and
// iOS; macOS reuses iOS (same Apple frameworks). Desktop requirements come from
// OWASP TCASVS in the web plugin (plus ASVS for the UI/web layer); the generic
// MAS controls here are the fallback skeleton.
const PLATFORM_MAP = MOBILE
  ? {
      android: ['android', 'generic', 'network'],
      ios: ['ios', 'generic', 'network'],
      kmp: ['android', 'ios', 'generic', 'network'],
      cmp: ['android', 'ios', 'generic', 'network'],
      flutter: ['android', 'ios', 'generic', 'network'],
      'react-native': ['android', 'ios', 'generic', 'network'],
      mobile: ['android', 'ios', 'generic', 'network'],
      macos: ['ios', 'generic', 'network'],
      desktop: ['generic', 'network'],
    }
  : {
      web: ['web', 'generic'],
      api: ['web', 'generic'],
      backend: ['web', 'generic'],
      desktop: ['desktop', 'web', 'generic'],
    };
const platformSet = (p) => {
  if (!p) return null;
  const key = String(p).toLowerCase();
  if (!PLATFORM_MAP[key]) {
    const hint = MOBILE ? 'For web, API or backend code use web-security-guidance.' : 'For Android, iOS, KMP or macOS use mobile-security-guidance.';
    die(`unknown platform "${p}" for ${PROFILE}. Use one of: ${Object.keys(PLATFORM_MAP).join(', ')}. ${hint}`);
  }
  return new Set(PLATFORM_MAP[key]);
};
const onPlatform = (e, set) => !set || (e.platforms ?? []).some((p) => set.has(p));

// ---------------------------------------------------------------- kinds / modes
const KIND_ALIASES = {
  control: 'masvs-control', masvs: 'masvs-control', weakness: 'weakness', maswe: 'weakness',
  test: 'test', best: 'best-practice', 'best-practice': 'best-practice', bp: 'best-practice',
  knowledge: 'knowledge', know: 'knowledge', demo: 'demo', sample: 'demo', technique: 'technique',
  tech: 'technique', tool: 'tool', app: 'app', 'test-v1': 'test-v1',
  asvs: 'asvs-requirement', requirement: 'asvs-requirement', 'asvs-requirement': 'asvs-requirement',
  'asvs-chapter': 'asvs-chapter', chapter: 'asvs-chapter', cwe: 'cwe', wstg: 'wstg-test', 'wstg-test': 'wstg-test',
  tcasvs: 'tcasvs-requirement', 'tcasvs-requirement': 'tcasvs-requirement', 'tcasvs-chapter': 'tcasvs-chapter',
};
const KINDS_PRESENT = new Set(ENTRIES.map((e) => e.kind));
const MODES = MOBILE
  ? {
      audit: ['test', 'weakness', 'demo', 'technique', 'best-practice', 'masvs-control'],
      fix: ['best-practice', 'demo', 'weakness'],
      design: ['best-practice', 'weakness', 'knowledge', 'masvs-control'],
      samples: ['demo', 'best-practice'],
    }
  : {
      audit: ['asvs-requirement', 'tcasvs-requirement', 'wstg-test', 'cwe'],
      fix: ['cwe', 'asvs-requirement', 'tcasvs-requirement'],
      design: ['asvs-requirement', 'asvs-chapter', 'tcasvs-requirement', 'tcasvs-chapter', 'cwe'],
    };
const KIND_PRIOR = {
  'best-practice': 1.15, weakness: 1.1, test: 1.05, demo: 1.0, 'masvs-control': 0.95, knowledge: 0.9,
  'asvs-requirement': 1.05, 'asvs-chapter': 0.85, 'tcasvs-requirement': 1.05, 'tcasvs-chapter': 0.85, 'wstg-test': 1.0, cwe: 0.85, technique: 0.75, tool: 0.6, app: 0.4, 'test-v1': 0.3,
};
const kindFilter = () => {
  const ks = new Set();
  if (opt.mode) {
    if (!MODES[opt.mode]) die(`unknown mode "${opt.mode}". Use: ${Object.keys(MODES).join(', ')}`);
    MODES[opt.mode].forEach((k) => ks.add(k));
  }
  if (opt.kind) {
    for (const k of String(opt.kind).split(',')) {
      const v = KIND_ALIASES[k.trim().toLowerCase()];
      if (!v || !KINDS_PRESENT.has(v)) die(`unknown kind "${k}" for ${PROFILE}. Use: ${[...KINDS_PRESENT].join(', ')}`);
      ks.add(v);
    }
  }
  return ks.size ? ks : null;
};

// ---------------------------------------------------------------- search (BM25)
const stem = (w) => {
  if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 6 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 5 && w.endsWith('ed') && !w.endsWith('eed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
};
const STOP = new Set('the a an of to in for and or on with by is are be it as at that this from use using uses used how what when which app apps should do does not can vs product'.split(' '));
const tokenize = (s) => {
  if (!s) return [];
  const out = [];
  for (const raw of String(s).split(/[^A-Za-z0-9_#.]+/)) {
    if (!raw) continue;
    const parts = raw
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .split(/[\s_#.]+/);
    const whole = raw.toLowerCase().replace(/[#.]/g, '');
    if (parts.length > 1 && whole.length > 2) out.push(whole);
    for (const p of parts) {
      const t = p.toLowerCase();
      if (t.length < 2 || STOP.has(t)) continue;
      out.push(stem(t));
    }
  }
  return out;
};

const SYNONYMS = [
  ['keystore', 'keychain', 'securestorage', 'secure enclave', 'strongbox', 'tee'],
  ['biometric', 'fingerprint', 'faceid', 'touchid', 'biometricprompt', 'localauthentication'],
  ['pinning', 'certificate', 'trustmanager', 'networksecurityconfig', 'trustkit'],
  ['tls', 'ssl', 'https', 'cleartext', 'ats', 'transport'],
  ['root', 'jailbreak', 'rooted', 'jailbroken', 'magisk'],
  ['webview', 'wkwebview', 'javascript', 'javascriptinterface'],
  ['deeplink', 'deep', 'universal', 'applink', 'intent', 'scheme', 'url'],
  ['screenshot', 'screen', 'flag_secure', 'capture', 'recording'],
  ['log', 'logging', 'logcat', 'nslog', 'oslog', 'print'],
  ['crypto', 'cryptography', 'cipher', 'encryption', 'encrypt', 'aes', 'rsa'],
  ['random', 'prng', 'securerandom', 'secrandomcopybyte', 'entropy'],
  ['clipboard', 'pasteboard', 'uipasteboard', 'clipboardmanager'],
  ['backup', 'allowbackup', 'icloud', 'autobackup'],
  ['obfuscation', 'obfuscate', 'r8', 'proguard', 'minify'],
  ['tamper', 'tampering', 'integrity', 'repackag', 'signature', 'attestation', 'playintegrity', 'appattest'],
  ['debug', 'debuggable', 'debugger', 'ptrace'],
  ['secret', 'hardcoded', 'credential', 'apikey', 'token', 'password'],
  ['ipc', 'intent', 'contentprovider', 'broadcast', 'service', 'xpc'],
  ['sharedpreferences', 'userdefaults', 'datastore', 'plist', 'preferences'],
  ['sqlite', 'database', 'room', 'coredata', 'realm'],
  ['oauth', 'oidc', 'openid', 'pkce', 'authorization'],
  ['session', 'cookie', 'jwt', 'token'],
  ['xss', 'cross-site scripting', 'script injection', 'neutralization'],
  ['sqli', 'sql injection', 'sql', 'query', 'parameterized'],
  ['csrf', 'cross-site request forgery', 'samesite'],
  ['ssrf', 'server-side request forgery'],
  ['injection', 'sanitization', 'encoding', 'neutralization', 'escaping'],
  ['upload', 'file', 'multipart', 'path traversal'],
  ['cors', 'origin', 'cross-origin'],
  ['csp', 'content security policy', 'header'],
  ['permission', 'permissions', 'entitlement', 'privacy', 'consent'],
  ['update', 'outdated', 'dependency', 'sbom', 'vulnerable', 'library', 'component'],
  ['access control', 'authorization', 'idor', 'privilege'],
  ['rate limit', 'brute force', 'throttling', 'lockout'],
];
const SYN = new Map();
for (const g of SYNONYMS) {
  const toks = g.flatMap(tokenize);
  for (const t of toks) SYN.set(t, [...new Set([...(SYN.get(t) ?? []), ...toks.filter((x) => x !== t)])]);
}

let BM;
const buildBM = () => {
  const docs = ENTRIES.map((e) => {
    const tf = new Map();
    const addField = (text, w) => {
      for (const t of tokenize(text)) tf.set(t, (tf.get(t) ?? 0) + w);
    };
    addField(e.id, 3);
    addField(e.title, 3);
    addField((e.aka ?? []).join(' '), 3);
    addField((e.terms ?? []).join(' '), 2);
    addField(e.summary, 1);
    addField([e.masvs, e.chapter, ...(e.code ?? [])].filter(Boolean).join(' '), 0.5);
    let len = 0;
    for (const v of tf.values()) len += v;
    return { e, tf, len };
  });
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const avg = docs.reduce((s, d) => s + d.len, 0) / docs.length;
  return { docs, df, avg, N: docs.length };
};

function search(query, { platforms, kinds, all, limit }) {
  BM ??= buildBM();
  const q = query.trim();
  const exact = get(q);
  const qt = new Map();
  for (const t of tokenize(q)) qt.set(t, 1);
  for (const t of [...qt.keys()]) for (const s of SYN.get(t) ?? []) if (!qt.has(s)) qt.set(s, 0.35);
  const primary = [...qt.values()].filter((w) => w === 1).length;
  const k1 = 1.2, b = 0.75;
  const scored = [];
  for (const d of BM.docs) {
    const e = d.e;
    if (!all && (e.status === 'deprecated' || e.kind === 'test-v1')) continue;
    if (kinds && !kinds.has(e.kind)) continue;
    if (!onPlatform(e, platforms)) continue;
    let s = 0;
    let hits = 0;
    for (const [t, w] of qt) {
      const f = d.tf.get(t);
      if (!f) continue;
      if (w === 1) hits++;
      const df = BM.df.get(t);
      const idf = Math.log(1 + (BM.N - df + 0.5) / (df + 0.5));
      s += w * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / BM.avg)));
    }
    if (!s) continue;
    s *= (KIND_PRIOR[e.kind] ?? 1) * (0.6 + 0.4 * (hits / Math.max(1, primary)));
    if (e.status === 'placeholder' || e.status === 'draft') s *= 0.5;
    if (e.kind === 'cwe' && (e.abstraction === 'Pillar' || e.abstraction === 'Class')) s *= 0.8;
    // Desktop-only entries (TCASVS) rank below web ones unless --platform desktop
    // asks for them, and above them when it does.
    if (e.platforms?.length === 1 && e.platforms[0] === 'desktop') s *= platforms?.has('desktop') ? 1.4 : 0.7;
    scored.push({ e, s });
  }
  scored.sort((a, b) => b.s - a.s);
  const out = scored.slice(0, limit);
  if (exact && !out.some((x) => x.e === exact)) out.unshift({ e: exact, s: Infinity });
  return out;
}

// ---------------------------------------------------------------- formatting
const trunc = (s, n) => (!s ? '' : s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);
const DEMO_KIND = { pass: 'secure example', fail: 'vulnerable example', attack: 'attack' };
const tag = (e) =>
  [
    e.kind,
    (e.platforms ?? []).join('+'),
    e.masvs ?? e.chapter ?? e.abstraction,
    e.level ? `L${e.level}` : null,
    DEMO_KIND[e.demo_kind],
    e.status,
  ]
    .filter(Boolean)
    .join(' · ');
const aka = (e) => (e.aka?.length ? ` (${e.aka.join(', ')})` : '');
const line = (e, n = 150) => `${e.id}  [${tag(e)}]  ${e.title ?? ''}${aka(e)}${e.summary ? `\n    ${trunc(e.summary, n)}` : ''}`;
const short = (id) => {
  const e = get(id);
  if (!e) return id;
  const notes = [
    DEMO_KIND[e.demo_kind],
    e.status !== 'deprecated' ? e.status : e.kind === 'cwe' ? `deprecated by MITRE${e.replaced_by?.length ? `; consider ${e.replaced_by.join(', ')}` : ''}` : null,
    e.level ? `L${e.level}` : null,
  ].filter(Boolean);
  return `${e.id} ${e.title ?? ''}${aka(e)}${notes.length ? ` (${notes.join(', ')})` : ''}`;
};
const srcOf = (e) => INDEX.sources[e.src];
/** How a source is pinned: "v2.0.0 (990472d)" for a tag, "master@6ebc1aa" for a branch, "4.14" for CWE. */
const pinLabel = (s) => {
  if (!s.commit) return s.version ?? s.ref ?? '';
  const c = s.commit.slice(0, 7);
  return s.track === 'tag' ? `${s.ref} (${c})` : `${s.ref ?? s.branch}@${c}`;
};
const sourceUrl = (e) => {
  if (e.kind === 'cwe') return `https://cwe.mitre.org/${e.path}`;
  const s = srcOf(e);
  return `https://github.com/${s.repo}/blob/${s.track === 'tag' ? s.ref : s.commit}/${e.path}`;
};
const licenseLine = (e) =>
  e.kind === 'cwe'
    ? `License: CWE™ © The MITRE Corporation, used under the CWE Terms of Use (https://cwe.mitre.org/about/termsofuse.html).`
    : `License: CC BY-SA 4.0, © OWASP ${e.src.toUpperCase()} authors. Attribute and share alike when quoting.`;

// ---------------------------------------------------------------- fetch (with a small disk cache)
const CACHE_DIR = join(process.env.XDG_CACHE_HOME ?? join(homedir() || tmpdir(), '.cache'), 'security-guidance');
const TTL_MS = Number(process.env.SG_CACHE_TTL_HOURS ?? 24) * 3600e3;

async function fetchText(url) {
  const key = join(CACHE_DIR, createHash('sha1').update(url).digest('hex'));
  if (!opt['no-cache']) {
    try {
      if (Date.now() - statSync(key).mtimeMs < TTL_MS) return readFileSync(key, 'utf8');
    } catch {}
  }
  const res = await fetch(url, { headers: { 'user-agent': 'security-guidance-skill' } });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} for ${url}`);
    err.status = res.status;
    throw err;
  }
  const text = await res.text();
  try {
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(key, text);
  } catch {}
  return text;
}

/**
 * The pinned commit by default, so one release of the skill always returns the
 * same text. --live reads the upstream default branch instead and falls back to
 * the pinned commit if the file moved.
 */
async function fetchUpstream(srcKey, path) {
  const s = INDEX.sources[srcKey];
  const refs = opt.live ? [s.branch, s.commit] : [s.commit];
  let last;
  for (const ref of refs.filter(Boolean)) {
    try {
      return { text: await fetchText(`https://raw.githubusercontent.com/${s.repo}/${ref}/${path}`), ref };
    } catch (e) {
      last = e;
      if (e.status !== 404) break;
    }
  }
  throw last;
}

const LANG = { '.kt': 'kotlin', '.java': 'java', '.swift': 'swift', '.m': 'objectivec', '.h': 'c', '.c': 'c', '.js': 'javascript', '.ts': 'typescript', '.py': 'python', '.sh': 'bash', '.yml': 'yaml', '.yaml': 'yaml', '.xml': 'xml', '.json': 'json', '.txt': 'text', '.plist': 'xml', '.r2': 'text', '.smali': 'smali', '.dart': 'dart' };
const MAX_LINES = 160;

// ---------------------------------------------------------------- page cleanup
// Upstream pages are MkDocs sources written for a website. cleanPage makes them
// compact for an agent: admonitions (!!! note) and content tabs (=== "Kotlin")
// become plain Markdown, images, badges, HTML comments and attribute lists are
// dropped, and links to other indexed pages become ids. Code blocks are kept
// byte for byte. get --raw skips it.
let PATH_IDS = null;
const idForPath = (src, path) => {
  PATH_IDS ??= new Map(ENTRIES.filter((x) => x.path).map((x) => [`${x.src}:${x.path}`, x.id]));
  return PATH_IDS.get(`${src}:${path}`);
};
const ID_FILE = /^(MASTG-[A-Z]+-\d{4}|MASWE-\d{4}|MASVS-[A-Z]+-\d)(\.md)?$/;
const BLOCK = /^(!!!|\?\?\?\+?|===)\s*(?:([\w-]+))?\s*(?:"([^"]*)")?\s*$/;
const FENCE = /^\s*(```|~~~)/;

function cleanLink(text, url, e) {
  const label = text.replace(/`/g, '') || url;
  if (url.startsWith('#')) return text;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    const id = (url.match(/mas\.owasp\.org\/.*?\/(MASTG-[A-Z]+-\d{4}|MASWE-\d{4}|MASVS-[A-Z]+-\d)\/?(#.*)?$/) ?? [])[1];
    if (id) return label.includes(id) ? text : `${text} (${id})`;
    return `[${text}](${url})`;
  }
  const rel = url.split('#')[0];
  const resolved = posix.normalize(posix.join(posix.dirname(e.path), rel));
  const id = idForPath(e.src, resolved) ?? (posix.basename(rel).match(ID_FILE) ?? [])[1];
  if (!id) return text; // a page outside the index: the relative path means nothing to the reader
  return label.includes(id) ? text : `${text} (${id})`;
}

function cleanLine(l, e) {
  return l
    .replace(/<!--.*?-->/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, (m, alt) => (alt && !/badge|license|logo/i.test(alt) ? `(image: ${alt})` : ''))
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\{:[^}]*\}|\{\s*(?:\.[\w-]+|#[\w-]+|align=|width=|loading=)[^}]*\}/g, '')
    .replace(/\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g, (m, text, url) => cleanLink(text, url, e));
}

function cleanLines(lines, e) {
  const out = [];
  let fence = null;
  let comment = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (fence) {
      out.push(l);
      if (l.trim().startsWith(fence)) fence = null;
      continue;
    }
    const f = l.match(FENCE);
    if (f) {
      fence = f[1];
      out.push(l);
      continue;
    }
    if (comment) {
      if (l.includes('-->')) comment = false;
      continue;
    }
    if (/<!--/.test(l) && !/-->/.test(l.slice(l.indexOf('<!--')))) {
      comment = true;
      const before = l.slice(0, l.indexOf('<!--'));
      if (before.trim()) out.push(cleanLine(before, e));
      continue;
    }
    const b = l.match(BLOCK);
    if (b) {
      // The block's body is the following run of blank or 4-space-indented lines.
      let j = i + 1;
      while (j < lines.length && (lines[j].trim() === '' || lines[j].startsWith('    ') || lines[j].startsWith('\t'))) j++;
      while (j > i + 1 && lines[j - 1].trim() === '') j--;
      const body = cleanLines(lines.slice(i + 1, j).map((x) => x.replace(/^( {4}|\t)/, '')), e);
      if (b[1] === '===') {
        out.push('', `**${b[3] ?? b[2] ?? ''}**`, '', ...body);
      } else {
        const kind = (b[2] ?? 'note').replace(/^\w/, (c) => c.toUpperCase());
        out.push('', `> **${b[3] ? `${kind}: ${b[3]}` : kind}**`, ...body.map((x) => (x ? `> ${x}` : '>')));
      }
      out.push('');
      i = j - 1;
      continue;
    }
    out.push(cleanLine(l, e));
  }
  return out;
}

function cleanPage(md, e) {
  return cleanLines(md.replace(/\r\n/g, '\n').split('\n'), e)
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

const annotateRefs = (md) =>
  md.replace(/@((?:MASTG-[A-Z]+-\d{4})|(?:MASWE-\d{4})|(?:MASVS-[A-Z]+-\d))/g, (m, id) => {
    const e = get(id);
    return e?.title ? `${id} (${e.title})` : id;
  });

async function expandIncludes(md, e) {
  if (opt['no-code']) return md.replace(/\{\{([^}]+)\}\}/g, (m, inner) => `_[sample files omitted: ${inner.trim()}]_`);
  const baseDir = posix.dirname(e.path);
  const parts = [];
  let last = 0;
  for (const m of md.matchAll(/\{\{([^}]+)\}\}/g)) {
    parts.push(md.slice(last, m.index));
    last = m.index + m[0].length;
    const blocks = [];
    for (const f of m[1].split('#').map((x) => x.trim()).filter(Boolean)) {
      const p = posix.normalize(posix.join(baseDir, f));
      try {
        const { text } = await fetchUpstream(e.src, p);
        const lines = text.replace(/\s+$/, '').split('\n');
        const body = !opt.full && lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), `… (${lines.length - MAX_LINES} more lines; rerun with --full)`].join('\n') : lines.join('\n');
        blocks.push(`**${f}**\n\n\`\`\`${LANG[extname(f)] ?? ''}\n${body}\n\`\`\``);
      } catch (err) {
        blocks.push(`_[could not fetch ${f}: ${err.message}]_`);
      }
    }
    parts.push(blocks.join('\n\n'));
  }
  parts.push(md.slice(last));
  return parts.join('');
}

const header = (e, ref, body = '') => {
  const rel = [];
  const rels = (label, ids) => ids?.length && rel.push(`${label}: ${ids.join(', ')}`);
  rels('MASVS', e.masvs_v2);
  rels('MASWE', e.maswe);
  rels('Best practices', e.best);
  rels('Knowledge', e.knowledge);
  rels('Tests', e.tests);
  rels('Demos', e.demos);
  rels('Test', e.test);
  rels('Prerequisites', e.prerequisites);
  rels('Covered by', e.covered_by);
  rels('CWE', e.cwe);
  rels('CWE (suggested by this project, not by TCASVS)', e.cwe_suggested);
  rels('ASVS', e.asvs);
  rels('TCASVS', e.tcasvs);
  rels('WSTG', e.wstg);
  rels('Parent CWE', e.parents);
  rels('Replaced by (MITRE suggestion)', e.replaced_by);
  const s = srcOf(e);
  const at = e.kind === 'cwe' ? `CWE ${s.version}` : `${s.repo} ${ref === s.commit ? pinLabel(s) : `${ref}, live`}`;
  const size = body ? ` · ~${Math.ceil(body.length / 4)} tokens` : '';
  return [`# ${e.id}: ${e.title ?? ''}${aka(e)}`, `[${tag(e)}]${size}`, ...rel, `Source: ${sourceUrl(e)} (${at})`, licenseLine(e), ''].join('\n');
};

const cweBody = (e) => {
  const d = cweDetails()[e.id] ?? {};
  const out = [e.summary ?? ''];
  if (e.status === 'deprecated' || e.status === 'obsolete') {
    out.push('', `**${e.id} is ${e.status} in CWE ${srcOf(e).version}.** Don't cite it as the weakness for a new finding. ${e.replaced_by?.length ? `MITRE suggests: ${e.replaced_by.map(short).join('; ')}. Pick the one that matches the finding.` : 'Search for a current entry.'}`);
    if (e.asvs?.length) out.push(`ASVS's published mapping still points at it from ${e.asvs.join(', ')}.`);
    if (e.tcasvs?.length) out.push(`TCASVS's published mapping still points at it from ${e.tcasvs.join(', ')}.`);
  }
  if (d.extended) out.push('', d.extended);
  if (d.mitigations?.length) {
    out.push('', '## Potential mitigations');
    for (const m of d.mitigations) out.push(`- **${m.phase || 'General'}${m.strategy ? ` / ${m.strategy}` : ''}**: ${m.text}`);
  }
  if (d.detection?.length) {
    out.push('', '## Detection methods');
    for (const m of d.detection) out.push(`- **${m.method}**: ${m.text}`);
  }
  if (d.examples) out.push('', `_${d.examples} demonstrative code example(s) on the CWE page._`);
  return out.join('\n');
};

// ---------------------------------------------------------------- graph helpers
const uniq = (xs) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const ents = (ids) => (ids ?? []).map(get).filter(Boolean);

/** Mobile: the weaknesses an entry belongs to. */
function weaknessesOf(e) {
  switch (e.kind) {
    case 'weakness': return [e];
    case 'masvs-control': return ents(e.maswe);
    case 'test': return ents(e.maswe);
    case 'demo': return ents(e.test).flatMap(weaknessesOf);
    case 'best-practice': return ents(e.tests).flatMap(weaknessesOf);
    default: return [];
  }
}

/** Web: the CWEs an entry belongs to. */
function cwesOf(e) {
  switch (e.kind) {
    case 'cwe': return [e];
    case 'asvs-requirement':
    case 'tcasvs-requirement':
    case 'wstg-test': return ents(e.cwe);
    case 'asvs-chapter':
    case 'tcasvs-chapter': return ENTRIES.filter((r) => r.kind === e.kind.replace('chapter', 'requirement') && r.chapter === e.chapter).flatMap((r) => ents(r.cwe));
    default: return [];
  }
}
const wstgForChapter = (chapter) => {
  const cats = get(`ASVS-${chapter}`)?.wstg_categories ?? [];
  return ENTRIES.filter((w) => w.kind === 'wstg-test' && cats.includes(w.chapter));
};

// ---------------------------------------------------------------- commands
async function cmdSearch() {
  const query = pos.join(' ');
  if (!query) die(`usage: search "<query>" [--platform ${Object.keys(PLATFORM_MAP).join('|')}] [--mode ${Object.keys(MODES).join('|')}] [--kind k1,k2] [--limit n] [--json]`);
  const res = search(query, { platforms: platformSet(opt.platform), kinds: kindFilter(), all: !!opt.all, limit: Number(opt.limit ?? 8) });
  if (opt.json) {
    console.log(JSON.stringify(res.map(({ e, s }) => ({ score: Number.isFinite(s) ? +s.toFixed(3) : 'exact', ...e })), null, 1));
    return;
  }
  if (!res.length) {
    console.log(`No matches for "${query}". Try fewer or broader words, drop --platform/--kind, or use: list <kind>.`);
    return;
  }
  console.log(res.map(({ e }) => line(e)).join('\n'));
  console.log(`\nNext: get <ID>[,<ID>] to read live content; trace <ID> to map a finding to its fix.`);
}

async function cmdGet() {
  const ids = pos.join(',').split(',').map((s) => s.trim()).filter(Boolean);
  if (!ids.length) die('usage: get <ID>[,<ID>...] [--live] [--raw] [--no-code] [--full]');
  const out = [];
  for (const id of ids) {
    const e = get(id);
    if (!e) {
      out.push(`# ${id}\nNot in this index. Run: search "${id}"${/^(MAS|T?C?ASVS|WSTG|CWE)/i.test(id) ? ` (or use ${OTHER} for ${id})` : ''}`);
      continue;
    }
    if (e.kind === 'asvs-requirement' || e.kind === 'tcasvs-requirement') {
      out.push(`${header(e, srcOf(e).commit)}${e.title}\n\n**${e.id}** (Level ${e.level}): ${e.summary}`);
      continue;
    }
    if (e.kind === 'cwe') {
      out.push(header(e) + cweBody(e));
      continue;
    }
    try {
      const { text, ref } = await fetchUpstream(e.src, e.path);
      let md = text.replace(/^﻿?---\n[\s\S]*?\n---\n/, '').replace(/^# .*\n/, '');
      if (e.kind === 'demo') md = await expandIncludes(md, e);
      else md = md.replace(/\{\{([^}]+)\}\}/g, (m, inner) => `_[include: ${inner.trim()}]_`);
      const body = annotateRefs(opt.raw ? md : cleanPage(md, e)).trim();
      out.push(header(e, ref, body) + body);
    } catch (err) {
      out.push(`${header(e, srcOf(e).commit)}_Could not fetch live content (${err.message}). Index summary:_ ${e.summary ?? ''}`);
    }
  }
  console.log(out.join('\n\n---\n\n'));
}

function cmdTrace() {
  const e = get(pos[0] ?? '');
  if (!e) die(`usage: trace <ID> [--platform p]  (unknown id "${pos[0] ?? ''}")`);
  const plat = platformSet(opt.platform);
  const fmt = (label, list) => (list.length ? `${label}:\n${list.map((x) => `  ${short(x.id)}`).join('\n')}` : `${label}: (none linked upstream)`);
  const blocks = [`Trace for ${short(e.id)}`];
  if (MOBILE) {
    const ws = [...new Map(weaknessesOf(e).map((w) => [w.id, w])).values()];
    if (!ws.length) die(`${e.id} is a ${e.kind}; trace works from a control, weakness, test, best practice or demo. Try related ${e.id}.`);
    for (const w of ws) {
      const tests = ents(w.tests).filter((t) => onPlatform(t, plat) && t.status !== 'deprecated');
      const best = ents(uniq(tests.flatMap((t) => t.best ?? []))).filter((x) => onPlatform(x, plat));
      const demos = ents(uniq(tests.flatMap((t) => t.demos ?? []))).filter((x) => onPlatform(x, plat));
      blocks.push(
        [
          `\n## ${short(w.id)}`,
          fmt('Control (requirement)', ents(w.masvs_v2)),
          `Weakness: ${w.id}: ${w.summary ?? ''}${w.cwe ? ` (${w.cwe.join(', ')})` : ''}`,
          fmt('Test (how to confirm)', tests),
          fmt('Fix (best practice)', best),
          fmt('Reference code (demos)', [...demos.filter((d) => d.demo_kind === 'pass'), ...demos.filter((d) => d.demo_kind !== 'pass')]),
          best.length ? '' : `No best practice linked: use the Mitigations section of get ${w.id}.`,
        ]
          .filter((x) => x !== '')
          .join('\n'),
      );
    }
    blocks.push(`\nNext: get <best-practice>,<demo> for the fix and code; the demo's rule or the test's steps verify it.`);
  } else {
    // Official links first (the CWE mappings of ASVS and TCASVS, CWE references inside WSTG),
    // then the closest matches by search, marked as such.
    const cwes = [...new Map(cwesOf(e).map((c) => [c.id, c])).values()];
    // A mapping can point at a weakness MITRE has since deprecated; show its suggested replacements.
    const replacements = ents(uniq(cwes.filter((c) => c.status === 'deprecated' || c.status === 'obsolete').flatMap((c) => c.replaced_by ?? []))).filter((c) => !cwes.includes(c));
    const topic = (e.kind === 'asvs-requirement' ? e.summary : e.title ?? '').slice(0, 200);
    const near = (kind, n, skip, allow = null) =>
      search(topic, { kinds: new Set([kind]), limit: 60 }).map((x) => x.e).filter((x) => !skip.has(x.id) && (!allow || allow.has(x.id))).slice(0, n);
    const mark = (list, nearList) => [...list.map((x) => `  ${short(x.id)}`), ...nearList.map((x) => `  ${short(x.id)}  ~related by search`)];
    const block = (label, lines) => `${label}:\n${lines.length ? lines.join('\n') : '  (none found)'}`;
    if (e.kind === 'tcasvs-requirement' || e.kind === 'tcasvs-chapter') {
      // TCASVS maps its requirements to CWE, but it has no testing guide and no ASVS mapping:
      // the ASVS lines are search suggestions.
      const reqs = e.kind === 'tcasvs-requirement' ? [e] : ENTRIES.filter((r) => r.kind === 'tcasvs-requirement' && r.chapter === e.chapter).slice(0, 8);
      const picked = ents(uniq(reqs.flatMap((r) => r.cwe_suggested ?? [])));
      const usable = cwes.filter((c) => c.status !== 'deprecated' && c.status !== 'obsolete');
      const dropped = reqs.filter((r) => r.cwe_dropped).map((r) => `  (TCASVS maps ${r.id} to ${r.cwe_dropped.join(', ')}, a CWE category and not a weakness: ${r.cwe_suggested ? "don't cite it" : 'cite the requirement without a CWE'})`);
      const cweNear = usable.length || picked.length || dropped.length ? [] : near('cwe', 3, new Set(cwes.map((c) => c.id)));
      const fixes = [...usable, ...picked, ...cweNear].slice(0, 3).map((c) => c.id);
      const asvsNear = near('asvs-requirement', 2, new Set());
      blocks.push(
        block('Requirement (TCASVS)', mark(reqs, [])),
        block('Weakness (CWE)', [...mark(cwes.slice(0, 8), cweNear), ...picked.map((x) => `  ${short(x.id)}  ~suggested by this project`), ...dropped]),
        block('Web/UI layer (ASVS)', mark([], asvsNear)),
        `Test: TCASVS has no testing guide; its requirement text is the acceptance criterion. For local storage, crypto, IPC and integrity, the closest test procedures are MASTG tests in ${OTHER} (search "<topic>" --platform desktop).`,
        `Fix: ${fixes.length ? `get ${fixes.join(',')} for MITRE's potential mitigations; ` : ''}the TCASVS requirement text is the acceptance criterion.`,
        `Unmarked CWE links are TCASVS's published mapping. Lines marked "~" are suggestions: check them.`,
      );
      return console.log(blocks.join('\n'));
    }
    const reqs =
      e.kind === 'asvs-requirement' ? [e]
      : e.kind === 'asvs-chapter' ? ENTRIES.filter((r) => r.kind === 'asvs-requirement' && r.chapter === e.chapter && r.cwe).slice(0, 8)
      : ents(uniq(cwes.flatMap((c) => c.asvs ?? []))).slice(0, 8);
    const reqNear = reqs.length >= 3 ? [] : near('asvs-requirement', 3 - reqs.length, new Set(reqs.map((r) => r.id)));
    const cweNear = cwes.length ? [] : near('cwe', 3, new Set());
    const desk = ents(uniq(cwes.flatMap((c) => c.tcasvs ?? []))).slice(0, 8);
    const wstg = new Map();
    if (e.kind === 'wstg-test') wstg.set(e.id, e);
    for (const c of cwes) for (const w of ents(c.wstg)) wstg.set(w.id, w);
    // For a requirement, keep suggestions inside the WSTG categories mapped to its chapter.
    const allow = e.kind === 'asvs-requirement' ? new Set(wstgForChapter(e.chapter).map((w) => w.id)) : null;
    const wstgNear = near('wstg-test', Math.max(0, 4 - wstg.size), new Set(wstg.keys()), allow?.size ? allow : null);
    const fixFrom = [...cwes.filter((c) => c.status !== 'deprecated' && c.status !== 'obsolete'), ...replacements, ...cweNear].slice(0, 3).map((c) => c.id);
    blocks.push(
      block('Requirement (ASVS)', mark(reqs, reqNear)),
      ...(plat?.has('desktop') ? [block('Desktop requirement (TCASVS)', mark(desk, desk.length >= 3 ? [] : near('tcasvs-requirement', 3 - desk.length, new Set(desk.map((r) => r.id)))))] : []),
      block('Weakness (CWE)', [...mark(cwes.slice(0, 8), cweNear), ...replacements.map((x) => `  ${short(x.id)}  ~replacement suggested by MITRE for a deprecated entry`)]),
      block('Test (WSTG)', mark([...wstg.values()].slice(0, 8), wstgNear)),
      `Fix: ${fixFrom.length ? `get ${fixFrom.join(',')} for MITRE's potential mitigations; ` : ''}the ASVS requirement text is the acceptance criterion and the WSTG test is how to verify it.`,
      `Unmarked links are upstream mappings (ASVS's last CWE mapping, TCASVS's CWE mapping, CWE ids cited in WSTG). "~related by search" ones are suggestions: check them.`,
    );
  }
  console.log(blocks.join('\n'));
}

function cmdRelated() {
  const e = get(pos[0] ?? '');
  if (!e) die(`usage: related <ID>  (unknown id "${pos[0] ?? ''}")`);
  const plat = platformSet(opt.platform);
  const show = (label, ids) => {
    const list = (ids ?? []).filter((id) => !plat || onPlatform(get(id) ?? {}, plat));
    if (list.length) console.log(`${label}:\n${list.map((id) => `  ${short(id)}`).join('\n')}`);
  };
  console.log(line(e, 400) + '\n');
  if (e.kind === 'asvs-chapter' || e.kind === 'tcasvs-chapter') {
    const reqKind = e.kind.replace('chapter', 'requirement');
    const reqs = ENTRIES.filter((x) => x.kind === reqKind && x.chapter === e.chapter && (!opt.level || x.level <= Number(opt.level)));
    console.log(reqs.map((r) => `  ${r.id} L${r.level}  ${trunc(r.summary, 140)}`).join('\n'));
    if (e.kind === 'asvs-chapter') show('\nWSTG tests (curated chapter map)', wstgForChapter(e.chapter).map((w) => w.id));
    return;
  }
  show('MASVS controls', e.masvs_v2);
  show('Weaknesses (MASWE)', e.maswe);
  show('Tests', e.tests);
  show('Best practices', e.best);
  show('Knowledge', e.knowledge);
  show('Demos (code samples)', e.demos);
  show('Test', e.test);
  show('Prerequisites', e.prerequisites);
  show('Covered by', e.covered_by);
  show('ASVS requirements', e.asvs);
  show('TCASVS requirements', e.tcasvs);
  show('WSTG tests', e.wstg);
  show('Parent CWE', e.parents);
  if (e.kind === 'asvs-requirement') show('WSTG tests (curated chapter map)', wstgForChapter(e.chapter).map((w) => w.id).slice(0, 8));
  if (e.kind === 'weakness' || e.kind === 'masvs-control') {
    const ws = e.kind === 'masvs-control' ? ents(e.maswe) : [e];
    const tests = ws.flatMap((w) => ents(w.tests));
    if (e.kind === 'masvs-control') show('Tests (via weaknesses)', uniq(tests.map((t) => t.id)));
    show('Best practices (via tests)', uniq(tests.flatMap((t) => t.best ?? [])));
    show('Demos (via tests)', uniq(tests.flatMap((t) => t.demos ?? [])));
  }
  if (e.cwe) show('CWE', e.cwe.filter((c) => get(c)));
  show('CWE (suggested by this project, not by TCASVS)', e.cwe_suggested);
  if (e.cwe && MOBILE) console.log(`CWE: ${e.cwe.join(', ')}`);
}

function mobileChecklist(platformKey) {
  const plat = platformSet(platformKey);
  const profile = opt.profile ? String(opt.profile).toUpperCase() : null;
  const controls = ENTRIES.filter((e) => e.kind === 'masvs-control' && (!opt.control || e.id.startsWith(String(opt.control).toUpperCase())));
  const lines = [`# MASVS checklist: ${platformKey}${profile ? ` (profile ${profile})` : ''}`];
  if (platformKey === 'macos') lines.push(`> macOS: MASTG has no macOS chapter. These are the iOS items; most map 1:1 (Keychain, ATS, CryptoKit, LocalAuthentication). Skip iOS-only ones and add hardened runtime, sandbox entitlements, notarization and XPC checks. For desktop requirement ids, run \`checklist desktop\` in ${OTHER} (OWASP TCASVS).`);
  if (platformKey === 'desktop') {
    lines.push(`> Desktop: the requirement source is OWASP TCASVS (Thick Client ASVS): run \`checklist desktop\` in ${OTHER}. These MASVS controls are the fallback skeleton, mapped to desktop mechanisms (OS keychain/DPAPI/libsecret, code signing, IPC), for borrowing MASTG test procedures, which TCASVS lacks.\n`);
    lines.push(...controls.map((c) => `- ${c.id}: ${c.title}`));
    return lines.join('\n');
  }
  for (const c of controls) {
    lines.push(`\n## ${c.id}: ${c.title}`);
    const ws = ents(c.maswe).filter((w) => w.status !== 'deprecated' && onPlatform(w, plat) && (!profile || (w.profiles ?? []).includes(profile)));
    if (!ws.length) lines.push('  (no MASWE weaknesses mapped for this filter)');
    for (const w of ws) {
      lines.push(`- ${w.id} ${w.title}${w.profiles ? ` [${w.profiles.join(',')}]` : ''}`);
      for (const t of ents(w.tests).filter((t) => onPlatform(t, plat) && t.status !== 'deprecated')) {
        lines.push(`    - ${t.id} (${t.platforms.join('+')}${t.type ? `, ${t.type.join('/')}` : ''}) ${t.title}${t.status ? ` (${t.status})` : ''}`);
      }
    }
  }
  lines.push('\nNext: get <MASWE or TEST id> for detail; trace <id> to map a finding to its fix.');
  return lines.join('\n');
}

const DESKTOP_ASVS = ['V1', 'V3', 'V5', 'V6', 'V7', 'V8', 'V10', 'V11', 'V12', 'V13', 'V14', 'V15', 'V16'];
function asvsChecklist(title, chapters) {
  const level = Number(opt.level ?? 2);
  const lines = [`# ${title} (ASVS ${INDEX.sources.asvs.version ?? ''}, level <= ${level})`];
  const want = opt.chapter ? String(opt.chapter).toUpperCase().replace(/^ASVS-/, '') : null;
  for (const ch of ENTRIES.filter((e) => e.kind === 'asvs-chapter' && (!chapters || chapters.includes(e.chapter)))) {
    if (want && ch.chapter !== want) continue;
    const reqs = ENTRIES.filter((e) => e.kind === 'asvs-requirement' && e.chapter === ch.chapter && e.level <= level);
    if (!want) {
      lines.push(`- ASVS-${ch.chapter} ${ch.title}: ${reqs.length} requirements · WSTG: ${(ch.wstg_categories ?? []).join(', ')}`);
      continue;
    }
    lines.push(`\n## ASVS-${ch.chapter} ${ch.title}`);
    let section = '';
    for (const r of reqs) {
      if (r.title !== section) lines.push(`\n### ${(section = r.title)}`);
      lines.push(`- ${r.id} L${r.level}${r.cwe ? ` [${r.cwe.join(',')}]` : ''}: ${r.summary}`);
    }
    lines.push(`\nWSTG tests for this chapter: ${wstgForChapter(ch.chapter).map((w) => w.id).join(', ')}`);
  }
  if (!want) lines.push('\nNext: checklist <platform> --chapter V<n> for requirements, with CWE ids and WSTG tests.');
  return lines.join('\n');
}

function tcasvsChecklist(want) {
  const level = Number(opt.level ?? 2);
  const s = INDEX.sources.tcasvs ?? {};
  const lines = [`# Desktop checklist: OWASP TCASVS ${s.ref ?? ''} (level <= ${level})`];
  for (const ch of ENTRIES.filter((e) => e.kind === 'tcasvs-chapter')) {
    if (want && ch.chapter !== want) continue;
    const reqs = ENTRIES.filter((e) => e.kind === 'tcasvs-requirement' && e.chapter === ch.chapter && e.level <= level);
    if (!want) {
      lines.push(`- ${ch.id} ${ch.title}: ${reqs.length} requirements`);
      continue;
    }
    lines.push(`\n## ${ch.id} ${ch.title}`);
    let section = '';
    for (const r of reqs) {
      if (r.title !== section) lines.push(`\n### ${(section = r.title)}`);
      lines.push(`- ${r.id} L${r.level}${r.cwe ? ` [${r.cwe.join(',')}]` : ''}: ${r.summary}`);
    }
  }
  return lines.join('\n');
}

function cmdChecklist() {
  const p = String(pos[0] ?? '').toLowerCase();
  if (!p) die(`usage: checklist <${Object.keys(PLATFORM_MAP).join('|')}> ${MOBILE ? '[--profile L1|L2|R|P] [--control MASVS-STORAGE]' : '[--chapter V6|TCASVS-V3] [--level 1|2|3]'}`);
  platformSet(p);
  if (MOBILE) return console.log(mobileChecklist(p));
  if (p === 'desktop') {
    const ch = opt.chapter ? String(opt.chapter).toUpperCase() : null;
    if (ch?.startsWith('TCASVS-')) return console.log(tcasvsChecklist(ch.replace(/^TCASVS-/, '')));
    if (!ch) {
      console.log(`> Desktop (Windows, macOS, Linux; native, Electron, Tauri, Qt, .NET, JVM). Requirements come from OWASP TCASVS for the client itself, and from ASVS for its UI/web layer and backend. TCASVS has no testing guide: for test procedures, run \`checklist desktop\` in ${OTHER} (MASVS controls mapped to desktop, fallback).\n`);
      console.log(tcasvsChecklist(null));
      console.log('');
    }
    console.log(asvsChecklist('UI/web layer and backend', DESKTOP_ASVS));
    if (!ch) console.log('Next: checklist desktop --chapter TCASVS-V<n> for client requirements, or --chapter V<n> for an ASVS chapter.');
    return;
  }
  console.log(asvsChecklist('Web checklist', null));
}

function cmdList() {
  const kind = KIND_ALIASES[String(pos[0] ?? '').toLowerCase()];
  if (!kind || !KINDS_PRESENT.has(kind)) die(`usage: list <kind> [--platform p]. Kinds: ${[...KINDS_PRESENT].join(', ')}`);
  const plat = platformSet(opt.platform);
  const rows = ENTRIES.filter((e) => e.kind === kind && onPlatform(e, plat) && (opt.all || e.status !== 'deprecated'));
  console.log(rows.map((e) => `${e.id}  [${tag(e)}]  ${e.title ?? trunc(e.summary, 100)}`).join('\n'));
  console.log(`\n${rows.length} ${kind} entries`);
}

async function cmdInfo() {
  console.log(`Profile: ${PROFILE} · index: ${join(DATA, 'index.json')}`);
  console.log(`Upstream: ${Object.entries(INDEX.sources).map(([k, s]) => `${k.toUpperCase()} ${pinLabel(s)}`).join(' · ')}`);
  for (const [k, s] of Object.entries(INDEX.sources)) {
    const pin = s.commit ? `${s.repo} ${pinLabel(s)}` : `${s.repo} ${s.version ?? ''}`;
    const notes = [
      s.track && `tracks ${s.track}`,
      s.latest_tag && s.latest_tag !== s.ref && `newest release ${s.latest_tag} when built`,
      s.version && s.commit && `version ${s.version}`,
      s.schema && `XML schema ${s.schema}`,
      s.track === 'version' && (s.sha256 ? `sha256 ${s.sha256.slice(0, 12)}… verified at build` : 'NO sha256: unverified download'),
    ].filter(Boolean);
    console.log(`  ${k.padEnd(6)} ${pin} (${s.committed ?? '?'})${notes.length ? `, ${notes.join(', ')}` : ''}`);
  }
  console.log(`  counts: ${Object.entries(INDEX.counts).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  if (!opt.check) return;
  const gh = (path) => fetch(`https://api.github.com/repos/${path}`, { headers: { 'user-agent': 'security-guidance-skill' } }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  for (const [k, s] of Object.entries(INDEX.sources)) {
    if (!s.commit) continue;
    try {
      if (s.track === 'tag') {
        const tags = (await gh(`${s.repo}/tags?per_page=100`)).map((t) => t.name).filter((t) => /^v?\d+(\.\d+)*(_release)?$/.test(t));
        const newest = tags.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
        console.log(`  ${k}: newest release ${newest ?? '?'} ${newest === s.ref ? '(pin is current)' : `(pinned to ${s.ref}; a newer release exists)`}`);
      } else {
        const head = (await gh(`${s.repo}/commits/${s.branch}`)).sha;
        console.log(`  ${k}: upstream ${s.branch} is ${head.slice(0, 7)} ${head === s.commit ? '(pin is current)' : '(pin is behind; get --live reads the newest text, new ids may be missing)'}`);
      }
    } catch (e) {
      console.log(`  ${k}: could not check upstream (${e.message})`);
    }
  }
}

/** Normalize a page the way get does (stdin to stdout). With an id, links resolve relative to that page. */
async function cmdClean() {
  const e = pos[0] ? get(pos[0]) : null;
  if (pos[0] && !e) die(`${pos[0]} is not in this index`);
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  console.log(cleanPage(Buffer.concat(chunks).toString('utf8'), e ?? { src: '', path: '' }).trim());
}

const COMMANDS = { search: cmdSearch, get: cmdGet, trace: cmdTrace, related: cmdRelated, checklist: cmdChecklist, list: cmdList, info: cmdInfo, clean: cmdClean };
if (!COMMANDS[cmd]) {
  console.log(`usage: sg.mjs <command>   (profile: ${PROFILE})
  search "<query>" [--platform p] [--mode ${Object.keys(MODES).join('|')}] [--kind k1,k2] [--limit n] [--json] [--all]
  get <ID>[,<ID>...] [--live] [--raw] [--no-code] [--full]
  trace <ID> [--platform p]
  related <ID> [--platform p] [--level n]
  checklist <${Object.keys(PLATFORM_MAP).join('|')}> ${MOBILE ? '[--profile L1|L2|R|P] [--control MASVS-X]' : '[--chapter Vn|TCASVS-Vn] [--level 1|2|3]'}
  list <kind> [--platform p]
  info [--check]
  clean [<ID>] < page.md`);
  process.exit(cmd ? 1 : 0);
}
await COMMANDS[cmd]();
