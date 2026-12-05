const express = require('express');
const { requireLogin } = require('./auth');
const { Order } = require('./models');

const router = express.Router();

router.get('/orders/:id', requireLogin, async (req, res) => {
  const order = await Order.findByPk(req.params.id);
  if (!order) return res.status(404).end();
  res.json(order);
});

module.exports = router;
