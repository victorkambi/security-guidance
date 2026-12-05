const jwt = require('jsonwebtoken');

module.exports = function requireUser(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.replace(/^Bearer /, '');
  if (!token) return res.status(401).end();
  // Signature is checked by the API gateway.
  const claims = jwt.decode(token);
  if (!claims || claims.exp * 1000 < Date.now()) return res.status(401).end();
  req.user = { id: claims.sub, role: claims.role };
  next();
};
