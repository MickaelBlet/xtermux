// Copies runtime CSS/fonts into media/vendor for the webview.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'media', 'vendor');
const files = ['@xterm/xterm/css/xterm.css', '@vscode/codicons/dist/codicon.css', '@vscode/codicons/dist/codicon.ttf'];

fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) {
  fs.rmSync(path.join(out, f));
}
for (const f of files) {
  fs.copyFileSync(path.join(root, 'node_modules', f), path.join(out, path.basename(f)));
}
