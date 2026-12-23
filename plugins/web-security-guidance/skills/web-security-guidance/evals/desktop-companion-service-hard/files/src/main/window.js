const path = require('path');
const { BrowserWindow, shell } = require('electron');

let win;
function createWindow() {
  win = new BrowserWindow({
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).protocol === 'https:') shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

const openItem = (id) => win.webContents.send('open-item', id);
const signIn = () => win.webContents.send('sign-in');

module.exports = { createWindow, openItem, signIn };
