const { app, BrowserWindow } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const http = require('http');

let backendProc = null;
let mainWindow = null;

function startBackend() {
  const isPackaged = app.isPackaged;
  const rootDir = isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const pythonBin = isPackaged
    ? 'python'
    : path.join(rootDir, 'backend', '.venv', 'Scripts', 'python.exe');
  const managePy = path.join(rootDir, 'backend', 'manage.py');

  backendProc = spawn(pythonBin, [managePy, 'runserver', '127.0.0.1:8000', '--noreload'], {
    cwd: path.join(rootDir, 'backend'),
    windowsHide: true,
  });
}

function waitForBackend(cb, retries = 30) {
  http
    .get('http://127.0.0.1:8000/api/system/health/', (res) => {
      if (res.statusCode === 200) cb();
      else if (retries > 0) setTimeout(() => waitForBackend(cb, retries - 1), 300);
    })
    .on('error', () => {
      if (retries > 0) setTimeout(() => waitForBackend(cb, retries - 1), 300);
    });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    title: 'Offline Word',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const distIndex = path.resolve(__dirname, '..', 'frontend', 'dist', 'index.html');
  mainWindow.loadFile(distIndex);
}

app.whenReady().then(() => {
  startBackend();
  waitForBackend(createWindow);
});

app.on('window-all-closed', () => {
  if (backendProc) backendProc.kill();
  if (process.platform !== 'darwin') app.quit();
});
