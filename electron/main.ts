import path from 'node:path';
import { app, BrowserWindow, ipcMain } from 'electron';
import { posRedis } from './redis';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    title: 'F.I Marketing — Desktop POS & Delivery Management',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('pos:redisHealth', async () => {
    return posRedis.connect();
  });

  ipcMain.handle('pos:loadState', async () => {
    return posRedis.loadState();
  });

  ipcMain.handle('pos:saveState', async (_event, state: Record<string, unknown>) => {
    return posRedis.saveState(state);
  });

  ipcMain.handle('pos:nextReceiptSeq', async () => {
    return posRedis.nextReceiptSeq();
  });

  ipcMain.handle('pos:printReceipt', async () => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable' };
    return new Promise((resolve) => {
      mainWindow?.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
        resolve({ ok: success, error: failureReason || undefined });
      });
    });
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', async () => {
  await posRedis.disconnect();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
