const { app, BrowserWindow, shell, dialog, Menu, Tray, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { spawn } = require('node:child_process');

const appRoot = app.isPackaged
  ? path.dirname(process.execPath)
  : path.resolve(__dirname, '..', '..');
const baseUrl = 'http://127.0.0.1:8787/';
const nodePath = path.join(appRoot, 'node.exe');
const logDir = path.join(appRoot, 'logs');
const logPath = path.join(logDir, 'electron.log');

let mainWindow = null;
let tray = null;
let server = null;
let ownsServer = false;
let quitting = false;
let trayHintShown = false;

function log(line) {
  try {
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(logPath, new Date().toISOString() + ' ' + line + '\n');
  } catch {}
}

function health(timeout = 700) {
  return new Promise((resolve) => {
    const request = http.get(baseUrl + 'api/health', { timeout }, (response) => {
      response.resume();
      resolve(response.statusCode === 200);
    });
    request.on('timeout', () => { request.destroy(); resolve(false); });
    request.on('error', () => resolve(false));
  });
}

async function waitForServer() {
  for (let i = 0; i < 100; i += 1) {
    if (await health()) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

async function startServer() {
  if (await health()) return true;
  if (!fs.existsSync(nodePath)) {
    dialog.showErrorBox('FPE', '找不到 node.exe。请将 FPE.exe、node.exe、dist、skills、data 放在同一目录。');
    return false;
  }
  fs.mkdirSync(logDir, { recursive: true });
  const out = fs.openSync(logPath, 'a');
  server = spawn(nodePath, [path.join('dist', 'server', 'index.js')], {
    cwd: appRoot,
    windowsHide: true,
    stdio: ['ignore', out, out]
  });
  ownsServer = true;
  server.on('error', (error) => log('server error: ' + error.message));
  return await waitForServer();
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray() {
  try {
    const iconPath = path.join(appRoot, 'app.ico');
    const image = nativeImage.createFromPath(iconPath);
    tray = new Tray(image.isEmpty() ? iconPath : image.resize({ width: 16, height: 16 }));
    tray.setToolTip('FPE · 全流程工程工作台');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '打开 FPE', click: showMainWindow },
      { label: '在浏览器打开', click: () => { shell.openExternal(baseUrl); } },
      { type: 'separator' },
      { label: '退出 FPE', click: () => { quitting = true; app.quit(); } }
    ]));
    tray.on('click', showMainWindow);
    tray.on('double-click', showMainWindow);
    log('tray created');
  } catch (error) {
    tray = null;
    log('tray create failed: ' + error.message);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    backgroundColor: '#0b0d0f',
    title: 'FPE · 全流程工程工作台',
    icon: path.join(appRoot, 'app.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  Menu.setApplicationMenu(null);
  mainWindow.setMenuBarVisibility(false);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(baseUrl)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    if (!tray) {
      quitting = true;
      app.quit();
      return;
    }
    mainWindow.hide();
    log('window hidden to tray');
    if (!trayHintShown) {
      trayHintShown = true;
      try {
        tray.displayBalloon({
          title: 'FPE 仍在运行',
          content: '点击托盘图标重新打开；右击托盘图标可真正退出。'
        });
      } catch {}
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });

  (async () => {
    const ready = await startServer();
    if (!ready) {
      dialog.showErrorBox('FPE', '本地服务启动失败，请查看 logs/electron.log。');
      app.quit();
      return;
    }
    await mainWindow.loadURL(baseUrl);
  })();
}

const lock = app.requestSingleInstanceLock();
if (!lock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    createWindow();
    createTray();
    app.on('activate', () => {
      showMainWindow();
    });
  });
}

app.on('before-quit', () => {
  quitting = true;
  if (tray) {
    try { tray.destroy(); } catch {}
    tray = null;
  }
  if (ownsServer && server && !server.killed) {
    try { server.kill(); } catch {}
  }
});

app.on('window-all-closed', () => {
  // Keep running in the tray. The explicit tray menu is the only normal quit path.
  if (quitting) app.quit();
});
