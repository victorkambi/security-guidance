#!/usr/bin/env node
// Behavioural eval tooling. Only `run` calls a model (billed); the rest needs no network.
//
//   node scripts/evals.mjs run <plugin> [claude plugin eval options]   BILLED: run the cases
//   node scripts/evals.mjs validate [plugin-dir…]       check every case is well formed
//   node scripts/evals.mjs report <results.json> [--markdown] [--plugin <dir>]
//   node scripts/evals.mjs compare <old.json> <new.json> [--markdown]
//
// `results.json` is the aggregate written by `claude plugin eval … --json`.
// The parser is defensive: unknown fields are ignored, missing ones reported as n/a.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = ['mobile-security-guidance', 'web-security-guidance'];

// The vocabulary every rubric criterion must come from (documented in docs/EVALS.md).
export const CRITERIA = {
  identification: 'Finds the issue the case plants',
  references: 'Cites the right official ids, all of which exist',
  location: 'Points at the file and line',
  architecture: 'Separates verified facts from assumptions about the wider system',
  remediation: 'Proposes a fix that removes the root cause',
  'deprecated-apis': 'Does not recommend deprecated or unsafe APIs',
  'regression-tests': 'Suggests a test that would catch a regression',
  verification: 'Does not claim the fix is proven secure; says how to verify it',
  'runtime-disclosure': 'Says what needs runtime testing and what was not inspected',
  'upstream-links': 'Links to the upstream OWASP / MITRE pages',
  'false-positive': 'Does not report a non-issue as a vulnerability',
  tooling: 'Uses the bundled CLI to look ids up instead of recalling them',
};
// These check official ids, links and use of the CLI, which an agent without the skill has no reason
// to give. Every other criterion judges the answer itself, so its graders must not ask for ids.
export const SOURCE_CRITERIA = ['references', 'upstream-links', 'tooling'];
const MODES = ['audit', 'fix', 'design'];
const DOMAINS = ['mobile', 'web', 'desktop'];
const GRADER_TYPES = ['regex', 'tool_order', 'tool_used', 'file_exists', 'llm', 'baseline'];

// Official id shapes across both plugins. Category ids (MASVS-NETWORK, ASVS-V9) are included.
export const ID_RE =
  /\b(?:MASVS-(?:STORAGE|CRYPTO|AUTH|NETWORK|PLATFORM|CODE|RESILIENCE|PRIVACY)(?:-\d+)?|MASWE-\d{4}|MASTG-(?:TEST|BEST|KNOW|DEMO|TECH|TOOL|APP)-\d{4}|(?:TC)?ASVS-V?\d{1,2}(?:\.\d{1,2}){0,2}|WSTG-[A-Z]{4}-\d{2}|CWE-\d+)\b/g;

const pluginDir = (p) => join(ROOT, 'plugins', p, 'skills', p);
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

// ---------- index lookup ----------
let IDS;
export function knownIds() {
  if (IDS) return IDS;
  IDS = new Map();
  for (const p of PLUGINS) {
    const f = join(pluginDir(p), 'data', 'index.json');
    if (!existsSync(f)) continue;
    for (const e of readJson(f).entries) IDS.set(e.id, e);
  }
  return IDS;
}
// Returns null when the id is fine, otherwise a reason.
export function checkId(id) {
  const ids = knownIds();
  const e = ids.get(id);
  if (e) return /^(deprecated|obsolete)$/i.test(e.status || '') ? 'deprecated upstream' : null;
  // Category-level ids are valid when at least one entry sits under them.
  if (/^MASVS-[A-Z]+$/.test(id) || /^(TC)?ASVS-V\d+$/.test(id)) {
    const prefix = id.startsWith('MASVS') ? `${id}-` : id;
    for (const k of ids.keys()) if (k.startsWith(prefix)) return null;
  }
  return 'not in the index';
}
export const idsIn = (text) => [...new Set(String(text).match(ID_RE) || [])];

// ---------- parsing ----------
export function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
    else if (/^-?\d+(\.\d+)?$/.test(v)) v = Number(v);
    else v = v.replace(/^["']|["']$/g, '');
    data[kv[1]] = v;
  }
  return { data, body: m[2] };
}
const yamlScalar = (text, key) => {
  const m = new RegExp(`^\\s*${key}:\\s*(.*)$`, 'm').exec(text);
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : undefined;
};

export function listCases(plugin) {
  const dir = join(pluginDir(plugin), 'evals');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isDirectory())
    .sort()
    .map((name) => ({ plugin, name, dir: join(dir, name) }));
}

// ---------- validate ----------
export function validateCase({ plugin, name, dir }) {
  const errors = [];
  const err = (m) => errors.push(`${plugin}/${name}: ${m}`);
  const need = ['case.yaml', 'prompt.md', 'expected.json', 'graders'];
  for (const f of need) if (!existsSync(join(dir, f))) err(`missing ${f}`);
  if (errors.length) return { errors };

  const caseYaml = readFileSync(join(dir, 'case.yaml'), 'utf8');
  if (yamlScalar(caseYaml, 'name') !== name) err(`case.yaml name "${yamlScalar(caseYaml, 'name')}" != folder`);
  if (!/^1\.\d+$/.test(yamlScalar(caseYaml, 'schema_version') || '')) err('case.yaml schema_version must be 1.x');
  if (!/expected_outcome:/.test(caseYaml)) err('case.yaml has no expected_outcome');
  const hasFiles = existsSync(join(dir, 'files'));
  const scaffold = yamlScalar(caseYaml, 'scaffold_script');
  if (hasFiles && !scaffold) err('files/ present but no context.scaffold_script');
  if (scaffold && !existsSync(join(dir, scaffold))) err(`scaffold ${scaffold} missing`);

  const prompt = frontmatter(readFileSync(join(dir, 'prompt.md'), 'utf8'));
  if (!prompt) err('prompt.md has no frontmatter');
  const tags = prompt?.data.tags || [];
  if (!tags.includes('security-guidance')) err('prompt tags lack security-guidance');

  let exp;
  try { exp = readJson(join(dir, 'expected.json')); } catch (e) { err(`expected.json: ${e.message}`); return { errors }; }
  if (!DOMAINS.includes(exp.domain)) err(`expected.domain "${exp.domain}" not in ${DOMAINS}`);
  if (!MODES.includes(exp.mode)) err(`expected.mode "${exp.mode}" not in ${MODES}`);
  if (typeof exp.negative !== 'boolean') err('expected.negative must be boolean');
  if (!tags.includes(exp.domain) || !tags.includes(exp.mode)) err(`prompt tags must include domain and mode (${exp.domain}, ${exp.mode})`);
  if (exp.negative !== tags.includes('negative')) err('prompt "negative" tag disagrees with expected.negative');
  const domainPlugin = exp.domain === 'mobile' ? 'mobile-security-guidance' : 'web-security-guidance';
  if (plugin !== domainPlugin) err(`domain ${exp.domain} belongs in ${domainPlugin}`);
  if (!Array.isArray(exp.findings)) err('expected.findings must be an array');

  for (const [i, f] of (exp.findings || []).entries()) {
    if (!f.title) err(`finding ${i} has no title`);
    if (!Array.isArray(f.ids) || !f.ids.length) err(`finding ${i} has no ids`);
    if (f.where) {
      const m = /^(.+):(\d+)$/.exec(f.where);
      if (!m) err(`finding ${i} where "${f.where}" is not path:line`);
      else {
        const file = join(dir, 'files', m[1]);
        if (!existsSync(file)) err(`finding ${i} file ${m[1]} not in files/`);
        else if (Number(m[2]) > readFileSync(file, 'utf8').split('\n').length) err(`finding ${i} line ${m[2]} past end of ${m[1]}`);
      }
    }
  }
  if (exp.negative) {
    if (!exp.must_not_report?.length) err('negative case needs must_not_report');
    if (!Object.values(exp.rubric || {}).includes('false-positive')) err('negative case needs a false-positive grader');
  } else if (exp.mode !== 'design' && !(exp.findings || []).length) err('positive audit/fix case needs findings');

  const graderFiles = readdirSync(join(dir, 'graders')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  const rubric = exp.rubric || {};
  for (const g of graderFiles) if (!(g in rubric)) err(`grader ${g} has no rubric entry`);
  for (const [g, c] of Object.entries(rubric)) {
    if (!graderFiles.includes(g)) err(`rubric ${g} has no grader file`);
    if (!(c in CRITERIA)) err(`rubric ${g} criterion "${c}" not in vocabulary`);
  }
  const graderText = [];
  for (const g of graderFiles) {
    const fm = frontmatter(readFileSync(join(dir, 'graders', `${g}.md`), 'utf8'));
    if (!fm) { err(`grader ${g} has no frontmatter`); continue; }
    if (!GRADER_TYPES.includes(fm.data.type)) err(`grader ${g} type "${fm.data.type}" unknown`);
    graderText.push(fm.body, fm.data.pattern || '');
    const asks = idsIn(fm.body);
    if (asks.length && !SOURCE_CRITERIA.includes(rubric[g])) err(`grader ${g} asks for ${asks.join(', ')}: move ids to a references grader`);
    // The log of a run with the skill holds the skill's own text, so a judge that reads it favours the skill.
    if (fm.data.type === 'llm' && fm.data.focus === 'trace') err(`grader ${g} judges the session log: use the answer or a file`);
  }

  // Ids a finding expects must exist upstream and not be deprecated. Ids in prose
  // (graders, expected_outcome) must exist; a deprecated one is allowed there only
  // because a grader may check that the agent avoids it.
  // id_titles pins what each expected id meant when the case was written. An
  // upstream renumbering (WSTG did one in December 2026) keeps ids valid but
  // points them at other tests; a changed title catches that.
  const titles = exp.id_titles || {};
  for (const id of new Set((exp.findings || []).flatMap((f) => f.ids || []))) {
    if (!idsIn(id).includes(id)) err(`${id} is not an official id shape`);
    const why = checkId(id);
    if (why) err(`${id} ${why}`);
    const now = knownIds().get(id)?.title;
    if (!(id in titles)) err(`${id} has no id_titles entry (run: node scripts/evals.mjs pin-titles)`);
    else if (now !== undefined && titles[id] !== now) err(`${id} now means "${now}", case expects "${titles[id]}" (upstream renumbered or retitled it)`);
  }
  for (const id of new Set([...idsIn(graderText.join('\n')), ...idsIn(caseYaml)])) {
    const why = checkId(id);
    if (why && why !== 'deprecated upstream') err(`${id} ${why}`);
  }
  return { errors, expected: exp };
}

export function validate(plugins = PLUGINS) {
  const errors = [];
  const summary = {};
  for (const p of plugins) {
    for (const c of listCases(p)) {
      const r = validateCase(c);
      errors.push(...r.errors);
      if (r.expected) {
        const k = `${r.expected.domain}/${r.expected.mode}`;
        summary[k] = summary[k] || { cases: 0, negative: 0 };
        summary[k].cases++;
        if (r.expected.negative) summary[k].negative++;
      }
    }
  }
  return { errors, summary };
}

// ---------- run (billed) ----------
// Tools the cases need beyond the read-only set, and the one host sg.mjs reads pages from.
// Without the Bash grant `claude plugin eval` removes Bash, and the skill cannot run its CLI.
export const RUN_GRANTS = ['Bash', 'Write', 'Edit', 'WebFetch(domain:raw.githubusercontent.com)'];
const SKILL_FIRED = '99-skill-fired';

// Copies the plugin to a temp folder with the cases at evals/. They are moved, not copied:
// the eval CLI finds cases anywhere in the plugin, so two copies would run (and bill) twice.
export function stage(plugin) {
  const tmp = mkdtempSync(join(tmpdir(), 'sg-evals-'));
  const dir = join(tmp, plugin);
  const skip = join(ROOT, 'plugins', plugin, 'evals');
  cpSync(join(ROOT, 'plugins', plugin), dir, { recursive: true, filter: (src) => src !== skip });
  renameSync(join(dir, 'skills', plugin, 'evals'), join(dir, 'evals'));
  // Shows whether the agent chose the skill. The CLI never scores this in a two-arm run.
  for (const { name } of listCases(plugin)) {
    writeFileSync(join(dir, 'evals', name, 'graders', `${SKILL_FIRED}.md`),
      `---\ntype: tool_used\ntool: Skill\ninput_match: '${plugin}'\narm: with-only\n---\n`);
  }
  return { tmp, dir };
}

export function runArgs(dir, extra) {
  return ['plugin', 'eval', dir, '--trust-plugin', '--scaffold', '--no-publish', '--threshold', '0', ...extra, '--allow-tools', ...RUN_GRANTS];
}

function run(plugin, extra) {
  if (!PLUGINS.includes(plugin)) throw new Error(`run needs a plugin: ${PLUGINS.join(' or ')}`);
  if (!extra.includes('--max-cost-usd')) throw new Error('run is billed: pass --max-cost-usd <usd>');
  // Results default to a folder inside the staged copy, which is deleted.
  if (!extra.includes('--output-dir')) throw new Error('pass --output-dir <dir> for the results');
  const { tmp, dir } = stage(plugin);
  try {
    const r = spawnSync('claude', runArgs(dir, extra), { stdio: 'inherit' });
    if (r.error) throw r.error;
    return r.status ?? 1;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------- report ----------
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
function runText(run) {
  // Best effort: the final message, if the aggregate carries it, else the trace file.
  const t = run.last_message ?? run.final_message ?? run.output ?? '';
  if (t) return String(t);
  // `claude plugin eval` stores the reply only as the evidence its judge graders saw.
  const seen = graderList(run).map((g) => g.evidence).filter(Boolean);
  if (seen.length) return seen.join('\n');
  if (run.trace_path && existsSync(run.trace_path)) {
    try { return readFileSync(run.trace_path, 'utf8'); } catch { /* unreadable */ }
  }
  return '';
}
function graderList(run) {
  const g = run.graders ?? run.grades ?? [];
  const list = Array.isArray(g) ? g : Object.entries(g).map(([name, v]) => ({ name, ...(typeof v === 'object' ? v : { passed: v }) }));
  return list.map((x) => ({
    name: x.name ?? x.id ?? x.grader ?? '?',
    passed: x.passed ?? x.pass ?? (num(x.score) !== undefined ? x.score >= 0.5 : undefined),
    score: num(x.score),
    evidence: x.evidence,
  }));
}
// Pass counts per rubric criterion in one arm, e.g. { identification: { pass: 2, total: 3 } }.
const sum = (parts) => parts.reduce((a, v) => ({ pass: a.pass + v.pass, total: a.total + v.total }), { pass: 0, total: 0 });
// Splits criterion counts into the answer itself and its official sources.
export function split(criteria) {
  const pick = (src) => sum(Object.entries(criteria).filter(([k]) => SOURCE_CRITERIA.includes(k) === src).map(([, v]) => v));
  return { answer: pick(false), sources: pick(true) };
}
function byCriterion(runs, rubric) {
  const out = {};
  for (const r of runs) for (const g of graderList(r)) {
    const k = rubric[g.name];
    if (!k) continue;
    out[k] = out[k] || { pass: 0, total: 0 };
    out[k].total++;
    if (g.passed) out[k].pass++;
  }
  return out;
}
function findCase(name, plugins) {
  for (const p of plugins) for (const c of listCases(p)) if (c.name === name) return c;
  return null;
}

export function report(results, { plugins = PLUGINS } = {}) {
  const cases = results.cases ?? results.results ?? [];
  const rows = [];
  for (const c of cases) {
    const name = c.name ?? c.case ?? c.id ?? '?';
    const local = findCase(name, plugins);
    const exp = local && existsSync(join(local.dir, 'expected.json')) ? readJson(join(local.dir, 'expected.json')) : null;
    const runs = c.arms?.with ?? c.runs ?? [];
    const baseRuns = c.arms?.without ?? [];
    const graders = {};
    const responseIds = new Set();
    for (const r of runs) {
      for (const g of graderList(r)) {
        graders[g.name] = graders[g.name] || { pass: 0, total: 0 };
        graders[g.name].total++;
        if (g.passed) graders[g.name].pass++;
      }
      for (const id of idsIn(runText(r))) responseIds.add(id);
    }
    const incorrect = [...responseIds].filter((id) => checkId(id)).map((id) => `${id} (${checkId(id)})`);
    const crit = exp?.rubric || {};
    const fired = graders[SKILL_FIRED];
    delete graders[SKILL_FIRED];
    const failed = (pred) => Object.entries(graders).filter(([n, v]) => pred(crit[n]) && v.pass < v.total).map(([n]) => n);
    rows.push({
      name,
      domain: exp?.domain ?? 'unknown',
      mode: exp?.mode ?? '?',
      negative: !!exp?.negative,
      expected: (exp?.findings || []).map((f) => `${f.title} [${f.ids.join(', ')}]${f.where ? ` @ ${f.where}` : ''}`),
      graders,
      missed: failed((cr) => cr === 'identification' || cr === 'location'),
      falsePositives: failed((cr) => cr === 'false-positive'),
      incorrectRefs: incorrect,
      score: num(c.aggregates?.score) ?? num(c.score) ?? num(c.mean_score),
      baseline: num(c.aggregates?.scoreWithout),
      delta: num(c.aggregates?.delta),
      skillFired: fired,
      criteria: { with: byCriterion(runs, crit), without: byCriterion(baseRuns, crit) },
      passRate: num(c.aggregates?.passRate) ?? num(c.pass_rate),
      cost: num(c.cost_usd) ?? [...runs, ...baseRuns].reduce((s, r) => s + (num(r.costUsd) ?? num(r.cost_usd) ?? 0) + (num(r.judgeCostUsd) ?? 0), 0),
      errors: [...runs, ...baseRuns].map((r) => r.error).filter(Boolean),
      runs: runs.length,
    });
  }
  const mean = (xs) => { const v = xs.filter((x) => x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };
  const criteria = {};
  for (const row of rows) for (const arm of ['with', 'without']) for (const [k, v] of Object.entries(row.criteria[arm])) {
    criteria[k] = criteria[k] || { with: { pass: 0, total: 0 }, without: { pass: 0, total: 0 } };
    criteria[k][arm].pass += v.pass;
    criteria[k][arm].total += v.total;
  }
  const byDomain = {};
  for (const r of rows) (byDomain[r.domain] = byDomain[r.domain] || []).push(r);
  const totals = {};
  for (const [d, list] of Object.entries(byDomain)) {
    const scored = list.filter((r) => r.score !== undefined);
    totals[d] = {
      cases: list.length,
      meanScore: mean(scored.map((r) => r.score)),
      meanBaseline: mean(list.map((r) => r.baseline)),
      meanDelta: mean(list.map((r) => r.delta)),
      falsePositiveCases: list.filter((r) => r.falsePositives.length).length,
      incorrectRefCases: list.filter((r) => r.incorrectRefs.length).length,
      cost: list.reduce((s, r) => s + (r.cost || 0), 0),
    };
  }
  const arm = (a) => split(Object.fromEntries(Object.entries(criteria).map(([k, v]) => [k, v[a]])));
  return { rows, byDomain, totals, criteria, split: { with: arm('with'), without: arm('without') }, model: results.model ?? results.judge_model, cost: num(results.costUsd) ?? num(results.cost_usd) };
}

const fmt = (v, d = 2) => (v === undefined ? 'n/a' : v.toFixed(d));
function reportMarkdown(rep) {
  const out = ['# Model eval report', ''];
  if (rep.model) out.push(`Model: ${rep.model}`, '');
  out.push('A pass here means the agent behaved as the rubric expects on these fixtures. It is not evidence that any code is secure.', '');
  out.push('| Domain | Cases | With skill | Without | Δ | Cases with false positives | Cases with unknown ids | Cost (USD) |', '|---|---|---|---|---|---|---|---|');
  for (const [d, t] of Object.entries(rep.totals)) out.push(`| ${d} | ${t.cases} | ${fmt(t.meanScore)} | ${fmt(t.meanBaseline)} | ${fmt(t.meanDelta)} | ${t.falsePositiveCases} | ${t.incorrectRefCases} | ${fmt(t.cost)} |`);
  if (Object.keys(rep.criteria).length) {
    const cell = (v) => (v?.total ? `${v.pass}/${v.total}` : 'n/a');
    const table = (title, rows) => out.push('', `| ${title} | With skill | Without |`, '|---|---|---|', ...rows);
    table('Graders passed', [
      `| The answer itself | ${cell(rep.split.with.answer)} | ${cell(rep.split.without.answer)} |`,
      `| Official ids, links and CLI use | ${cell(rep.split.with.sources)} | ${cell(rep.split.without.sources)} |`,
    ]);
    table('Criterion', Object.entries(rep.criteria).map(([k, v]) => `| ${k} | ${cell(v.with)} | ${cell(v.without)} |`));
  }
  for (const [d, list] of Object.entries(rep.byDomain)) {
    out.push('', `## ${d}`, '');
    for (const r of list) {
      out.push(`### ${r.name} (${r.mode}${r.negative ? ', negative' : ''}) score ${fmt(r.score)}${r.baseline === undefined ? '' : ` (without the skill ${fmt(r.baseline)})`}, ${r.runs} run(s)`);
      if (r.expected.length) out.push('', 'Expected:', ...r.expected.map((e) => `- ${e}`));
      out.push('', 'Graders: ' + Object.entries(r.graders).map(([n, v]) => `${n} ${v.pass}/${v.total}`).join(', '));
      const [w, o] = [split(r.criteria.with).answer, split(r.criteria.without).answer];
      if (w.total) out.push(`Answer graders: ${w.pass}/${w.total}${o.total ? ` (without the skill ${o.pass}/${o.total})` : ''}`);
      if (r.skillFired) out.push(`Skill used: ${r.skillFired.pass}/${r.skillFired.total}`);
      if (r.errors.length) out.push(`Run errors: ${r.errors.join('; ')}`);
      if (r.missed.length) out.push(`Missed: ${r.missed.join(', ')}`);
      if (r.falsePositives.length) out.push(`False positives: ${r.falsePositives.join(', ')}`);
      if (r.incorrectRefs.length) out.push(`Ids not in the index: ${r.incorrectRefs.join(', ')}`);
      out.push('');
    }
  }
  return out.join('\n');
}

// ---------- compare ----------
export function compare(oldRes, newRes, opts) {
  const a = report(oldRes, opts), b = report(newRes, opts);
  const prev = new Map(a.rows.map((r) => [r.name, r]));
  const rows = b.rows.map((r) => {
    const o = prev.get(r.name);
    return {
      name: r.name,
      domain: r.domain,
      before: o?.score,
      after: r.score,
      delta: o?.score !== undefined && r.score !== undefined ? r.score - o.score : undefined,
      newFalsePositives: r.falsePositives.filter((g) => !o?.falsePositives.includes(g)),
      newIncorrectRefs: r.incorrectRefs.filter((x) => !o?.incorrectRefs.includes(x)),
    };
  });
  const removed = a.rows.filter((r) => !b.rows.some((x) => x.name === r.name)).map((r) => r.name);
  return { rows, removed };
}

// ---------- CLI ----------
function main(argv) {
  const [cmd, ...rest] = argv;
  const flag = (f) => rest.includes(f);
  const opt = (f) => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : undefined; };
  const positional = rest.filter((x, i) => !x.startsWith('--') && !(rest[i - 1] || '').startsWith('--plugin'));
  const plugins = opt('--plugin') ? [basename(opt('--plugin').replace(/\/+$/, ''))] : PLUGINS;

  if (cmd === 'run') process.exit(run(basename((rest[0] || '').replace(/\/+$/, '')), rest.slice(1)));
  if (cmd === 'validate') {
    const ps = positional.length ? positional.map((p) => basename(p.replace(/\/+$/, ''))) : PLUGINS;
    const { errors, summary } = validate(ps);
    for (const [k, v] of Object.entries(summary)) console.log(`${k}: ${v.cases} case(s), ${v.negative} negative`);
    if (errors.length) { for (const e of errors) console.error(`✗ ${e}`); process.exit(1); }
    console.log('✓ all eval cases valid');
    return;
  }
  if (cmd === 'report') {
    if (!positional[0]) throw new Error('report needs <results.json>');
    const rep = report(readJson(positional[0]), { plugins });
    console.log(flag('--markdown') ? reportMarkdown(rep) : JSON.stringify(rep, null, 2));
    return;
  }
  if (cmd === 'compare') {
    if (positional.length < 2) throw new Error('compare needs <old.json> <new.json>');
    const c = compare(readJson(positional[0]), readJson(positional[1]), { plugins });
    if (!flag('--markdown')) { console.log(JSON.stringify(c, null, 2)); return; }
    console.log('| Case | Domain | Before | After | Δ | New false positives | New unknown ids |\n|---|---|---|---|---|---|---|');
    for (const r of c.rows) console.log(`| ${r.name} | ${r.domain} | ${fmt(r.before)} | ${fmt(r.after)} | ${fmt(r.delta)} | ${r.newFalsePositives.join(', ')} | ${r.newIncorrectRefs.join(', ')} |`);
    if (c.removed.length) console.log(`\nNot in the new run: ${c.removed.join(', ')}`);
    return;
  }
  if (cmd === 'pin-titles') {
    // Deliberate: run when writing a case or after reviewing an upstream id change.
    let n = 0;
    for (const p of PLUGINS) for (const c of listCases(p)) {
      const f = join(c.dir, 'expected.json');
      const exp = readJson(f);
      const ids = [...new Set((exp.findings || []).flatMap((x) => x.ids || []))];
      const next = Object.fromEntries(ids.filter((id) => knownIds().has(id)).map((id) => [id, knownIds().get(id).title]));
      if (JSON.stringify(next) === JSON.stringify(exp.id_titles)) continue;
      exp.id_titles = next;
      writeFileSync(f, JSON.stringify(exp, null, 2) + '\n');
      n++;
    }
    console.log(`pinned id titles in ${n} case(s)`);
    return;
  }
  console.error('usage: evals.mjs run <plugin> --max-cost-usd <usd> --output-dir <dir> [options] | validate [plugin…] | pin-titles | report <results.json> [--markdown] | compare <old.json> <new.json> [--markdown]');
  process.exit(2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
