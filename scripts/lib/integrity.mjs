// Integrity checks for downloaded sources. Fail closed: a source without a
// pinned sha256, or with a different one, is rejected. The only way past that
// is SG_ALLOW_UNVERIFIED=1, a development override that CI and the weekly
// refresh never set.

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const ALLOW_UNVERIFIED_ENV = 'SG_ALLOW_UNVERIFIED';
export const SHA256 = /^[0-9a-f]{64}$/;

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** A ZIP archive starts with a local file header (PK\3\4). Catches HTML error pages saved as .zip. */
export const isZip = (buf) => buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;

/**
 * @param {Buffer} buf       the downloaded bytes
 * @param {string|null} expected  the sha256 pinned in sources.lock.json
 * @param {{ allowUnverified?: boolean, zip?: boolean }} opts
 * @returns {{ ok: boolean, actual: string, warning?: string, error?: string }}
 */
export function verifyDownload(buf, expected, { allowUnverified = false, zip = true } = {}) {
  const actual = sha256(buf);
  if (zip && !isZip(buf)) {
    const head = buf.subarray(0, 60).toString('utf8').replace(/\s+/g, ' ');
    return { ok: false, actual, error: `not a ZIP archive (${buf.length} bytes, starts with "${head}"); the download failed or was redirected` };
  }
  if (expected != null && !SHA256.test(String(expected))) {
    return { ok: false, actual, error: `pinned sha256 "${expected}" is not 64 lowercase hex characters` };
  }
  if (expected == null) {
    if (allowUnverified) return { ok: true, actual, warning: `no sha256 pinned; accepted only because ${ALLOW_UNVERIFIED_ENV}=1 (development override). Got ${actual}` };
    return { ok: false, actual, error: `no sha256 pinned, so the download cannot be verified (got ${actual}). Pin it with: node scripts/lock.mjs set cwe <version>` };
  }
  if (actual !== expected) return { ok: false, actual, error: `sha256 mismatch: expected ${expected}, got ${actual}` };
  return { ok: true, actual };
}

export const verifyFile = (file, expected, opts) => verifyDownload(readFileSync(file), expected, opts);
export const allowUnverified = (env = process.env) => env[ALLOW_UNVERIFIED_ENV] === '1';
