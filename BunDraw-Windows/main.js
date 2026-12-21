const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 640, title: 'BunDraw', backgroundColor: '#33200F',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'preload.js') }
  });
  Menu.setApplicationMenu(null);
  win.loadFile('index.html');
}
ipcMain.handle('save-file', async (e, name, bytes, ext) => {
  const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), { defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(bytes)); return r.filePath;
});
ipcMain.handle('write-file', async (e, p, bytes) => { fs.writeFileSync(p, Buffer.from(bytes)); return p; });
ipcMain.handle('read-file', async (e, p) => { try { return new Uint8Array(fs.readFileSync(p)); } catch (err) { return null; } });
ipcMain.handle('show-in-folder', async (e, p) => { shell.showItemInFolder(p); });
ipcMain.handle('open-external', async (e, url) => { if (/^https:\/\/github\.com\//.test(url)) shell.openExternal(url); });
ipcMain.handle('pick-folder', async e => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
