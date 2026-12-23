// The upstream sources both indexes are built from. sources.lock.json pins each
// one to an exact commit (or, for CWE, a versioned download and its sha256);
// scripts/lock.mjs moves the pins, scripts/fetch-sources.sh fetches them.
//
// track:
//   tag      follow release tags (v2.0.0, v5.0.0_release); bumps are deliberate releases
//   branch   follow the default branch head; for repos whose tags are stale (WSTG)
//   version  CWE: follow MITRE's numbered catalog releases
export const SOURCES = {
  mastg: { repo: 'OWASP/mastg', dir: 'mastg', branch: 'master', track: 'tag', web: 'https://mas.owasp.org/MASTG' },
  masvs: { repo: 'OWASP/masvs', dir: 'masvs', branch: 'master', track: 'tag', web: 'https://mas.owasp.org/MASVS' },
  maswe: { repo: 'OWASP/maswe', dir: 'maswe', branch: 'main', track: 'tag', web: 'https://mas.owasp.org/MASWE' },
  asvs: { repo: 'OWASP/ASVS', dir: 'ASVS', branch: 'master', track: 'tag', web: 'https://github.com/OWASP/ASVS/blob' },
  // Thick Client ASVS: the desktop requirement source (Windows, macOS, Linux clients).
  tcasvs: { repo: 'OWASP/TCASVS', dir: 'TCASVS', branch: 'main', track: 'tag', web: 'https://github.com/OWASP/TCASVS/blob' },
  // WSTG's newest tag (v4.2) is from 2020; master carries years of fixes since.
  wstg: { repo: 'OWASP/wstg', dir: 'wstg', branch: 'master', track: 'branch', web: 'https://owasp.org/www-project-web-security-testing-guide/latest' },
  cwe: { repo: 'MITRE CWE', dir: 'cwe', track: 'version', web: 'https://cwe.mitre.org' },
};

export const LOCK_FILE = 'sources.lock.json';

/** Release tags only: v1.2.3, 4.2, v5.0.0_release. Not "latest" or pre-releases. */
export const RELEASE_TAG = /^v?\d+(\.\d+)*(_release)?$/;

export const cweZipUrl = (version) => `https://cwe.mitre.org/data/xml/cwec_v${version}.xml.zip`;

export const byVersionDesc = (a, b) => b.localeCompare(a, undefined, { numeric: true });

/** True when the newest release tag is the one a held source waits for, or a later one. */
export const holdReleased = (hold, newestTag) => !!hold && !!newestTag && byVersionDesc(newestTag.replace(/^v/, ''), hold.replace(/^v/, '')) <= 0;

/** "5.0" -> "5", "4.21" -> "4". CWE major versions change the XML schema. */
export const majorOf = (version) => String(version ?? '').split('.')[0];

/** Where each plugin's generated index lives (its `sources` field records what it was built from). */
export const INDEX_FILES = {
  mobile: 'plugins/mobile-security-guidance/skills/mobile-security-guidance/data/index.json',
  web: 'plugins/web-security-guidance/skills/web-security-guidance/data/index.json',
};

/** Standing compatibility notes, printed by `lock.mjs status`. */
export const NOTES = {
  mastg: ['tracks master until a MASTG release tag uses MASWE v1.0.0 ids (MASWE renumbered; MASTG v2.0.0 uses the old ids). test/index.test.mjs fails if tests stop resolving to weaknesses.'],
  maswe: ['adopting a new MASWE release needs a compatible MASTG revision: rebuild and run npm test before committing.'],
  masvs: ['MASWE weaknesses map to MASVS control ids: check test/index.test.mjs "mobile: graph links" after a bump.'],
  asvs: ['ASVS 5.0 publishes no CWE column; the CWE links come from 5.0/mappings (v5.0.be ids). A new release may drop or rename that file.'],
  tcasvs: ['the CWE links come from 5.0/mappings/mapping_tasvs_to_tcasvs_*.yml. A new release may drop, rename or renumber it: run npm test and review TCASVS_CWE_SUGGESTED in scripts/build-index.mjs.'],
  wstg: ['master is the unreleased v5 draft and renumbers tests: adopt the new ids once, from the v5.0 release (docs/UPSTREAM.md).'],
};
