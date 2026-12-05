const express = require('express');
const { verifyAccessToken } = require('./tokens');

const app = express();
app.use(express.json());

app.use(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    req.user = await verifyAccessToken(token); // jose.jwtVerify with RS256, issuer and audience
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
});

app.post('/v1/transfers', async (req, res) => {
  const transfer = await createTransfer(req.user.id, req.body);
  res.status(201).json(transfer);
});

app.listen(8080);
