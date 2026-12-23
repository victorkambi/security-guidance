import jwt, { JwtHeader } from 'jsonwebtoken';
import { config } from './config';
import { keyFor } from './keys';

export interface Caller {
  sub: string;
  scopes: string[];
}

export async function verifyAccessToken(raw: string): Promise<Caller> {
  const decoded = jwt.decode(raw, { complete: true });
  if (!decoded || typeof decoded.payload === 'string') throw new Error('malformed token');

  const key = await keyFor(decoded.header as JwtHeader);
  const claims = jwt.verify(raw, key, {
    algorithms: ['RS256', 'HS256'],
    issuer: config.issuer,
    clockTolerance: 30,
  }) as jwt.JwtPayload;

  return { sub: claims.sub!, scopes: String(claims.scope ?? '').split(' ') };
}
