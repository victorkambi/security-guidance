const express = require('express');
const session = require('express-session');

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { sameSite: 'none', secure: true, httpOnly: true },
}));

app.get('/search', (req, res) => {
  res.send('<h1>Results for ' + req.query.q + '</h1>');
});

app.post('/account/email', (req, res) => {
  if (!req.session.userId) return res.status(401).end();
  updateEmail(req.session.userId, req.body.email);
  res.redirect('/account');
});

module.exports = app;
