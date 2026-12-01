import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { IPC } from '../shared/ipc';

export function createMainWindow(): BrowserWindow {
  const isWindows = process.platform === 'win32';
  const isMac = process.platform === 'darwin';
  const isLinux = process.platform === 'linux';

  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    show: false,
    backgroundColor: '#1c1c1e',
    title: 'Worlder',
    icon: join(app.getAppPath(), 'resources', 'icon.png'),
    ...(isLinux ? { frame: false } : { titleBarStyle: 'hidden' as const }),
    ...(isWindows
      ? {
          titleBarOverlay: {
            color: '#2c2c2e',
            symbolColor: '#f2f2f4',
            height: 36
          }
        }
      : {}),
    ...(isMac
      ? {
          trafficLightPosition: { x: 16, y: 15 },
          vibrancy: 'under-window' as const
        }
      : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: true
    }
  });

  window.once('ready-to-show', () => {
    window.show();
  });

  const sendWindowState = () => {
    if (!window.isDestroyed()) {
      window.webContents.send(IPC.eventWindowState, {
        maximized: window.isMaximized()
      });
    }
  };
  window.on('maximize', sendWindowState);
  window.on('unmaximize', sendWindowState);
  window.on('enter-full-screen', sendWindowState);
  window.on('leave-full-screen', sendWindowState);
  window.webContents.on('did-finish-load', sendWindowState);

  let allowClose = false;
  let waitingForClose = false;
  window.on('close', (event) => {
    if (allowClose || window.webContents.isDestroyed()) {
      return;
    }
    event.preventDefault();
    if (waitingForClose) {
      return;
    }
    waitingForClose = true;
    window.webContents.send(IPC.eventBeforeClose);
    const onReady = () => {
      clearTimeout(timeout);
      ipcMain.removeListener(IPC.closeReady, onReady);
      allowClose = true;
      window.close();
    };
    const timeout = setTimeout(() => {
      ipcMain.removeListener(IPC.closeReady, onReady);
      allowClose = true;
      window.close();
    }, 2500);
    ipcMain.once(IPC.closeReady, onReady);
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (url !== window.webContents.getURL()) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url);
      }
    }
  });

  window.webContents.on('before-input-event', (event, input) => {
    if (!app.isPackaged && input.type === 'keyDown') {
      if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
        window.webContents.toggleDevTools();
        event.preventDefault();
      }
      if (input.control && input.key.toLowerCase() === 'r') {
        window.webContents.reload();
        event.preventDefault();
      }
    }
  });

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    void window.loadURL(devUrl);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return window;
}