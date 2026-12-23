import { createPublicKey } from 'node:crypto';
import type { JwtHeader } from 'jsonwebtoken';
import { config } from './config';

const cache = new Map<string, string>();

export async function keyFor(header: JwtHeader): Promise<string> {
  const url = header.jku ?? config.jwksUrl;
  const id = `${url}#${header.kid}`;
  const hit = cache.get(id);
  if (hit) return hit;

  const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
  const { keys } = await res.json();
  const jwk = keys.find((k: { kid: string }) => k.kid === header.kid);
  if (!jwk) throw new Error('unknown key');

  const pem = createPublicKey({ key: jwk, format: 'jwk' }).export({ type: 'spki', format: 'pem' }).toString();
  cache.set(id, pem);
  return pem;
}
