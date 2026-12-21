const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('native', {
  saveFile: (name, bytes, ext) => ipcRenderer.invoke('save-file', name, bytes, ext),
  readFile: p => ipcRenderer.invoke('read-file', p),
  showInFolder: p => ipcRenderer.invoke('show-in-folder', p),
  openExternal: u => ipcRenderer.invoke('open-external', u),
  writeFile: (p, b) => ipcRenderer.invoke('write-file', p, b),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  pathFor: file => { try { return webUtils.getPathForFile(file); } catch (e) { return ''; } }
});
