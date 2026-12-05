const express = require('express');
const { pool } = require('./db');

const router = express.Router();

router.get('/users', async (req, res) => {
  const name = req.query.name;
  const result = await pool.query("SELECT id, email FROM users WHERE name = '" + name + "'");
  res.json(result.rows);
});

module.exports = router;
