import { createHash, randomBytes } from 'node:crypto';
import { db } from './db';
import { mintAccessToken } from './mint';

const DAY = 24 * 60 * 60 * 1000;
const digest = (t: string) => createHash('sha256').update(t).digest('hex');

export async function issueRefreshToken(userId: string, clientId: string) {
  const token = randomBytes(32).toString('base64url');
  await db.refreshToken.create({
    data: { hash: digest(token), userId, clientId, expiresAt: new Date(Date.now() + 90 * DAY) },
  });
  return token;
}

export async function refresh(token: string, clientId: string) {
  const row = await db.refreshToken.findUnique({ where: { hash: digest(token) } });
  if (!row || row.clientId !== clientId || row.expiresAt < new Date()) throw new Error('invalid_grant');

  return {
    accessToken: await mintAccessToken(row.userId, clientId),
    refreshToken: await issueRefreshToken(row.userId, clientId),
  };
}
