const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('syroDesktop', {
  platform: process.platform,
});

contextBridge.exposeInMainWorld('syroLibraryBackup', {
  start: () => ipcRenderer.invoke('backup:start'),
  write: (name, bytes, firstChunk) => ipcRenderer.invoke('backup:write', name, bytes, firstChunk),
  finish: () => ipcRenderer.invoke('backup:finish'),
  cancel: () => ipcRenderer.invoke('backup:cancel'),
});
