const { app, BrowserWindow, dialog } = require('electron');
const { spawn, execFile } = require('child_process');
const path = require('path');
const http = require('http');
const net = require('net');

let backendProc = null;
let mainWindow = null;
let backendPort = 8000;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function startBackend(port) {
  const isPackaged = app.isPackaged;
  const userDataDir = app.getPath('userData');
  const env = {
    ...process.env,
    OFFLINE_WORD_DATA_DIR: userDataDir,
    OFFLINE_WORD_PORT: String(port),
  };

  if (isPackaged) {
    const backendDir = path.join(process.resourcesPath, 'backend-bin');
    const backendExe = path.join(backendDir, 'offline-word-backend.exe');
    backendProc = spawn(backendExe, [], {
      cwd: backendDir,
      env,
      windowsHide: true,
    });
  } else {
    const rootDir = path.resolve(__dirname, '..');
    const pythonBin = path.join(rootDir, 'backend', '.venv', 'Scripts', 'python.exe');
    const runServerPy = path.join(rootDir, 'backend', 'run_server.py');
    backendProc = spawn(pythonBin, [runServerPy], {
      cwd: path.join(rootDir, 'backend'),
      env,
      windowsHide: true,
    });
  }

  backendProc.on('error', (err) => {
    dialog.showErrorBox('Offline Word - Backend Error', `Failed to start backend: ${err.message}`);
  });
}

function stopBackend() {
  if (!backendProc || !backendProc.pid) return;
  const pid = backendProc.pid;
  backendProc = null;

  if (process.platform === 'win32') {
    execFile('taskkill', ['/PID', String(pid), '/T', '/F'], () => {});
  } else {
    try {
      process.kill(pid);
    } catch {
      // ignore
    }
  }
}

function waitForBackend(port, cb, retries = 60) {
  http
    .get(`http://127.0.0.1:${port}/api/system/health/`, (res) => {
      if (res.statusCode === 200) {
        cb();
      } else if (retries > 0) {
        setTimeout(() => waitForBackend(port, cb, retries - 1), 300);
      } else {
        dialog.showErrorBox('Offline Word', 'Backend health check failed.');
        app.quit();
      }
    })
    .on('error', () => {
      if (retries > 0) {
        setTimeout(() => waitForBackend(port, cb, retries - 1), 300);
      } else {
        dialog.showErrorBox('Offline Word', 'Backend failed to respond in time.');
        app.quit();
      }
    });
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    title: 'Offline Word',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const distIndex = app.isPackaged
    ? path.join(process.resourcesPath, 'frontend', 'dist', 'index.html')
    : path.resolve(__dirname, '..', 'frontend', 'dist', 'index.html');
  mainWindow.loadFile(distIndex, { query: { apiPort: String(port) } });
}

app.whenReady().then(async () => {
  try {
    backendPort = await findFreePort();
  } catch {
    backendPort = 8000;
  }
  startBackend(backendPort);
  waitForBackend(backendPort, () => createWindow(backendPort));
});

app.on('before-quit', () => {
  stopBackend();
});

app.on('window-all-closed', () => {
  stopBackend();
  if (process.platform !== 'darwin') app.quit();
});
