const { app, BrowserWindow, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { registerLibraryBackup } = require('./libraryBackup.cjs');

const origin = 'syro://app';
const entry = origin + '/index.html';
const dist = path.resolve(__dirname, '../dist');
let window;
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

async function openWindow() {
  const profile = session.fromPartition('persist:local-music');
  profile.webRequest.onBeforeRequest({urls: ['http://*/*','https://*/*','ws://*/*','wss://*/*']}, (_request, callback) => callback({ cancel: true }));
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

  window = next;
  try {
    await next.loadURL(entry);
  } catch (error) {
    window = null;
    next.destroy();
    throw error;
  }
  next.show();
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
    if (!window && app.isReady()) void openWindow().catch(console.error);
  });
  app.whenReady().then(async () => {
    if (process.platform === 'win32') app.setAppUserModelId('app.syro.music');
    registerLibraryBackup((event) => {
      if (!window || event.sender !== window.webContents || event.senderFrame?.url !== entry) {
        throw new Error('Backup request rejected.');
      }
      return window;
    });
    if (!window) await openWindow();
  }).catch((error) => {
    console.error(error);
    app.quit();
  });
}
