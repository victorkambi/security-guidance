# Upstream sources: pinning, checks and adoption

Both plugin indexes are built from upstream sources pinned in [`sources.lock.json`](../sources.lock.json). A given version of the plugins therefore always maps to the same OWASP commits and the same CWE catalog, and `sg.mjs get` fetches pages at those commits.

## What is pinned, and how

| Source | Tracks | Pin | Moves |
|---|---|---|---|
| MASVS, MASWE, ASVS, TCASVS | release tags | tag + commit | **deliberately** (a release of this repo) |
| MASTG | `master` for now | commit | weekly |
| WSTG | `master`, **held** at `e89dbd9` until the `v5.0` release | commit | **deliberately**, when the tag exists |
| CWE | numbered catalog releases | version + URL + **sha256** | weekly within the pinned major version; a new major version (new XML schema) **deliberately** |

MASTG stays on `master` until a MASTG release tag uses the MASWE v1.0.0 ids (MASWE renumbered its ids; MASTG v2.0.0 still uses the old ones). WSTG's newest tag is from 2020, and `master` is the unreleased v5 draft, which renumbers tests: see the compatibility notes.

`"hold": "v5.0"` in the lock keeps a branch-tracked source at its commit. `update` skips it, weekly or by name, until upstream publishes that release tag or a newer one. The source is then reported as a release to adopt deliberately, and `update <key>` or `set <key> <tag>` moves it and ends the hold. Set a hold with `node scripts/lock.mjs hold <key> <tag>`.

## Integrity

- OWASP sources are checked out at the pinned commit; `build-index.mjs` refuses to build from any other revision.
- The CWE catalog is verified against its pinned sha256 by `scripts/fetch-sources.sh` (through `node scripts/lock.mjs verify`). The script **fails closed**: no pinned checksum, a different checksum, or a download that is not a ZIP stops it.
- `build-index.mjs` checks that the catalog's `Version` equals the pinned version and that its XML schema is one the parser supports (`scripts/lib/cwe.mjs`, `SUPPORTED_SCHEMA_MAJORS`), and records version, date, schema, URL and sha256 in the web index. `sg.mjs info` prints them.
- Overrides, both explicit and never set in CI:
  - `SG_CWE_ZIP=<file>`: use an already-downloaded catalog instead of downloading it. It is still verified.
  - `SG_ALLOW_UNVERIFIED=1`: development only. Accepts a catalog with **no** pinned checksum (never a mismatching one) and prints a warning.
- Where `cwe.mitre.org` is unreachable, pin a checksum obtained out of band with `node scripts/lock.mjs set cwe <version> --sha256 <hex>`, then fetch with `SG_CWE_ZIP`. Record where the checksum came from in the commit message.

## Checking freshness

```sh
node scripts/lock.mjs status              # text
node scripts/lock.mjs status --markdown   # the table the weekly job puts in its summary
node scripts/lock.mjs status --json       # for tooling
node scripts/lock.mjs status --strict     # exit 1 if an index is stale against the lock, or CWE has no sha256
```

Each row reports, per source:

| Field | Values |
|---|---|
| state | `current` (pin is the newest upstream revision), `behind` (a newer one exists), `unavailable` (the check failed; the error is shown) |
| adoption | `weekly` (the refresh workflow will move it), `deliberate` (a maintainer must, see below) or `held` (it waits for the release named in the lock) |
| index | `in-sync` (the committed index was built at the pin), `stale`, `missing` |
| integrity | CWE only: `verified` (sha256 pinned) or `unverified` |

`sg.mjs info` shows what an installed plugin was built from; `sg.mjs info --check` compares that with upstream from the user's machine.

## The weekly refresh

`.github/workflows/refresh-index.yml` runs every Monday:

1. moves the weekly pins (`lock.mjs update --track branch,version`); new release tags, CWE major versions and held sources are listed, not applied;
2. writes the upstream report to the job summary and keeps it as the `upstream-status` artifact;
3. fetches with checksum verification, rebuilds, writes `index-diff` (ids added, removed, deprecated, retitled; mapping links gained or lost) to the summary, and runs `npm test`, which includes path checks against the checkouts;
4. commits `sources.lock.json` and the indexes if they changed, unless `index-diff --breaking` finds removed or retitled ids: then nothing is committed and it opens or updates the issue **"Upstream id changes need review"** with the id diff and the test result (a test failure does not stop the job in this case);
5. opens or updates the issue **"Upstream releases to review"** when a deliberate adoption is pending, and **"Weekly index refresh failed"** when any step fails. The README badge shows the last run's result.

## Adopting a release deliberately

1. Read the upstream release notes. Look for renamed or removed ids, format changes and new mapping files.
2. Move the pin: `node scripts/lock.mjs update <key>` (newest) or `node scripts/lock.mjs set <key> <tag|version>`.
3. `npm run sources && npm run build`. For a new CWE major version, first compare the new XSD with the fields `scripts/lib/cwe.mjs` reads, add the major to `SUPPORTED_SCHEMA_MAJORS`, and extend `test/sources.test.mjs` with a fixture from the new release.
4. `node scripts/index-diff.mjs` and review it. **Removed** ids are breaking for anyone who cited them; deprecated CWE ids stay in the index as stubs that name MITRE's suggested replacements.
5. `npm test`. Compatibility checks that must pass: MASTG tests resolve to MASWE weaknesses, MASWE weaknesses map to existing MASVS controls, ASVS-to-CWE, TCASVS-to-CWE and MASWE-to-CWE links resolve, deprecated CWEs in mappings have replacements, TCASVS ids stay apart from ASVS ids.
6. Check evals and playbooks for ids that changed (`grep -r <old-id> plugins/`), and rerun the affected model evals when you can (see `docs/EVALS.md`).
7. Bump versions per the README's versioning rule with `node scripts/release.mjs bump X.Y.Z`, and list the new upstream set in the commit message. The release notes (docs/RELEASING.md) carry the compare links and id diff for consumers.

## Known compatibility notes

- WSTG `master` renumbered its tests after `e89dbd9` (December 2026): Reflected and Stored XSS left the INJT section for `WSTG-CLNT-01`, and the remaining `WSTG-INJT-*` ids shifted down, so `WSTG-INJT-04` became XML Injection. The weekly job committed that once (`8fc8658`); 0.6.0 pins WSTG back to `e89dbd9`. WSTG master is the unreleased v5 draft and another renumber is approved upstream (#1808), so the plan is: stay on `e89dbd9` (the lock holds it there), switch to tracking the `v5.0` tag when it exists (`lock.mjs set wstg v5.0`), and adopt the new numbering once, in a minor release with a `BREAKING CHANGE:` footer. `evals.mjs validate` lists every case whose ids moved.
- MASTG `master` vs. MASWE v1.0.0: see above. `test/index.test.mjs` fails if tests stop resolving to weaknesses.
- ASVS 5.0 publishes no CWE column. The links come from its `5.0/mappings` files keyed by pre-renumbering `v5.0.be` ids; a new ASVS release may drop or rename them.
- TCASVS publishes its CWE ids only in `5.0/mappings/mapping_tasvs_to_tcasvs_v5.0.0.yml`, one per requirement (two for `TCASVS-3.2.1`). The build stops when that file is missing, and the tests fail when a requirement has no entry. Four entries can't be cited in CWE 5.0: `TCASVS-2.4.6`, `5.1.1` and `5.2.1` name categories (`CWE-265`, `CWE-320`, `CWE-310`), and `TCASVS-3.5.2` names the deprecated `CWE-377`. `TCASVS_CWE_SUGGESTED` in `scripts/build-index.mjs` holds this project's picks for three of them; review it when TCASVS or CWE moves.
- CWE 5.0 (schema 8.0) moved common names ("SQL Injection") from titles to alternate terms with Role `Common-Name`, replaced Categories with Groupings, and deprecated CWE-613 (Insufficient Session Expiration) in favour of CWE-1462, CWE-1463 and CWE-1464. CWE 4.21 carries the same content in schema 7.4.
- TCASVS v5.0.6 (adopted from v5.0.2) adds `TCASVS-2.1.9`, `2.4.8`, `5.3.4` and `5.5.5`, and removes or renumbers nothing. It raises 8 requirements from L1 to L2: `TCASVS-1.1.4`, `2.1.1`, `2.1.5`, `3.4.1`, `3.4.3`, `4.5.1`, `4.6.3` and `6.5.1`. `checklist desktop --level 1` no longer lists those 8, and `index-diff` does not report level changes, so compare levels by hand on the next adoption.
