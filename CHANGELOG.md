# Changelog

Each release lists the upstream sources it was built from (OWASP MASTG, MASVS, MASWE, ASVS, TCASVS, WSTG and MITRE CWE), what that changed in the indexes, and the changes to this repository. Versioning: the project stays on 0.x. A release that renames or removes ids (marked breaking in its notes) or adds upstream content bumps the minor version, index or wording fixes the patch. Generated from git history and the committed indexes by `node scripts/release.mjs`; see docs/RELEASING.md.

<!-- releases: newest first, written by scripts/release.mjs -->

## 0.7.0 (2026-12-23)

Changes since 0.6.1 (`v0.6.1`).

### Upstream sources

2 of 7 pins changed.

| Plugin | Source | Previous | This release | Change |
|---|---|---|---|---|
| mobile | MASTG | master@57813a2 | master@eecafad | **moved** · [compare](https://github.com/OWASP/mastg/compare/57813a2a01b61f75633a5adc57f1c970b442dc0b...eecafaded7676668c97a999b657908ffa3a95836) |
| mobile | MASVS | v2.1.0 (8e133d0) | v2.1.0 (8e133d0) | unchanged |
| mobile | MASWE | v1.0.0 (308b82b) | v1.0.0 (308b82b) | unchanged |
| web | ASVS | v5.0.0_release (5cf9b03) | v5.0.0_release (5cf9b03) | unchanged |
| web | TCASVS | v5.0.2 (9c05d7a) | v5.0.6 (8cb435f) | **moved** · [compare](https://github.com/OWASP/TCASVS/compare/9c05d7ae8d7a5934688f8e396444c9e0b25a2074...8cb435fdabf06e04ab8bb6a60655c87532b27934) · [release notes](https://github.com/OWASP/TCASVS/releases/tag/v5.0.6) |
| web | WSTG | master@e89dbd9 | master@e89dbd9 | unchanged |
| web | CWE | CWE 5.0 | CWE 5.0 | unchanged |

### Index changes

#### mobile-security-guidance

Entries: masvs-control 24 · weakness 78 · test 202 · best-practice 75 · knowledge 142 · demo 159 · technique 169 · tool 137 · app 29 · test-v1 92

No id changes.

#### web-security-guidance

Entries: asvs-chapter 17 · asvs-requirement 345 · tcasvs-chapter 6 · tcasvs-requirement 132 → 136 · cwe 984 · wstg-test 136

<details><summary>Added (4)</summary>

- TCASVS-2.1.9 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.4.8 (tcasvs-requirement) V2.4 Privilege and Permission Management
- TCASVS-5.3.4 (tcasvs-requirement) V5.3 Encryption Algorithms and Protocols
- TCASVS-5.5.5 (tcasvs-requirement) V5.5 Key Management and Storage

</details>

Mapping links (requirement ↔ weakness ↔ test): +0 / −0

### Repository changes

**Features**
- **web:** adopt TCASVS v5.0.6 (cef64f5)
- **evals:** score answers apart from ids and add harder cases (e66ccc9)
- **build:** hold a pin until upstream tags a release (6d5616c)

**Fixes**
- **web:** correct the note on the TCASVS CWE mapping (7b2a97a)
- **evals:** correct three checks in the hard cases (e44d1ea)
- **evals:** make model eval runs measure the skill (20b3086)
- **index:** list only moved pins in refresh commits (a0a18b7)
- **index:** hold WSTG at e89dbd9 until its v5.0 release (115df0d)

**Documentation**
- list the 8 TCASVS requirements raised to L2 (fe4c4ae)
- state what the evals show the skills do (8f6c58e)

**CI**
- open the id review issue when tests fail (1f3d67c)

Plus 1 automated weekly index refresh.

## 0.6.1 (2026-12-22)

Changes since 0.6.0 (`v0.6.0`).

### Upstream sources

No upstream pins changed.

| Plugin | Source | Previous | This release | Change |
|---|---|---|---|---|
| mobile | MASTG | master@57813a2 | master@57813a2 | unchanged |
| mobile | MASVS | v2.1.0 (8e133d0) | v2.1.0 (8e133d0) | unchanged |
| mobile | MASWE | v1.0.0 (308b82b) | v1.0.0 (308b82b) | unchanged |
| web | ASVS | v5.0.0_release (5cf9b03) | v5.0.0_release (5cf9b03) | unchanged |
| web | TCASVS | v5.0.2 (9c05d7a) | v5.0.2 (9c05d7a) | unchanged |
| web | WSTG | master@e89dbd9 | master@e89dbd9 | unchanged |
| web | CWE | CWE 5.0 | CWE 5.0 | unchanged |

### Index changes

#### mobile-security-guidance

Entries: masvs-control 24 · weakness 78 · test 202 · best-practice 75 · knowledge 142 · demo 159 · technique 169 · tool 137 · app 29 · test-v1 92

No id changes.

#### web-security-guidance

Entries: asvs-chapter 17 · asvs-requirement 345 · tcasvs-chapter 6 · tcasvs-requirement 132 · cwe 984 · wstg-test 136

No id changes.

### Repository changes

**Fixes**
- **skills:** limit the full report section list to audits (126f298)
- **skills:** give each audit table row one finding class (af29b4c)
- **web:** cite CWE and WSTG ids only where they exist (cd724c7)
- **skills:** route macOS ids to web and Apple APIs to mobile (a1fc996)

**Documentation**
- tell agents to edit report.md in shared (4ab11b9)
- **web:** name the Tauri v2 setting for remote IPC access (446b22f)
- **web:** correct the index size to 1,600 entries (799f23a)
- push plugin tags before the release tag (2be4522)
- keep versions on 0.x and bump the minor for breaking changes (9e26ba7)

**Tests and evals**
- **evals:** pin expected id titles to catch renumbering (f5ffe1b)

**CI**
- run the avoid-ai-writing detector on commit subjects (7a698f8)
- check commit subjects against the STE rules (ada7c3d)

## 0.6.0 (2026-12-10)

Changes since 0.5.0 (`v0.5.0`).

### Upstream sources

1 of 7 pins changed.

| Plugin | Source | Previous | This release | Change |
|---|---|---|---|---|
| mobile | MASTG | master@6ebc1aa | master@57813a2 | **moved** · [compare](https://github.com/OWASP/mastg/compare/6ebc1aa2b280bffbf5832e0849f079ce44146b6e...57813a2a01b61f75633a5adc57f1c970b442dc0b) |
| mobile | MASVS | v2.1.0 (8e133d0) | v2.1.0 (8e133d0) | unchanged |
| mobile | MASWE | v1.0.0 (308b82b) | v1.0.0 (308b82b) | unchanged |
| web | ASVS | v5.0.0_release (5cf9b03) | v5.0.0_release (5cf9b03) | unchanged |
| web | TCASVS | v5.0.2 (9c05d7a) | v5.0.2 (9c05d7a) | unchanged |
| web | WSTG | master@e89dbd9 | master@e89dbd9 | unchanged |
| web | CWE | CWE 5.0 | CWE 5.0 | unchanged |

### Index changes

#### mobile-security-guidance

Entries: masvs-control 24 · weakness 78 · test 202 · best-practice 75 · knowledge 142 · demo 159 · technique 169 · tool 137 · app 29 · test-v1 92

No id changes.

#### web-security-guidance

Entries: asvs-chapter 17 · asvs-requirement 345 · tcasvs-chapter 6 · tcasvs-requirement 132 · cwe 984 · wstg-test 136

No id changes.

### Repository changes

**Features**
- **release:** generate release notes with the upstream diff, and a changelog (b8b5501)
- point the skills CLI at both skill folders with skills.sh.json (2c199b5)

**Fixes**
- **index:** pin WSTG back to e89dbd9, before upstream renumbered its tests (4aaa0a7)
- **plugins:** keep the version only in plugin.json (e183ba0)

**Refactoring**
- **build:** make index-diff importable without running its CLI (2069b2a)

**Documentation**
- explain that releases for tags older than release.yml need a manual run (f5e7773)
- add a consumer guide for agents and integrators, and the release process (fda0e7e)

**CI**
- **release:** check plugin tags instead of creating them (e63ce26)
- stop the weekly refresh from committing id renames or removals (7c8313a)
- publish a GitHub release with notes, skill zips and plugin tags on version tags (1f79dad)

Plus 1 automated weekly index refresh.

## 0.5.0 (2026-12-06)

Changes since 0.4.0 (`d287976`).

### Upstream sources

1 of 7 pins changed.

| Plugin | Source | Previous | This release | Change |
|---|---|---|---|---|
| mobile | MASTG | master@6ebc1aa | master@6ebc1aa | unchanged |
| mobile | MASVS | v2.1.0 (8e133d0) | v2.1.0 (8e133d0) | unchanged |
| mobile | MASWE | v1.0.0 (308b82b) | v1.0.0 (308b82b) | unchanged |
| web | ASVS | v5.0.0_release (5cf9b03) | v5.0.0_release (5cf9b03) | unchanged |
| web | TCASVS | v5.0.2 (9c05d7a) | v5.0.2 (9c05d7a) | unchanged |
| web | WSTG | master@e89dbd9 | master@e89dbd9 | unchanged |
| web | CWE | CWE 4.14 | CWE 5.0 | **moved** |

### Index changes

#### mobile-security-guidance

Entries: masvs-control 24 · weakness 78 · test 202 · best-practice 75 · knowledge 142 · demo 159 · technique 169 · tool 137 · app 29 · test-v1 92

No id changes.

#### web-security-guidance

Entries: asvs-chapter 17 · asvs-requirement 345 · tcasvs-chapter 6 · tcasvs-requirement 132 · cwe 938 → 984 · wstg-test 136

<details><summary>Newly deprecated upstream (3)</summary>

- CWE-377 Insecure Temporary File
- CWE-391 Unchecked Error Condition
- CWE-613 Insufficient Session Expiration

</details>

<details><summary>Added (21)</summary>

- CWE-1426 (cwe) Improper Validation of Generative AI Output
- CWE-1427 (cwe) Improper Neutralization of Input Used for LLM Prompting
- CWE-1428 (cwe) Reliance on HTTP instead of HTTPS
- CWE-1429 (cwe) Missing Security-Relevant Feedback for Unexecuted Operations in Hardware Interface
- CWE-1431 (cwe) Driving Intermediate Cryptographic State/Results to Hardware Module Outputs
- CWE-1434 (cwe) Insecure Setting of Generative AI/ML Model Inference Parameters
- CWE-1461 (cwe) Hardware Simulation / Synthesis Mismatch
- CWE-1462 (cwe) Improper Session Management
- CWE-1463 (cwe) Insufficient Session Timeout Value
- CWE-1464 (cwe) Improper Session Invalidation
- CWE-1465 (cwe) Improper Session Invalidation after User Logout
- CWE-1466 (cwe) Improper Session Invalidation after Authentication Credential Change
- CWE-1467 (cwe) Use of Singular Authentication Artifact for Multiple User Sessions
- CWE-1469 (cwe) Improper Check for Credential Expiration
- CWE-1470 (cwe) Improper External Identity Verification
- CWE-1471 (cwe) Insufficiently Controlled Parser Differential
- CWE-1472 (cwe) Generation of Credential with Long Expiration
- CWE-1473 (cwe) Improper Expiration of Cached Data
- CWE-1474 (cwe) Non-Equivalent Data Transformation
- CWE-1475 (cwe) Incomplete Data/State Propagation
- CWE-1476 (cwe) Improper Request Propagation before Data Reception in Write Transactions in a Bus Architecture

</details>

<details><summary>Added as deprecated stubs (pointers to replacements) (25)</summary>

- CWE-71 (cwe) DEPRECATED: Apple '.DS_Store'
- CWE-92 (cwe) DEPRECATED: Improper Sanitization of Custom Special Characters
- CWE-132 (cwe) DEPRECATED: Miscalculated Null Termination
- CWE-216 (cwe) DEPRECATED: Containment Errors (Container Errors)
- CWE-217 (cwe) DEPRECATED: Failure to Protect Stored Data from Modification
- CWE-218 (cwe) DEPRECATED: Failure to provide confidentiality for stored data
- CWE-225 (cwe) DEPRECATED: General Information Management Problems
- CWE-247 (cwe) DEPRECATED: Reliance on DNS Lookups in a Security Decision
- CWE-249 (cwe) DEPRECATED: Often Misused: Path Manipulation
- CWE-292 (cwe) DEPRECATED: Trusting Self-reported DNS Name
- CWE-365 (cwe) DEPRECATED: Race Condition in Switch
- CWE-373 (cwe) DEPRECATED: State Synchronization Error
- CWE-423 (cwe) DEPRECATED: Proxied Trusted Channel
- CWE-443 (cwe) DEPRECATED: HTTP response splitting
- CWE-458 (cwe) DEPRECATED: Incorrect Initialization
- CWE-516 (cwe) DEPRECATED: Covert Timing Channel
- CWE-533 (cwe) DEPRECATED: Information Exposure Through Server Log Files
- CWE-534 (cwe) DEPRECATED: Information Exposure Through Debug Log Files
- CWE-542 (cwe) DEPRECATED: Information Exposure Through Cleanup Log Files
- CWE-545 (cwe) DEPRECATED: Use of Dynamic Class Loading
- CWE-592 (cwe) DEPRECATED: Authentication Bypass Issues
- CWE-596 (cwe) DEPRECATED: Incorrect Semantic Object Comparison
- CWE-769 (cwe) DEPRECATED: Uncontrolled File Descriptor Consumption
- CWE-1187 (cwe) DEPRECATED: Use of Uninitialized Resource
- CWE-1324 (cwe) DEPRECATED: Sensitive Information Accessible by Physical Probing of JTAG Interface

</details>

<details><summary>Retitled (57)</summary>

- CWE-22: "Improper Limitation of a Pathname to a Restricted Directory ('Path Traversal')" -> "Improper Limitation of a Pathname to a Restricted Directory"
- CWE-59: "Improper Link Resolution Before File Access ('Link Following')" -> "Improper Link Resolution Before File Access"
- CWE-74: "Improper Neutralization of Special Elements in Output Used by a Downstream Component ('Injection')" -> "Improper Neutralization of Special Elements in Output Used by a Downstream Component"
- CWE-75: "Failure to Sanitize Special Elements into a Different Plane (Special Element Injection)" -> "Failure to Sanitize Special Elements into a Different Plane"
- CWE-77: "Improper Neutralization of Special Elements used in a Command ('Command Injection')" -> "Improper Neutralization of Special Elements used in a Command"
- CWE-78: "Improper Neutralization of Special Elements used in an OS Command ('OS Command Injection')" -> "Improper Neutralization of Special Elements used in an OS Command"
- CWE-79: "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')" -> "Improper Neutralization of Input During Web Page Generation"
- CWE-80: "Improper Neutralization of Script-Related HTML Tags in a Web Page (Basic XSS)" -> "Improper Neutralization of Script-Related HTML Tags in a Web Page"
- CWE-88: "Improper Neutralization of Argument Delimiters in a Command ('Argument Injection')" -> "Improper Neutralization of Argument Delimiters in a Command"
- CWE-89: "Improper Neutralization of Special Elements used in an SQL Command ('SQL Injection')" -> "Improper Neutralization of Special Elements used in an SQL Command"
- CWE-90: "Improper Neutralization of Special Elements used in an LDAP Query ('LDAP Injection')" -> "Improper Neutralization of Special Elements used in an LDAP Query"
- CWE-91: "XML Injection (aka Blind XPath Injection)" -> "XML Injection"
- CWE-93: "Improper Neutralization of CRLF Sequences ('CRLF Injection')" -> "Improper Neutralization of CRLF Sequences"
- CWE-94: "Improper Control of Generation of Code ('Code Injection')" -> "Improper Control of Generation of Code"
- CWE-95: "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')" -> "Improper Neutralization of Directives in Dynamically Evaluated Code"
- CWE-96: "Improper Neutralization of Directives in Statically Saved Code ('Static Code Injection')" -> "Improper Neutralization of Directives in Statically Saved Code"
- CWE-98: "Improper Control of Filename for Include/Require Statement in PHP Program ('PHP Remote File Inclusion')" -> "Improper Control of Filename for Include/Require Statement in PHP Program"
- CWE-99: "Improper Control of Resource Identifiers ('Resource Injection')" -> "Improper Control of Resource Identifiers"
- CWE-113: "Improper Neutralization of CRLF Sequences in HTTP Headers ('HTTP Request/Response Splitting')" -> "Improper Neutralization of CRLF Sequences in HTTP Headers"
- CWE-118: "Incorrect Access of Indexable Resource ('Range Error')" -> "Incorrect Access of Indexable Resource"
- … 37 more (run `node scripts/index-diff.mjs`)

</details>

Mapping links (requirement ↔ weakness ↔ test): +11 / −0

### Repository changes

**Features**
- **build:** add index-diff to show id changes from an upstream move (69f841d)
- **build:** keep CWE common names that schema 8 moved out of titles (99229d2)
- **index:** adopt CWE 5.0 (schema 8.0), pinned by sha256 (c510862)
- **cli:** show replacements for deprecated CWEs and source integrity in info (a185cee)
- **build:** fail closed on unverified sources and report upstream freshness (7eb53fd)
- **build:** parse CWE schema 7 and 8 and keep deprecated weaknesses (680172c)

**Documentation**
- explain guidance vs. scanning, the report contract and CWE 5.0 pinning (62317e6)
- document eval criteria, validation, cost and release comparison (3863e39)
- **skills:** reconcile pinning, storage and severity guidance and add a shared report contract (35768c8)

**Tests and evals**
- **evals:** validate cases and report model eval results by platform (16867a5)
- **evals:** add 26 behavioural cases across mobile, web and desktop with expected findings (f8ea6a6)
- cover index integrity, search relevance, filtering and offline CLI (7eaf330)

**CI**
- add a manual, cost-capped model-eval workflow (fc7eee1)
- report upstream freshness weekly and open issues for pending releases and failures (bbd6b8c)

## 0.4.0 (2026-12-05)

Changes since 0.3.0 (`14050c3`).

### Upstream sources

1 of 7 pins changed.

| Plugin | Source | Previous | This release | Change |
|---|---|---|---|---|
| mobile | MASTG | master@6ebc1aa | master@6ebc1aa | unchanged |
| mobile | MASVS | v2.1.0 (8e133d0) | v2.1.0 (8e133d0) | unchanged |
| mobile | MASWE | v1.0.0 (308b82b) | v1.0.0 (308b82b) | unchanged |
| web | ASVS | v5.0.0_release (5cf9b03) | v5.0.0_release (5cf9b03) | unchanged |
| web | TCASVS | — | v5.0.2 (9c05d7a) | added |
| web | WSTG | master@e89dbd9 | master@e89dbd9 | unchanged |
| web | CWE | CWE 4.14 | CWE 4.14 | unchanged |

### Index changes

#### mobile-security-guidance

Entries: masvs-control 24 · weakness 78 · test 202 · best-practice 75 · knowledge 142 · demo 159 · technique 169 · tool 137 · app 29 · test-v1 92

No id changes.

#### web-security-guidance

Entries: asvs-chapter 17 · asvs-requirement 345 · tcasvs-chapter 0 → 6 · tcasvs-requirement 0 → 132 · cwe 938 · wstg-test 136

<details><summary>Added (138)</summary>

- TCASVS-V1 (tcasvs-chapter) Architecture and Threat Modeling
- TCASVS-V2 (tcasvs-chapter) Build Deployment and Environment Hardening
- TCASVS-V3 (tcasvs-chapter) Data Storage and Protection
- TCASVS-V4 (tcasvs-chapter) Code Quality and Exploit Mitigation
- TCASVS-V5 (tcasvs-chapter) Cryptography
- TCASVS-V6 (tcasvs-chapter) Network Communication
- TCASVS-1.1.1 (tcasvs-requirement) V1.1 Threat Model Documentation
- TCASVS-1.1.2 (tcasvs-requirement) V1.1 Threat Model Documentation
- TCASVS-1.1.3 (tcasvs-requirement) V1.1 Threat Model Documentation
- TCASVS-1.1.4 (tcasvs-requirement) V1.1 Threat Model Documentation
- TCASVS-1.1.5 (tcasvs-requirement) V1.1 Threat Model Documentation
- TCASVS-1.1.6 (tcasvs-requirement) V1.1 Threat Model Documentation
- TCASVS-1.2.1 (tcasvs-requirement) V1.2 Threat Modeling Process
- TCASVS-1.2.2 (tcasvs-requirement) V1.2 Threat Modeling Process
- TCASVS-1.2.3 (tcasvs-requirement) V1.2 Threat Modeling Process
- TCASVS-1.2.4 (tcasvs-requirement) V1.2 Threat Modeling Process
- TCASVS-1.3.1 (tcasvs-requirement) V1.3 Architecture Security Design
- TCASVS-1.3.2 (tcasvs-requirement) V1.3 Architecture Security Design
- TCASVS-1.3.3 (tcasvs-requirement) V1.3 Architecture Security Design
- TCASVS-1.3.4 (tcasvs-requirement) V1.3 Architecture Security Design
- TCASVS-1.3.5 (tcasvs-requirement) V1.3 Architecture Security Design
- TCASVS-1.4.1 (tcasvs-requirement) V1.4 Attack Surface Management
- TCASVS-1.4.2 (tcasvs-requirement) V1.4 Attack Surface Management
- TCASVS-1.4.3 (tcasvs-requirement) V1.4 Attack Surface Management
- TCASVS-1.4.4 (tcasvs-requirement) V1.4 Attack Surface Management
- TCASVS-2.1.1 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.1.2 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.1.3 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.1.4 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.1.5 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.1.6 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.1.7 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.1.8 (tcasvs-requirement) V2.1 Build and Supply Chain Security
- TCASVS-2.2.1 (tcasvs-requirement) V2.2 Environment Hardening
- TCASVS-2.2.2 (tcasvs-requirement) V2.2 Environment Hardening
- TCASVS-2.2.3 (tcasvs-requirement) V2.2 Environment Hardening
- TCASVS-2.2.4 (tcasvs-requirement) V2.2 Environment Hardening
- TCASVS-2.2.5 (tcasvs-requirement) V2.2 Environment Hardening
- TCASVS-2.2.6 (tcasvs-requirement) V2.2 Environment Hardening
- TCASVS-2.3.1 (tcasvs-requirement) V2.3 Installation and Update Security
- TCASVS-2.3.2 (tcasvs-requirement) V2.3 Installation and Update Security
- TCASVS-2.3.3 (tcasvs-requirement) V2.3 Installation and Update Security
- TCASVS-2.3.4 (tcasvs-requirement) V2.3 Installation and Update Security
- TCASVS-2.3.5 (tcasvs-requirement) V2.3 Installation and Update Security
- TCASVS-2.3.6 (tcasvs-requirement) V2.3 Installation and Update Security
- TCASVS-2.4.1 (tcasvs-requirement) V2.4 Privilege and Permission Management
- TCASVS-2.4.2 (tcasvs-requirement) V2.4 Privilege and Permission Management
- TCASVS-2.4.3 (tcasvs-requirement) V2.4 Privilege and Permission Management
- TCASVS-2.4.4 (tcasvs-requirement) V2.4 Privilege and Permission Management
- TCASVS-2.4.5 (tcasvs-requirement) V2.4 Privilege and Permission Management
- … 88 more (run `node scripts/index-diff.mjs`)

</details>

Mapping links (requirement ↔ weakness ↔ test): +0 / −0

### Repository changes

**Features**
- **cli:** route desktop checklists, search and trace to TCASVS (8918595)
- **build:** pin OWASP TCASVS v5.0.2 and index it in the web plugin (edbec10)

**Documentation**
- drop the 'no OWASP desktop standard' claim and document TCASVS (d287976)

## 0.3.0 (2026-12-05)

Changes since 0.2.0 (`dc67510`).

### Upstream sources

3 of 6 pins changed.

| Plugin | Source | Previous | This release | Change |
|---|---|---|---|---|
| mobile | MASTG | master@6ebc1aa | master@6ebc1aa | unchanged |
| mobile | MASVS | master@bbe226f | v2.1.0 (8e133d0) | **moved** · [compare](https://github.com/OWASP/masvs/compare/bbe226fd17e6dab51927f392936deef31c816423...8e133d09f4140518ed04cc254b18be9ff4990ffc) · [release notes](https://github.com/OWASP/masvs/releases/tag/v2.1.0) |
| mobile | MASWE | main@bda6139 | v1.0.0 (308b82b) | **moved** · [compare](https://github.com/OWASP/maswe/compare/bda613917b905c18209ec3468c93e94733bcc15a...308b82b4bbe29166934fb5a621b40471cfea61db) · [release notes](https://github.com/OWASP/maswe/releases/tag/v1.0.0) |
| web | ASVS | master@621f8e2 | v5.0.0_release (5cf9b03) | **moved** · [compare](https://github.com/OWASP/ASVS/compare/621f8e2cce5c2eabaf626d4f3608585938fa1831...5cf9b032440be53ce345ab3c130fda46ba1ce7a2) · [release notes](https://github.com/OWASP/ASVS/releases/tag/v5.0.0_release) |
| web | WSTG | master@e89dbd9 | master@e89dbd9 | unchanged |
| web | CWE | CWE 4.14 | CWE 4.14 | unchanged |

### Index changes

#### mobile-security-guidance

Entries: masvs-control 24 · weakness 78 · test 202 · best-practice 75 · knowledge 142 · demo 159 · technique 169 · tool 137 · app 29 · test-v1 92

No id changes.

#### web-security-guidance

Entries: asvs-chapter 17 · asvs-requirement 345 · cwe 938 · wstg-test 136

<details><summary>Retitled (2)</summary>

- ASVS-7.6.1: "V7.6 Federated Reauthentication" -> "V7.6 Federated Re-authentication"
- ASVS-7.6.2: "V7.6 Federated Reauthentication" -> "V7.6 Federated Re-authentication"

</details>

Mapping links (requirement ↔ weakness ↔ test): +0 / −0

### Repository changes

**Features**
- **cli:** fetch pages at the pinned revisions and tidy them for agents (7b0ccc0)
- **build:** pin upstream sources in sources.lock.json (1f3bb3e)
- **skills:** align SKILL.md with the Agent Skills spec (1a1f8e0)

**Documentation**
- document upstream version pins and bump plugins to 0.3.0 (14050c3)
- add AGENTS.md for contributors (fe5c5cd)
- add README (089710b)

**Tests and evals**
- **skills:** add skill-creator evals and trigger queries (80fe025)
- cover indexes, search, trace and checklists (0acd3fc)

**CI**
- refresh only branch- and version-tracked pins weekly (0c0f526)
- run tests and refresh indexes weekly (3c603a6)

## 0.2.0 (2026-12-05)

First release.

### Upstream sources

Initial upstream set.

| Plugin | Source | Previous | This release | Change |
|---|---|---|---|---|
| mobile | MASTG | — | master@6ebc1aa | added |
| mobile | MASVS | — | master@bbe226f | added |
| mobile | MASWE | — | main@bda6139 | added |
| web | ASVS | — | master@621f8e2 | added |
| web | WSTG | — | master@e89dbd9 | added |
| web | CWE | — | CWE 4.14 | added |

### Index changes

#### mobile-security-guidance

Entries: masvs-control 24 · weakness 78 · test 202 · best-practice 75 · knowledge 142 · demo 159 · technique 169 · tool 137 · app 29 · test-v1 92

#### web-security-guidance

Entries: asvs-chapter 17 · asvs-requirement 345 · cwe 938 · wstg-test 136

### Repository changes

**Features**
- add security-guidance marketplace manifest (dc67510)
- **web:** add CLI and generated ASVS/CWE/WSTG index (df066c6)
- **web:** add plugin manifest and router skill (8845be3)
- **mobile:** add CLI and generated MASVS/MASWE/MASTG index (379841e)
- **mobile:** add plugin manifest and router skill (84b4946)
- **build:** sync the shared CLI into each plugin (c1397bb)
- **cli:** add shared search, get, trace and checklist CLI (8e7db7f)
- **build:** build mobile and web indexes from upstream sources (2d663d8)
- **build:** add script to fetch OWASP sources and the CWE catalog (64365bc)
- **build:** add minimal YAML front-matter parser (8653173)

**Documentation**
- **web:** add design review and desktop playbooks (a9465a3)
- **web:** add audit and fix playbooks (da8ecbd)
- **mobile:** add design review, samples and platform mapping playbooks (7dcee33)
- **mobile:** add audit and fix playbooks (978bd26)

**Chores**
- add license, notice and project scaffolding (281d05a)
