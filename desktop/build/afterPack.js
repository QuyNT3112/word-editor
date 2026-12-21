const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const iconPath = path.resolve(__dirname, 'icon.ico');
  if (!fs.existsSync(exePath) || !fs.existsSync(iconPath)) return;

  const cacheDir = path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache', 'winCodeSign');
  if (!fs.existsSync(cacheDir)) return;

  for (const entry of fs.readdirSync(cacheDir)) {
    const rcedit = path.join(cacheDir, entry, 'rcedit-x64.exe');
    if (fs.existsSync(rcedit)) {
      execFileSync(rcedit, [exePath, '--set-icon', iconPath], { stdio: 'inherit' });
      return;
    }
  }
};
