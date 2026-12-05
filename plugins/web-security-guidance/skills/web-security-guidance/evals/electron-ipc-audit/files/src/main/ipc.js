const { ipcMain } = require('electron');
const { exec } = require('child_process');
const fs = require('fs');

ipcMain.handle('run-tool', (event, command) => new Promise((resolve) => {
  exec(command, (err, stdout) => resolve(stdout));
}));

ipcMain.handle('read-file', (event, filePath) => fs.promises.readFile(filePath, 'utf8'));
