const { app, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');

const file = path.join(app.getPath('userData'), 'session.bin');

function saveRefreshToken(token) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('OS secure storage unavailable');
  fs.writeFileSync(file, safeStorage.encryptString(token), { mode: 0o600 });
}

function loadRefreshToken() {
  if (!fs.existsSync(file)) return null;
  return safeStorage.decryptString(fs.readFileSync(file));
}

module.exports = { saveRefreshToken, loadRefreshToken };
