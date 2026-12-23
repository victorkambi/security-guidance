const express = require('express');
const bcrypt = require('bcrypt');
const { users } = require('../db');
const { sendCode } = require('./otp');
const { loginLimiter } = require('../middleware/limits');

const router = express.Router();
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

router.post('/login', loginLimiter, async (req, res, next) => {
  const user = await users.findByEmail(String(req.body.email).toLowerCase());
  const ok = await bcrypt.compare(String(req.body.password), user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Invalid email or password' });

  req.session.regenerate(async (err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    req.session.role = user.role;
    if (user.twoFactor) {
      req.session.twoFactorPending = true;
      await sendCode(user);
      return res.json({ next: '/login/code' });
    }
    res.json({ next: '/' });
  });
});

module.exports = router;
