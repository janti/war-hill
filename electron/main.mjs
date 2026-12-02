// Desktop shell: serves the built game from dist/ over app://, so it needs no server and no network.
import { app, BrowserWindow, Menu, net, protocol, session } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
// Tests point this at a temporary folder so they never touch a real campaign.
if (process.env.WARHILL_DATA) app.setPath('userData', process.env.WARHILL_DATA);

// A standard, secure scheme gives a stable origin: LocalStorage saves survive updates and moving the exe.
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let win = null;
function open() {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 960, minHeight: 540, useContentSize: true, show: false, fullscreen: true, autoHideMenuBar: true, backgroundColor: '#4c6478', title: 'War Hill',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, autoplayPolicy: 'no-user-gesture-required', devTools: !app.isPackaged },
  });
  win.once('ready-to-show', () => { win.show(); win.focus(); });
  win.on('closed', () => { win = null; });
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || i.isAutoRepeat) return;
    if (i.key === 'F11' || (i.alt && i.key === 'Enter')) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // The game never leaves its own page.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) e.preventDefault(); });
  void win.loadURL('app://game/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit(); // two windows would overwrite each other's save
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_w, _p, done) => done(false));
    protocol.handle('app', (req) => {
      const file = path.normalize(path.join(root, decodeURIComponent(new URL(req.url).pathname)));
      if (!file.startsWith(root + path.sep)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).href);
    });
    open();
  });
}
