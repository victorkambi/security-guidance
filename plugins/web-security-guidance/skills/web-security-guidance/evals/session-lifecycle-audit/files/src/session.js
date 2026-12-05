const express = require('express');
const session = require('express-session');
const { checkPassword } = require('./users');

const router = express.Router();
router.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: true,
  cookie: { secure: true, httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 },
}));

router.post('/login', async (req, res) => {
  const user = await checkPassword(req.body.email, req.body.password);
  if (!user) return res.status(401).end();
  req.session.userId = user.id;
  res.redirect('/');
});

router.post('/logout', (req, res) => {
  res.clearCookie('connect.sid');
  res.redirect('/login');
});

module.exports = router;
