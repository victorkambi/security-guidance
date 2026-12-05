const { BrowserWindow, shell } = require('electron');

function createMainWindow(startUrl) {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false,
    },
  });
  win.loadURL(startUrl); // https://app.example.com, or a link from a notification
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  return win;
}

module.exports = { createMainWindow };
