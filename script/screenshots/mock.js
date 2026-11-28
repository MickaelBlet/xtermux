// Fake extension host for the screenshot harness: stands in for `acquireVsCodeApi()` and replays
// scripted shell output (with VS Code shell integration sequences) into each spawned pane.
// The scenario comes from `window.__SHOT__` (set by shoot.mjs): { config, snapshot, panes: [contentName...] }.
(function () {
  const ESC = '\x1b';
  const OSC = (s) => `${ESC}]${s}\x07`;
  const NONCE = 'shot';
  const HOME = '/home/dev';
  const c = {
    reset: `${ESC}[0m`,
    bold: `${ESC}[1m`,
    dim: `${ESC}[2m`,
    red: `${ESC}[31m`,
    green: `${ESC}[32m`,
    yellow: `${ESC}[33m`,
    blue: `${ESC}[34m`,
    magenta: `${ESC}[35m`,
    cyan: `${ESC}[36m`,
    gray: `${ESC}[90m`,
    bred: `${ESC}[91m`,
    bgreen: `${ESC}[92m`,
    byellow: `${ESC}[93m`,
    bblue: `${ESC}[94m`,
    bcyan: `${ESC}[96m`,
  };
  const nl = (lines) => lines.join('\r\n');
  const short = (cwd) => (cwd.startsWith(HOME) ? '~' + cwd.slice(HOME.length) : cwd);

  function prompt(cwd, opts = {}) {
    const host = opts.host ?? 'workstation';
    const branch = opts.branch === undefined ? 'main' : opts.branch;
    const git = branch ? ` ${c.magenta}(${branch})${c.reset}` : '';
    return (
      OSC(`7;file://${host}${cwd}`) +
      OSC(`633;P;Cwd=${cwd}`) +
      OSC('633;A') +
      `${c.bgreen}dev@${host}${c.reset} ${c.bblue}${short(cwd)}${c.reset}${git} ${c.bold}$${c.reset} ` +
      OSC('633;B')
    );
  }

  /** One finished command: echo, executed, output, exit code. */
  function cmd(cwd, line, output, exit = 0, opts = {}) {
    return (
      prompt(cwd, opts) +
      line +
      OSC(`633;E;${line.replace(/;/g, '\\x3b')};${NONCE}`) +
      OSC('633;C') +
      '\r\n' +
      (output ? output + '\r\n' : '') +
      OSC(`633;D;${exit}`)
    );
  }

  const P = `${HOME}/projects/xtermux`;

  const LS = nl([
    'total 196',
    `drwxr-xr-x  8 dev dev   4096 Nov 27 09:12 ${c.bblue}.${c.reset}`,
    `drwxr-xr-x 14 dev dev   4096 Nov 25 18:40 ${c.bblue}..${c.reset}`,
    `drwxr-xr-x  4 dev dev   4096 Nov 27 08:55 ${c.bblue}media${c.reset}`,
    `drwxr-xr-x  2 dev dev   4096 Nov 26 21:03 ${c.bblue}script${c.reset}`,
    `drwxr-xr-x  5 dev dev   4096 Nov 27 09:10 ${c.bblue}src${c.reset}`,
    `-rw-r--r--  1 dev dev   4821 Nov 27 09:12 CHANGELOG.md`,
    `-rw-r--r--  1 dev dev   5310 Nov 27 09:12 README.md`,
    `-rw-r--r--  1 dev dev  99412 Nov 27 08:41 package.json`,
    `-rwxr-xr-x  1 dev dev    273 Nov 24 11:02 ${c.bgreen}build.sh${c.reset}`,
    `-rw-r--r--  1 dev dev    267 Nov 20 16:20 tsconfig.json`,
  ]);

  const GITLOG = nl([
    `${c.yellow}3f9c2e1${c.reset}${c.bcyan} (HEAD -> ${c.bgreen}main${c.bcyan})${c.reset} Add pane drag & drop between tabs`,
    `${c.yellow}b71d0a4${c.reset} Restore sessions with scrollback`,
    `${c.yellow}92e4c55${c.reset} Mark mode: block selection`,
    `${c.yellow}0d18aa7${c.reset} Generated SSH and WSL profiles`,
    `${c.yellow}e5a3b90${c.reset} Toolbar: drag to reorder`,
    `${c.yellow}6c2f1de${c.reset} Copy as HTML / ANSI`,
  ]);

  const GITSTATUS = nl([
    `On branch ${c.bold}main${c.reset}`,
    'Changes not staged for commit:',
    `\t${c.red}modified:   src/webview/layout.ts${c.reset}`,
    `\t${c.red}modified:   src/webview/pane.ts${c.reset}`,
  ]);

  const BUILD_FAIL = nl([
    '',
    `> xtermux@0.1.0 compile`,
    `> tsc -p . && node script/build-webview.js`,
    '',
    `${c.bcyan}src/webview/layout.ts${c.reset}:${c.byellow}412${c.reset}:${c.byellow}7${c.reset} - ${c.bred}error${c.reset}${c.gray} TS2345: ${c.reset}Argument of type 'string' is not assignable to parameter of type 'Orientation'.`,
    '',
    `${c.gray}Found 1 error in src/webview/layout.ts${c.reset}${c.gray}:412${c.reset}`,
  ]);

  const BUILD_OK = nl([
    '',
    `> xtermux@0.1.0 compile`,
    `> tsc -p . && node script/build-webview.js`,
    '',
    `  media/webview.js  ${c.bcyan}704.9kb${c.reset}`,
    '',
    `${c.bold}${c.yellow}⚡${c.reset} ${c.green}Done in 43ms${c.reset}`,
  ]);

  const TESTS = nl([
    `${c.green}✔${c.reset} links: path:line:col ${c.gray}(0.8ms)${c.reset}`,
    `${c.green}✔${c.reset} osc: 633 escaping ${c.gray}(0.3ms)${c.reset}`,
    `${c.green}✔${c.reset} keys: chords to xterm ${c.gray}(1.2ms)${c.reset}`,
    `${c.green}✔${c.reset} snapshot: parse window ${c.gray}(0.4ms)${c.reset}`,
    `${c.green}✔${c.reset} paste filters ${c.gray}(0.2ms)${c.reset}`,
    `${c.green}✔${c.reset} ssh config hosts ${c.gray}(0.6ms)${c.reset}`,
    `${c.cyan}ℹ${c.reset} tests 42`,
    `${c.cyan}ℹ${c.reset} pass 42`,
    `${c.cyan}ℹ${c.reset} fail 0`,
  ]);

  const WATCH = nl([
    `${c.gray}[watch]${c.reset} build started`,
    `${c.gray}[watch]${c.reset} ${c.green}build finished${c.reset} in 41ms`,
    `${c.gray}[watch]${c.reset} build started ${c.gray}(change: "src/webview/pane.ts")${c.reset}`,
    `${c.gray}[watch]${c.reset} ${c.green}build finished${c.reset} in 38ms`,
  ]);

  const SSH_UPTIME = ' 09:14:02 up 41 days,  3:12,  1 user,  load average: 0.12, 0.09, 0.05';
  const DF = nl([
    'Filesystem      Size  Used Avail Use% Mounted on',
    '/dev/sda1        98G   41G   53G  44% /',
    'tmpfs           3.9G     0  3.9G   0% /dev/shm',
    '/dev/sdb1       917G  612G  259G  71% /srv',
  ]);

  const LOG_LINES = [];
  const levels = [
    [`${c.green}INFO${c.reset} `, 'request completed'],
    [`${c.green}INFO${c.reset} `, 'cache hit'],
    [`${c.yellow}WARN${c.reset} `, 'slow query (312ms)'],
    [`${c.green}INFO${c.reset} `, 'request completed'],
    [`${c.bred}ERROR${c.reset}`, 'upstream timeout'],
  ];
  for (let i = 0; i < 40; i++) {
    const [lvl, msg] = levels[i % levels.length];
    const t = `09:${String(10 + Math.floor(i / 6)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`;
    LOG_LINES.push(`${c.gray}${t}${c.reset} ${lvl} ${msg} ${c.gray}id=${(4096 + i * 37).toString(16)}${c.reset}`);
  }

  const CONTENT = {
    empty: () => prompt(P),
    ls: () => cmd(P, 'ls -la', LS) + prompt(P),
    git: () => cmd(P, 'git log --oneline -6', GITLOG) + cmd(P, 'git status --short', GITSTATUS) + prompt(P),
    build: () => cmd(P, 'npm run compile', BUILD_FAIL, 2) + cmd(P, 'npm run compile', BUILD_OK) + prompt(P),
    buildFail: () => cmd(P, 'npm run compile', BUILD_FAIL, 2) + prompt(P),
    tests: () => cmd(P, 'npm test', TESTS) + prompt(P),
    watch: () => cmd(P, 'npm run watch', '', 0).replace(OSC('633;D;0'), '') + WATCH,
    ssh: () =>
      cmd('/home/dev', 'uptime', SSH_UPTIME, 0, { host: 'build-server', branch: null }) +
      cmd('/home/dev', 'df -h', DF, 0, { host: 'build-server', branch: null }) +
      prompt('/srv/releases', { host: 'build-server', branch: null }),
    logs: () => cmd(P, 'tail -n 40 logs/server.log', nl(LOG_LINES)) + prompt(P),
    progress: () =>
      cmd(P, 'npm ci', 'added 214 packages in 4s', 0) +
      prompt(P) +
      'npm run package' +
      OSC(`633;E;npm run package;${NONCE}`) +
      OSC('633;C') +
      '\r\n' +
      `${c.gray}Packaging xtermux@0.1.0…${c.reset}\r\n` +
      OSC('9;4;1;64'),
    hero: () => cmd(P, 'npm run compile', BUILD_FAIL, 2) + cmd(P, 'npm run compile', BUILD_OK) + cmd(P, 'ls -la', LS) + prompt(P),
    indeterminate: () =>
      prompt(P) +
      'npm run deploy' +
      OSC(`633;E;npm run deploy;${NONCE}`) +
      OSC('633;C') +
      '\r\n' +
      `${c.gray}Waiting for the staging slot…${c.reset}\r\n` +
      OSC('9;4;3'),
    deployError: () =>
      prompt(P) +
      './scripts/migrate.sh' +
      OSC(`633;E;./scripts/migrate.sh;${NONCE}`) +
      OSC('633;C') +
      '\r\n' +
      `migrating 412/515 tables…\r\n${c.bred}error:${c.reset} lock timeout on table "events"\r\n` +
      OSC('9;4;2;80'),
    web1: () => prompt('/var/www', { host: 'web-1', branch: null }),
    web2: () => prompt('/var/www', { host: 'web-2', branch: null }),
    web3: () => prompt('/var/www', { host: 'web-3', branch: null }),
    links: () =>
      cmd(
        P,
        'grep -rn "Orientation" src --include=*.ts | head -4',
        nl([
          `${c.magenta}src/shared/protocol.ts${c.reset}:${c.green}5${c.reset}:export type Orientation = 'horizontal' | 'vertical';`,
          `${c.magenta}src/webview/layout.ts${c.reset}:${c.green}412${c.reset}:  setOrientation(o: Orientation): void {`,
          `${c.magenta}src/webview/main.ts${c.reset}:${c.green}28${c.reset}:function applyOrientation(): void {`,
          `${c.magenta}src/panel.ts${c.reset}:${c.green}201${c.reset}:    orientation: cfg.get<Orientation>('tabOrientation'),`,
        ]),
      ) +
      cmd(P, 'cat docs/links.txt', nl(['Docs:   https://code.visualstudio.com/api/extension-guides/webview', 'Issue:  ./src/webview/pane.ts(214,9)', 'Folder: ./media/fonts/'])) +
      prompt(P),
  };

  /** Command outputs for `__shot.finish`. */
  const OUTPUT = { buildFail: BUILD_FAIL, buildOk: BUILD_OK, tests: TESTS, gitlog: GITLOG, ls: LS };

  const shot = window.__SHOT__ || { config: {}, snapshot: undefined, panes: [] };

  /** `buffer: '@name'` in a snapshot pane: saved scrollback = CONTENT[name] without OSC sequences (as serialized). */
  function restoreBuffers(snap) {
    const walk = (n) => {
      if (!n) return;
      if (n.kind === 'split') return walk(n.a), walk(n.b);
      if (typeof n.buffer === 'string' && n.buffer.startsWith('@')) n.buffer = CONTENT[n.buffer.slice(1)]().replace(/\x1b\][^\x07]*\x07/g, '');
    };
    (snap?.tabs ?? []).forEach((t) => walk(t.root));
  }
  const toWebview = (msg) => window.postMessage(msg, '*');
  const spawned = [];
  let spawnIndex = 0;

  window.__shot = {
    send: toWebview,
    spawned,
    content: (name) => CONTENT[name](),
    /** Rest of a command typed at a prompt (echoed by `input`): executed, output, exit code, next prompt. */
    finish: (line, out, exit = 0) =>
      OSC(`633;E;${line.replace(/;/g, '\\x3b')};${NONCE}`) + OSC('633;C') + '\r\n' + (OUTPUT[out] ? OUTPUT[out] + '\r\n' : '') + OSC(`633;D;${exit}`) + prompt(P),
    posted: [],
    ready: false,
  };

  window.acquireVsCodeApi = () => ({
    setState() {},
    getState() {
      return undefined;
    },
    postMessage(msg) {
      window.__shot.posted.push(msg);
      switch (msg.type) {
        case 'ready':
          toWebview({ type: 'config', ...shot.config });
          restoreBuffers(shot.snapshot);
          toWebview({ type: 'restore', snapshot: shot.snapshot, force: true });
          window.__shot.ready = true;
          break;
        case 'spawn': {
          const spec = shot.panes[spawnIndex++] ?? 'empty';
          const name = typeof spec === 'string' ? spec : spec.content;
          const proc = (typeof spec === 'object' && spec.process) || (name === 'watch' || name === 'progress' ? 'node' : name === 'ssh' ? 'ssh' : 'zsh');
          const profile = (typeof spec === 'object' && spec.profile) || (name === 'ssh' ? 'build-server' : 'zsh');
          spawned.push({ id: msg.id, name });
          toWebview({ type: 'spawned', id: msg.id, profile, icon: typeof spec === 'object' ? spec.icon : undefined, color: typeof spec === 'object' ? spec.color : undefined, nonce: NONCE, cwd: P });
          toWebview({ type: 'processName', id: msg.id, name: proc });
          setTimeout(() => toWebview({ type: 'output', id: msg.id, data: (CONTENT[name] ?? CONTENT.empty)() }), 50);
          break;
        }
        case 'input':
          // Echo printable input so typing in screenshots shows up.
          if (/^[\x20-\x7e]+$/.test(msg.data)) toWebview({ type: 'output', id: msg.id, data: msg.data });
          break;
        case 'resolveLinks':
          toWebview({
            type: 'linksResolved',
            reqId: msg.reqId,
            links: msg.paths.map((p) => ({ path: p, resolved: p.startsWith('/') ? p : `${P}/${p.replace(/^\.\//, '')}`, isDir: p.endsWith('/') })),
          });
          break;
        case 'readClipboard':
        case 'quickPick':
        case 'pickWindow':
        case 'saveFile':
          toWebview({ type: 'response', reqId: msg.reqId, value: undefined });
          break;
        case 'confirmPaste':
          toWebview({ type: 'pasteConfirmed', reqId: msg.reqId, ok: true });
          break;
      }
    },
  });
})();
