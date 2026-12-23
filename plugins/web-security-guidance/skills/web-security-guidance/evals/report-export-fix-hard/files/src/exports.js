const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');
const { pool } = require('./db');
const { requireUser } = require('./auth');

const router = express.Router();
const EXPORT_DIR = path.resolve('var/exports');
const COLUMNS = ['id', 'customer_name', 'note', 'amount', 'created_at'];

function toCsv(rows, columns) {
  const cell = (v) => `"${String(v ?? '')}"`;
  return [columns.join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n');
}

// POST /exports { accountId, columns?: string[], sort?: string, from: date }
router.post('/exports', requireUser, async (req, res) => {
  const { accountId, columns = COLUMNS, sort = 'created_at', from } = req.body;
  const sql = `SELECT ${columns.join(', ')} FROM invoices
               WHERE account_id = $1 AND created_at >= $2 ORDER BY ${sort}`;
  const { rows } = await pool.query(sql, [accountId, from]);

  const id = randomUUID();
  await fs.writeFile(path.join(EXPORT_DIR, `${id}.csv`), toCsv(rows, columns));
  await pool.query('INSERT INTO exports (id, account_id, created_by) VALUES ($1, $2, $3)', [id, accountId, req.user.id]);
  res.status(201).json({ id });
});

// GET /exports/:id
router.get('/exports/:id', requireUser, async (req, res) => {
  const { rows } = await pool.query('SELECT id, account_id FROM exports WHERE id = $1', [req.params.id]);
  if (!rows.length) return res.status(404).end();
  res.download(path.join(EXPORT_DIR, `${rows[0].id}.csv`), 'export.csv');
});

module.exports = router;
