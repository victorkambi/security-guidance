// Parses MITRE's CWE catalog XML (cwec_vX.Y.xml) into index entries and the
// per-weakness details that `sg.mjs get CWE-n` prints.
//
// No XML library: the catalog is one flat, machine-generated file and the
// fields used here (Weakness attributes, Description, Potential_Mitigations,
// Detection_Methods, Related_Weaknesses, Alternate_Terms, Mapping_Notes) have
// the same shape in schema 7.x (CWE 4.x) and 8.x (CWE 5.x). The schema check
// below makes an unknown major version fail the build instead of producing a
// silently thinner index; add it to SUPPORTED_SCHEMA_MAJORS only after checking
// those fields against the new XSD and running test/cwe.test.mjs.
//
// Schema 8.0 (CWE 5.0) differences that matter here, checked against the 4.21
// release (the same content in schema 7.4): namespace cwe-7 -> cwe-8, Categories
// replaced by Groupings, new Technical_Nuance, Dimensions and Custom_Phase
// elements. Weakness, mitigation and detection counts are identical.

export const SUPPORTED_SCHEMA_MAJORS = [7, 8];

const decode = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
export const xmlText = (s) => decode((s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], decode(m[2])]));
const first = (body, tag) => (body.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`)) ?? [])[1];
const all = (body, tag) => [...body.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]);

/** Catalog version, date and schema, from the root element. Throws on an unknown schema. */
export function catalogHeader(xml) {
  const root = (xml.match(/<Weakness_Catalog\b([^>]*)>/) ?? [])[1];
  if (!root) throw new Error('not a CWE catalog: no <Weakness_Catalog> root element');
  const a = attrs(root);
  const ns = a.xmlns ?? '';
  const major = Number((ns.match(/cwe\.mitre\.org\/cwe-(\d+)/) ?? [])[1]);
  const xsd = ((a['xsi:schemaLocation'] ?? '').match(/cwe_schema_v([\d.]+)\.xsd/) ?? [])[1];
  if (!a.Version) throw new Error('CWE catalog has no Version attribute');
  if (!SUPPORTED_SCHEMA_MAJORS.includes(major)) {
    throw new Error(
      `CWE ${a.Version} uses schema namespace "${ns}" (major ${major || '?'}); this parser supports ${SUPPORTED_SCHEMA_MAJORS.map((m) => `cwe-${m}`).join(', ')}. Check scripts/lib/cwe.mjs against the new XSD before adopting it.`,
    );
  }
  return { version: a.Version, date: a.Date, schema: { namespace: ns, major, xsd } };
}

/**
 * @returns {{ version: string, date?: string, schema: object, entries: object[], details: Record<string, object> }}
 * entries: one per weakness. Deprecated and obsolete weaknesses are kept as
 * stubs (status, MITRE's suggested replacements in `replaced_by`) so mapped ids
 * still resolve and point somewhere current.
 */
export function parseCweCatalog(xml) {
  const header = catalogHeader(xml);
  const entries = [];
  const details = {};
  const section = first(xml, 'Weaknesses') ?? '';
  for (const m of section.matchAll(/<Weakness\b([^>]*)>([\s\S]*?)<\/Weakness>/g)) {
    const a = attrs(m[1]);
    const body = m[2];
    if (!/^\d+$/.test(a.ID ?? '') || !a.Name) continue;
    const id = `CWE-${a.ID}`;
    const status = String(a.Status ?? 'Draft');
    const description = xmlText(first(body, 'Description'));
    if (status === 'Deprecated' || status === 'Obsolete') {
      const suggested = [...body.matchAll(/<Suggestion\b[^>]*CWE_ID="(\d+)"/g)].map((x) => `CWE-${x[1]}`);
      const inText = [...description.matchAll(/CWE-(\d+)/g)].map((x) => `CWE-${x[1]}`);
      entries.push({
        id,
        kind: 'cwe',
        title: xmlText(a.Name),
        platforms: ['generic'],
        abstraction: a.Abstraction,
        status: status.toLowerCase(),
        summary: cut(description, 300),
        replaced_by: [...new Set([...suggested, ...inText])].filter((x) => x !== id),
        src: 'cwe',
        path: `data/definitions/${a.ID}.html`,
      });
      continue;
    }
    const tech = [...body.matchAll(/<Technology\b[^>]*(?:Name|Class)="([^"]+)"/g)].map((x) => x[1]);
    const parents = [...body.matchAll(/<Related_Weakness\b([^>]*)\/?>/g)]
      .map((x) => attrs(x[1]))
      .filter((r) => r.Nature === 'ChildOf' && r.View_ID === '1000' && r.CWE_ID)
      .map((r) => `CWE-${r.CWE_ID}`);
    // Schema 8 moved the common name out of the title ("... SQL Command ('SQL
    // Injection')") into an Alternate_Term with Role Common-Name. Keep it as `aka`
    // so search and display still know CWE-89 as "SQL Injection".
    const altTerms = all(body, 'Alternate_Term').map((t) => ({ term: xmlText(first(t, 'Term')), common: /<Role>\s*Common-Name\s*<\/Role>/.test(t) })).filter((t) => t.term);
    const aka = altTerms.filter((t) => t.common).map((t) => t.term);
    const alt = [...aka, ...altTerms.filter((t) => !t.common).map((t) => t.term)];
    entries.push({
      id,
      kind: 'cwe',
      title: xmlText(a.Name),
      platforms: tech.some((t) => /Web/.test(t)) ? ['generic', 'web'] : ['generic'],
      abstraction: a.Abstraction,
      status: status === 'Stable' ? undefined : status.toLowerCase(),
      summary: cut(description, 300),
      aka: aka.length ? aka : undefined,
      terms: alt.slice(0, 6),
      parents: [...new Set(parents)],
      src: 'cwe',
      path: `data/definitions/${a.ID}.html`,
    });
    const phases = (x) => [
      ...[...x.matchAll(/<Phase>([^<]+)<\/Phase>/g)].map((p) => p[1]),
      // Schema 8 moves domain-specific phases ("(Custom AI) Training") into Custom_Phase.
      ...[...x.matchAll(/<Custom_Phase\b([^>]*)>([^<]+)<\/Custom_Phase>/g)].map((p) => `${attrs(p[1]).Domain ? `${attrs(p[1]).Domain}: ` : ''}${p[2].trim()}`),
    ];
    const mitigations = all(first(body, 'Potential_Mitigations') ?? '', 'Mitigation').slice(0, 8).map((x) => ({
      phase: phases(x).join(', '),
      strategy: xmlText(first(x, 'Strategy')),
      text: cut(xmlText(first(x, 'Description')), 700),
    }));
    const detection = all(first(body, 'Detection_Methods') ?? '', 'Detection_Method').slice(0, 4).map((x) => ({
      method: xmlText(first(x, 'Method')),
      text: cut(xmlText(first(x, 'Description')), 400),
    }));
    details[id] = {
      extended: cut(xmlText(first(body, 'Extended_Description')), 900),
      mitigations,
      detection,
      examples: all(first(body, 'Demonstrative_Examples') ?? '', 'Demonstrative_Example').length,
    };
  }
  if (!entries.length) throw new Error(`CWE ${header.version}: no <Weakness> entries parsed; the schema may have changed`);
  return { ...header, entries, details };
}
