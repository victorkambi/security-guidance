// The script-free edition in directory/: the file rules of Anthropic's plugin
// directory, and lookups without the CLI. Runs no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ENV_READ, EVAL_CODE, IMAGE_FILE, LESS, PLUGINS, RUN_CODE } from '../scripts/build-directory.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const KIB = 1024;

for (const p of PLUGINS) {
  const dir = join(ROOT, 'directory', p);
  const files = readdirSync(dir, { recursive: true }).filter((f) => statSync(join(dir, f)).isFile());
  const texts = files.filter((f) => !f.endsWith('.png')).map((f) => ({ f, body: readFileSync(join(dir, f), 'utf8') }));
  const index = texts.filter((t) => t.f.includes('/index/'));
  const entries = new Map(index.flatMap((t) => [...t.body.matchAll(/^- (?:\*\*)?([A-Z][A-Z0-9.-]*\d|[A-Z-]+-V\d+)\b.*$/gm)].map((m) => [m[1], m[0]])));

  test(`${p}: directory edition holds only allowed files, within the size limits`, () => {
    for (const f of files) assert.match(f, /\.(md|json|png)$/, f);
    assert.deepEqual(files.filter((f) => f.endsWith('.png')), ['.claude-plugin/icon.png']);
    for (const f of files) assert.doesNotMatch(f, /(^|\/)(CLAUDE|AGENTS)\.md$/i);
    for (const { f, body } of texts) assert.ok(Buffer.byteLength(body) < 256 * KIB, `${f} is over 256 KiB`);
    const total = texts.reduce((n, t) => n + Buffer.byteLength(t.body), 0);
    assert.ok(total < 490 * KIB, `${(total / KIB).toFixed(0)} KiB of text; the directory takes 500. Shorten summaries in scripts/lib/directory-text.mjs`);
  });

  test(`${p}: directory edition has no text that the directory refuses`, () => {
    for (const { f, body } of texts) {
      assert.doesNotMatch(body, LESS, `${f}: reads as a setting of the less pager`);
      assert.doesNotMatch(body, ENV_READ, `${f}: reads as an environment dump`);
      assert.doesNotMatch(body, EVAL_CODE, `${f}: reads as a download-and-run command`);
      assert.doesNotMatch(body, IMAGE_FILE, `${f}: names an image or font file`);
      if (f.includes('/index/')) assert.doesNotMatch(body, RUN_CODE, `${f}: reads as a download-and-run command`);
      assert.doesNotMatch(body, /^#(!|env)/im, f);
      assert.doesNotMatch(body, /\0/, f);
      assert.doesNotMatch(body, /sg\.mjs|```(sh|bash|shell)/, `${f}: names a command`);
      assert.doesNotMatch(body, /\$\{?[A-Za-z_]*(key|token|secret|password)/i, `${f}: reads as a credential variable`);
      assert.doesNotMatch(body, /(^|[ (])@\w/m, `${f}: put a backtick before "@"`);
    }
  });

  test(`${p}: directory edition matches the full plugin's name, version and icon, and has a README`, () => {
    const read = (d, f) => readFileSync(join(ROOT, d, p, f));
    const [a, b] = ['plugins', 'directory'].map((d) => JSON.parse(read(d, '.claude-plugin/plugin.json')));
    assert.deepEqual([b.name, b.version], [a.name, a.version]);
    assert.ok(read('plugins', '.claude-plugin/icon.png').equals(read('directory', '.claude-plugin/icon.png')));
    assert.ok(read('directory', 'README.md').toString().split(/\s+/).length > 40);
  });

  test(`${p}: every file and id that the directory edition names exists`, () => {
    const skill = join(dir, 'skills', p);
    for (const { f, body } of texts) {
      if (!f.startsWith('skills/')) continue;
      for (const [, ref] of body.matchAll(/`((?:index|references)\/[\w-]+\.md)`/g)) assert.ok(existsSync(join(skill, ref)), `${f} names ${ref}`);
      if (f.includes('/index/')) continue;
      for (const [id] of body.matchAll(/\b(?:MASWE-\d{4}|MASTG-(?:TEST|BEST|DEMO|KNOW|TECH|TOOL)-\d{4}|T?C?ASVS-\d+\.\d+\.\d+|WSTG-[A-Z]{4}-\d\d)\b/g)) {
        // Playbooks of one skill may cite the other's ids; only check this skill's.
        if (p.startsWith('mobile') === /^MAS/.test(id)) assert.ok(entries.has(id), `${f} cites ${id}`);
      }
    }
    for (const [id, line] of entries) {
      for (const link of /\| links: ([^|]*)/.exec(line)?.[1].trim().split(', ') ?? []) {
        if (/^WSTG category|^MASVS-[A-Z]+$/.test(link) || (p.startsWith('mobile') && link.startsWith('CWE-'))) continue;
        assert.ok(entries.has(link), `${id} links to ${link}, which has no entry`);
      }
    }
  });

  test(`${p}: every id that the eval cases expect can be looked up, with its title`, () => {
    const evals = join(ROOT, 'plugins', p, 'skills', p, 'evals');
    let seen = 0;
    for (const c of readdirSync(evals)) {
      const f = join(evals, c, 'expected.json');
      if (!existsSync(f)) continue;
      const titles = JSON.parse(readFileSync(f, 'utf8')).id_titles;
      for (const [id, title] of Object.entries(titles)) {
        seen++;
        assert.ok(entries.has(id), `${c} expects ${id}`);
        assert.ok(entries.get(id).includes(title.trim()), `${id}: ${entries.get(id).slice(0, 120)}`);
      }
    }
    assert.ok(seen > 20, `only ${seen} ids checked`);
  });
}
