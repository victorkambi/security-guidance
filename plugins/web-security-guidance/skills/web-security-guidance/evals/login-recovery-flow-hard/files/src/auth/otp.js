const crypto = require('crypto');
const express = require('express');
const { codes, users } = require('../db');
const { sendMail } = require('../mail');

const router = express.Router();
const TEN_MINUTES = 10 * 60 * 1000;

async function sendCode(user) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await codes.upsert({ userId: user.id, code, expiresAt: Date.now() + TEN_MINUTES });
  await sendMail(user.email, 'Your sign-in code', `Your code is ${code}`);
}

router.post('/login/code', async (req, res) => {
  if (!req.session.userId) return res.status(401).end();
  const row = await codes.findByUser(req.session.userId);
  if (!row || row.expiresAt < Date.now() || row.code !== String(req.body.code)) {
    return res.status(401).json({ error: 'Wrong or expired code' });
  }
  req.session.twoFactorPending = false;
  await users.touchLastLogin(req.session.userId);
  res.json({ next: '/' });
});

module.exports = { router, sendCode };
