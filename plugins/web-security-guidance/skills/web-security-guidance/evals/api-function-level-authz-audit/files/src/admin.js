const express = require('express');
const { requireUser } = require('./auth');
const { User } = require('./models');

const router = express.Router();

router.get('/admin/users', requireUser, async (req, res) => {
  res.json(await User.findAll());
});

router.post('/admin/users/:id/role', requireUser, async (req, res) => {
  await User.update({ role: req.body.role }, { where: { id: req.params.id } });
  res.status(204).end();
});

module.exports = router;
