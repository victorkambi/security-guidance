const { sessions } = require('./sessions');

// Sets req.user = { id, accountId, role } from the server-side session.
async function requireUser(req, res, next) {
  const user = await sessions.userFor(req);
  if (!user) return res.status(401).end();
  req.user = user;
  next();
}

module.exports = { requireUser };
