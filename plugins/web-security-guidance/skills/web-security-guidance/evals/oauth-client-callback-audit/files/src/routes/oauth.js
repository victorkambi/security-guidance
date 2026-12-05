const express = require('express');
const { exchangeCode, findOrCreateUser } = require('../oauth-client');

const router = express.Router();

router.get('/login/example', (req, res) => {
  const url = new URL('https://id.example.com/authorize');
  url.searchParams.set('client_id', process.env.CLIENT_ID);
  url.searchParams.set('redirect_uri', 'https://app.example.org/oauth/callback');
  url.searchParams.set('response_type', 'code');
  res.redirect(url.toString());
});

router.get('/oauth/callback', async (req, res) => {
  const tokens = await exchangeCode(req.query.code);
  req.session.userId = (await findOrCreateUser(tokens)).id;
  res.redirect(req.query.next || '/');
});

module.exports = router;
