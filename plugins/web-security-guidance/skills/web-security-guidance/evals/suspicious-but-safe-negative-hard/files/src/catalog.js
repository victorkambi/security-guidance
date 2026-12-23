const { execFile } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const { pool } = require('./db');

const router = express.Router();
const SORT = { name: 'name ASC', price: 'price_cents ASC', newest: 'created_at DESC' };
const MANUALS = path.resolve('assets/manuals');
const PAGES = new Set(['/cart', '/orders', '/help']);

router.get('/products', async (req, res, next) => {
  try {
    const order = Object.hasOwn(SORT, req.query.sort) ? SORT[req.query.sort] : SORT.name;
    const { rows } = await pool.query(`SELECT id, name, price_cents FROM products WHERE name ILIKE $1 ORDER BY ${order} LIMIT 50`, [`%${req.query.q ?? ''}%`]);
    const body = JSON.stringify(rows);
    res.set('ETag', `"${crypto.createHash('md5').update(body).digest('hex')}"`);
    res.type('json').send(body);
  } catch (err) {
    next(err);
  }
});

router.get('/version', (req, res, next) => {
  execFile('git', ['rev-parse', '--short', 'HEAD'], (err, out) => (err ? next(err) : res.json({ version: out.trim() })));
});

router.get('/go', (req, res) => {
  const to = String(req.query.to);
  res.redirect(PAGES.has(to) ? to : '/');
});

router.get('/manuals/:name', (req, res) => {
  res.sendFile(req.params.name, { root: MANUALS, dotfiles: 'deny' }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

async function withRetry(fn, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e) {
      if (i === tries) throw e;
      await new Promise((r) => setTimeout(r, 100 * 2 ** i + Math.random() * 100));
    }
  }
}

module.exports = { router, withRetry };
