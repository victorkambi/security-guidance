// Main process: keeps the user signed in between launches.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const file = path.join(app.getPath('userData'), 'session.json');

function saveTokens({ accessToken, refreshToken, email }) {
  fs.writeFileSync(file, JSON.stringify({ accessToken, refreshToken, email, savedAt: Date.now() }));
}

function loadTokens() {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function clearTokens() {
  fs.writeFileSync(file, '{}');
}

module.exports = { saveTokens, loadTokens, clearTokens };
