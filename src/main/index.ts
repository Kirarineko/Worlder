import { join } from 'node:path';
import { app, BrowserWindow, Menu } from 'electron';
import { AssistantService } from './assistant/service';
import { errorMessage } from './errors';
import { detectGit } from './git';
import { registerIpc } from './ipc';
import { registerAssetProtocol, registerAssetScheme } from './protocol';
import { SettingsService } from './settings';
import { Workspace } from './workspace';
import { createMainWindow } from './window';

registerAssetScheme();

if (!app.isPackaged && process.env.WORLDER_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.WORLDER_DEBUG_PORT);
}

const hasLock = app.requestSingleInstanceLock();
let mainWindow: BrowserWindow | null = null;
let workspace: Workspace | null = null;
let assistant: AssistantService | null = null;
const state = {
  gitVersion: null as string | null,
  gitExecutable: 'git',
  lastWorldError: null as string | null
};

if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    app.setName('Worlder');
    app.setAppUserModelId('com.worlder.app');
    Menu.setApplicationMenu(null);

    const settings = new SettingsService();
    const git = await detectGit(settings.preferences().git.executable);
    state.gitVersion = git.version;
    state.gitExecutable = git.executable;
    workspace = new Workspace();
    assistant = new AssistantService(workspace, settings, join(__dirname, 'assistant.js'));

    const recent = settings.recentWorlds();
    if (recent[0]) {
      try {
        await workspace.open(recent[0].path);
        state.lastWorldError = null;
      } catch (error) {
        state.lastWorldError = errorMessage(error);
        console.error('Failed to open recent world:', state.lastWorldError);
      }
    }

    registerIpc({ workspace, settings, assistant, state });
    registerAssetProtocol(workspace);

    mainWindow = createMainWindow();
    mainWindow.on('closed', () => {
      mainWindow = null;
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });
    contents.session.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false);
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('will-quit', () => {
    assistant?.dispose();
    workspace?.close();
  });
}