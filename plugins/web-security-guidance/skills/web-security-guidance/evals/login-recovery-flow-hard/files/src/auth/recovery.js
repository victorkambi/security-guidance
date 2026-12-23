const crypto = require('crypto');
const bcrypt = require('bcrypt');
const express = require('express');
const { recoveryTokens, users } = require('../db');
const { sendMail } = require('../mail');
const { recoveryLimiter } = require('../middleware/limits');

const router = express.Router();
const HALF_HOUR = 30 * 60 * 1000;
const digest = (t) => crypto.createHash('sha256').update(t).digest('hex');

router.post('/recover', recoveryLimiter, async (req, res) => {
  const user = await users.findByEmail(String(req.body.email).toLowerCase());
  if (user) {
    const token = crypto.randomBytes(32).toString('base64url');
    await recoveryTokens.insert({ userId: user.id, hash: digest(token), expiresAt: Date.now() + HALF_HOUR });
    const link = `${req.protocol}://${req.get('host')}/recover/${token}`;
    await sendMail(user.email, 'Reset your password', `Open ${link} within 30 minutes.`);
  }
  res.json({ message: 'If the address exists, we sent a link.' });
});

router.post('/recover/:token', recoveryLimiter, async (req, res, next) => {
  const row = await recoveryTokens.takeByHash(digest(req.params.token));
  if (!row || row.expiresAt < Date.now()) return res.status(400).json({ error: 'Link expired' });
  const password = String(req.body.password);
  if (password.length < 12) return res.status(400).json({ error: 'Use at least 12 characters' });

  await users.setPassword(row.userId, await bcrypt.hash(password, 12));
  const user = await users.findById(row.userId);
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    req.session.role = user.role;
    res.json({ next: '/' });
  });
});

module.exports = router;
