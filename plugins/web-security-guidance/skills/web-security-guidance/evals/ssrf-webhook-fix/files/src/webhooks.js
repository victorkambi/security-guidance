const express = require('express');
const router = express.Router();

router.post('/webhooks/test', async (req, res) => {
  const response = await fetch(req.body.url, { method: 'POST', body: JSON.stringify({ ping: true }) });
  res.json({ status: response.status, body: await response.text() });
});

module.exports = router;
