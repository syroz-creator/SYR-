const { dialog, ipcMain } = require('electron');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const chunkSize = 4 * 1024 * 1024;
const mediaPath = /^media\/(?:0|[1-9][0-9]*)\.[a-z0-9]{1,8}$/;

function registerLibraryBackup(getAccountWindow) {
  const exports = new Map();

  async function discard(sender, job) {
    exports.delete(sender);
    sender.removeListener('destroyed', job.abandon);
    if (job.staging) await fs.rm(job.staging, { recursive: true, force: true });
  }

  ipcMain.handle('backup:start', async (event) => {
    const window = getAccountWindow(event);
    const sender = event.sender;
    if (exports.has(sender)) throw new Error('A library export is already in progress.');
    const job = { busy: true, staging: null, destination: null, files: new Set() };
    job.abandon = () => {
      if (!job.busy) void discard(sender, job).catch(console.error);
    };
    exports.set(sender, job);
    sender.once('destroyed', job.abandon);
    try {
      const result = await dialog.showOpenDialog(window, {
        title: 'Choose where to export the SYRØ library',
        buttonLabel: 'Export Library',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || sender.isDestroyed()) return false;
      const parent = result.filePaths[0];
      job.staging = await fs.mkdtemp(path.join(parent, '.syro-backup-'));
      await fs.mkdir(path.join(job.staging, 'media'));
      const date = new Date().toISOString().slice(0, 10);
      job.destination = path.join(parent, `SYRO Library ${date} ${randomUUID().slice(0, 8)}`);
      return !sender.isDestroyed();
    } finally {
      job.busy = false;
      if (!job.destination || sender.isDestroyed()) await discard(sender, job);
    }
  });

  function handle(name, action) {
    ipcMain.handle('backup:' + name, async (event, ...args) => {
      getAccountWindow(event);
      const sender = event.sender;
      const job = exports.get(sender);
      if (!job || job.busy) throw new Error('No library export is ready.');
      job.busy = true;
      try {
        return await action(job, ...args);
      } finally {
        job.busy = false;
        if (sender.isDestroyed() || !job.staging) await discard(sender, job);
      }
    });
  }

  handle('write', async (job, name, bytes, firstChunk) => {
    if (typeof name !== 'string' || (name !== 'manifest.json' && !mediaPath.test(name)) ||
        !(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > chunkSize ||
        typeof firstChunk !== 'boolean') throw new Error('Invalid backup file.');

    if (firstChunk === job.files.has(name)) throw new Error('Invalid backup file order.');
    await fs.writeFile(path.join(job.staging, name), bytes, { flag: firstChunk ? 'wx' : 'a' });
    job.files.add(name);
  });

  handle('finish', async (job) => {
    await fs.access(path.join(job.staging, 'manifest.json'));
    await fs.rename(job.staging, job.destination);
    job.staging = null;
    return job.destination;
  });

  handle('cancel', async (job) => {
    await fs.rm(job.staging, { recursive: true, force: true });
    job.staging = null;
  });
}

module.exports = { registerLibraryBackup };
