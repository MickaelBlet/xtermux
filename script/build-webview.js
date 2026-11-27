// Bundles the webview (src/webview) into media/webview.js.
const esbuild = require('esbuild');
const path = require('path');

const watch = process.argv.includes('--watch');
const root = path.join(__dirname, '..');

const options = {
  entryPoints: [path.join(root, 'src', 'webview', 'main.ts')],
  outfile: path.join(root, 'media', 'webview.js'),
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
};

if (watch) {
  esbuild.context(options).then((ctx) => ctx.watch());
} else {
  esbuild.build(options).catch(() => process.exit(1));
}
