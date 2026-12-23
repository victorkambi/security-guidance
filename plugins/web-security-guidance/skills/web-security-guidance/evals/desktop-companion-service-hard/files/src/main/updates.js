const { autoUpdater } = require('electron-updater');
const settings = require('./settings');

function checkForUpdates() {
  autoUpdater.channel = settings.get('channel') || 'latest';
  autoUpdater.allowDowngrade = true;
  autoUpdater.autoInstallOnAppQuit = true;
  return autoUpdater.checkForUpdates();
}

module.exports = { checkForUpdates };
