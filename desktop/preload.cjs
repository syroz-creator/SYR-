const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('syroDesktop', {
  platform: process.platform,
  accountName: () => ipcRenderer.invoke('account:name'),
  createAccount: (name, password) => ipcRenderer.invoke('account:create', name, password),
  signIn: (name, password) => ipcRenderer.invoke('account:sign-in', name, password),
  verifyPassword: (password) => ipcRenderer.invoke('account:verify-password', password),
  signOut: () => ipcRenderer.invoke('account:sign-out'),
});

contextBridge.exposeInMainWorld('syroLibraryBackup', {
  start: () => ipcRenderer.invoke('backup:start'),
  write: (name, bytes, firstChunk) => ipcRenderer.invoke('backup:write', name, bytes, firstChunk),
  finish: () => ipcRenderer.invoke('backup:finish'),
  cancel: () => ipcRenderer.invoke('backup:cancel'),
});
