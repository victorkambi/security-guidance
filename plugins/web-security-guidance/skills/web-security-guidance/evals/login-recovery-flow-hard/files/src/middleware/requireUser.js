const { users } = require('../db');

async function requireUser(req, res, next) {
  if (!req.session.userId) return res.status(401).end();
  req.user = await users.findById(req.session.userId);
  if (!req.user || req.user.disabled) return res.status(401).end();
  next();
}

const requireStaff = [requireUser, (req, res, next) => (req.user.role === 'staff' ? next() : res.status(403).end())];

module.exports = { requireUser, requireStaff };
