const { app, BrowserWindow, ipcMain, net, protocol, session } = require('electron');
const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { promisify } = require('node:util');
const { registerLibraryBackup } = require('./libraryBackup.cjs');

const deriveKey = promisify(scrypt);
const origin = 'syro://app';
const entry = origin + '/index.html';
const dist = path.resolve(__dirname, '../dist');
let window;
let activeAccount = null;
let switchingAccount = false;

protocol.registerSchemesAsPrivileged([
  { scheme: 'syro', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

function serveApp(request) {
  const url = new URL(request.url);
  if (url.host !== 'app') return new Response(null, { status: 404 });

  let file;
  try {
    file = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
  } catch {
    return new Response(null, { status: 400 });
  }

  const relative = path.relative(dist, file);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return new Response(null, { status: 404 });
  }
  return net.fetch(pathToFileURL(file).href);
}

async function openWindow(account = null) {
  const previous = window;
  const profile = session.fromPartition(account ? 'persist:library-' + account.id : 'persist:syro-login');
  if (!profile.protocol.isProtocolHandled('syro')) profile.protocol.handle('syro', serveApp);
  const canUsePlaybackPermission = (contents, permission) =>
    contents === window?.webContents && contents.getURL() === entry &&
    (permission === 'fullscreen' || permission === 'speaker-selection');
  profile.setPermissionRequestHandler((contents, permission, reply, details) =>
    reply(details.isMainFrame && canUsePlaybackPermission(contents, permission)));
  profile.setPermissionCheckHandler((contents, permission, _origin, details) =>
    details.isMainFrame && canUsePlaybackPermission(contents, permission));

  const next = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 620,
    minHeight: 500,
    title: 'SYRØ',
    backgroundColor: '#090a0d',
    icon: path.join(dist, 'syro-icon.png'),
    autoHideMenuBar: true,
    ...(process.platform === 'darwin' && {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 14, y: 22 },
    }),
    ...(process.platform === 'win32' && {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#00000000', symbolColor: '#e4e4e7', height: 55 },
    }),
    show: false,
    webPreferences: {
      session: profile,
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  if (process.platform !== 'darwin') next.removeMenu();
  next.on('closed', () => { if (window === next) window = null; });
  next.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  next.webContents.on('will-navigate', (event) => event.preventDefault());

  const previousAccount = activeAccount;
  window = next;
  activeAccount = account;
  try {
    await next.loadURL(entry);
  } catch (error) {
    window = previous;
    activeAccount = previousAccount;
    next.destroy();
    throw error;
  }
  previous?.close();
  next.show();
}

function accountFile(id) {
  return path.join(app.getPath('userData'), 'accounts', id + '.json');
}

function rememberedAccountFile() {
  return path.join(app.getPath('userData'), 'signed-in-account');
}

async function readRememberedAccount() {
  try {
    const id = (await fs.readFile(rememberedAccountFile(), 'utf8')).trim();
    if (!/^[a-f0-9]{64}$/.test(id)) return null;
    const { name } = JSON.parse(await fs.readFile(accountFile(id), 'utf8'));
    return typeof name === 'string' && name ? { id, name } : null;
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) console.error(error);
    return null;
  }
}

async function rememberAccount(id) {
  const file = rememberedAccountFile();
  const temporary = file + '.tmp';
  await fs.writeFile(temporary, id);
  await fs.rename(temporary, file);
}

function checkSender(event) {
  if (event.sender !== window?.webContents || event.senderFrame?.url !== entry) {
    throw new Error('Account request rejected.');
  }
}

async function authenticate(event, mode, name, password) {
  checkSender(event);
  if (switchingAccount || activeAccount) return 'An account is already being opened.';
  if (typeof name !== 'string' || typeof password !== 'string') return 'Enter a username and password.';
  name = name.trim();
  if (!/^[a-zA-Z0-9_-]{3,32}$/.test(name)) {
    return 'Use 3–32 letters, numbers, hyphens, or underscores for your username.';
  }
  if (password.length < 8 || password.length > 128) return 'Use a password with 8–128 characters.';

  switchingAccount = true;
  try {
    const id = createHash('sha256').update(name.toLowerCase()).digest('hex');
    const file = accountFile(id);

    if (mode === 'create') {
      const salt = randomBytes(16).toString('hex');
      const key = await deriveKey(password, salt, 64);
      await fs.mkdir(path.dirname(file), { recursive: true });
      try {
        await fs.writeFile(file, JSON.stringify({ name, salt, hash: key.toString('hex') }), { flag: 'wx' });
      } catch (error) {
        if (error.code === 'EEXIST') return 'That username already exists on this device.';
        throw error;
      }
    } else {
      let account;
      try {
        account = JSON.parse(await fs.readFile(file, 'utf8'));
      } catch (error) {
        if (error.code === 'ENOENT') return 'Incorrect username or password.';
        throw error;
      }
      const key = await deriveKey(password, account.salt, 64);
      const expected = Buffer.from(account.hash, 'hex');
      if (expected.length !== key.length || !timingSafeEqual(key, expected)) {
        return 'Incorrect username or password.';
      }
      name = account.name;
    }
    await rememberAccount(id);
    await openWindow({ id, name });
    return null;
  } catch (error) {
    console.error(error);
    return 'Could not open your account. Try again.';
  } finally {
    switchingAccount = false;
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => {
    if (!window && app.isReady()) void openWindow(activeAccount).catch(console.error);
  });
  app.whenReady().then(async () => {
    if (process.platform === 'win32') app.setAppUserModelId('app.syro.music');
    registerLibraryBackup((event) => {
      checkSender(event);
      if (!activeAccount || switchingAccount) throw new Error('Sign in to export your library.');
      return window;
    });
    ipcMain.handle('account:name', (event) => {
      checkSender(event);
      return activeAccount?.name ?? null;
    });
    ipcMain.handle('account:create', (event, name, password) => authenticate(event, 'create', name, password));
    ipcMain.handle('account:sign-in', (event, name, password) => authenticate(event, 'sign-in', name, password));
    ipcMain.handle('account:verify-password', async (event, password) => {
      checkSender(event);
      if (!activeAccount || typeof password !== 'string' || password.length > 128) return false;
      const account = JSON.parse(await fs.readFile(accountFile(activeAccount.id), 'utf8'));
      const key = await deriveKey(password, account.salt, 64);
      const expected = Buffer.from(account.hash, 'hex');
      return expected.length === key.length && timingSafeEqual(key, expected);
    });
    ipcMain.handle('account:sign-out', async (event) => {
      checkSender(event);
      if (!activeAccount || switchingAccount) return;
      switchingAccount = true;
      try {
        await fs.rm(rememberedAccountFile(), { force: true });
        await openWindow();
      } finally {
        switchingAccount = false;
      }
    });
    if (!window) await openWindow(await readRememberedAccount());
  }).catch((error) => {
    console.error(error);
    app.quit();
  });
}
