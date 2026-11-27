import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { parseSshConfig, shQuote } from './shared/sshConfig';

export interface Profile {
  name: string;
  path: string;
  args: string[];
  env: Record<string, string | null>;
  icon?: string;
  color?: string;
  overrideName?: boolean;
  isDefault: boolean;
  /** Generated profiles: SSH host alias or WSL distribution. */
  sshHost?: string;
  wslDistro?: string;
}

interface RawProfile {
  path?: string | string[];
  args?: string | string[];
  env?: Record<string, string | null>;
  icon?: string | { id: string };
  color?: string;
  overrideName?: boolean;
  sshHost?: string;
  wslDistro?: string;
}

export const OS_KEY = process.platform === 'darwin' ? 'osx' : process.platform === 'win32' ? 'windows' : 'linux';

/** Substitutes `${env:X}`, `${workspaceFolder}`, `${userHome}`. */
export function substitute(value: string): string {
  const ws = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
  return value
    .replace(/\$\{env:([^}]+)\}/g, (_m, name: string) => process.env[name] ?? '')
    .replace(/\$\{workspaceFolder\}/g, ws)
    .replace(/\$\{userHome\}/g, os.homedir());
}

function isExecutable(p: string): boolean {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/** Resolves a bare command name against PATH; absolute paths are checked directly. */
export function findExecutable(cmd: string): string | undefined {
  if (path.isAbsolute(cmd)) {
    return isExecutable(cmd) || (process.platform === 'win32' && fs.existsSync(cmd)) ? cmd : undefined;
  }
  const exts = process.platform === 'win32' ? (process.env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';') : [''];
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    for (const ext of exts) {
      const full = path.join(dir, cmd + (cmd.toLowerCase().endsWith(ext.toLowerCase()) ? '' : ext));
      if (process.platform === 'win32' ? fs.existsSync(full) : isExecutable(full)) {
        return full;
      }
    }
  }
  return undefined;
}

/** Shells listed in /etc/shells, as VS Code auto-detects them on Linux/macOS. */
function detectedProfiles(): Record<string, RawProfile> {
  if (process.platform === 'win32') {
    return {
      PowerShell: { path: ['pwsh.exe', 'powershell.exe'], icon: 'terminal-powershell' },
      'Command Prompt': { path: `${process.env.windir ?? 'C:\\Windows'}\\System32\\cmd.exe`, icon: 'terminal-cmd' },
    };
  }
  const out: Record<string, RawProfile> = {};
  try {
    for (const line of fs.readFileSync('/etc/shells', 'utf8').split('\n')) {
      const p = line.trim();
      if (!p || p.startsWith('#') || !isExecutable(p)) {
        continue;
      }
      const name = path.basename(p);
      if (!out[name] && !['nologin', 'false'].includes(name)) {
        out[name] = { path: p };
      }
    }
  } catch {
    // No /etc/shells.
  }
  return out;
}

function readSshHosts(file: string, seen: Set<string>, depth = 0): string[] {
  if (depth > 4 || seen.has(file)) {
    return [];
  }
  seen.add(file);
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  const { hosts, includes } = parseSshConfig(text);
  const sshDir = path.join(os.homedir(), '.ssh');
  for (const inc of includes) {
    const abs = path.resolve(sshDir, inc.replace(/^~(?=\/|$)/, os.homedir()));
    const dir = path.dirname(abs);
    const base = path.basename(abs);
    let files = [abs];
    if (/[*?]/.test(base)) {
      const re = new RegExp(`^${base.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
      try {
        files = fs.readdirSync(dir).filter((f) => re.test(f)).sort().map((f) => path.join(dir, f));
      } catch {
        files = [];
      }
    }
    for (const f of files) {
      hosts.push(...readSshHosts(f, seen, depth + 1).filter((h) => !hosts.includes(h)));
    }
  }
  return hosts;
}

let wslCache: string[] | undefined;

function wslDistros(): string[] {
  if (wslCache) {
    return wslCache;
  }
  try {
    const out = execFileSync('wsl.exe', ['-l', '-q'], { timeout: 3000, windowsHide: true });
    // wsl.exe writes UTF-16LE.
    wslCache = out
      .toString('utf16le')
      .replace(/\0/g, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  } catch {
    wslCache = [];
  }
  return wslCache;
}

/** SSH hosts (~/.ssh/config) and WSL distributions, per `xtermux.generatedProfiles`. */
function generatedProfiles(): Record<string, RawProfile> {
  const gen = vscode.workspace.getConfiguration('xtermux').get<{ ssh?: boolean; wsl?: boolean }>('generatedProfiles', {});
  const out: Record<string, RawProfile> = {};
  if (gen.ssh !== false && findExecutable(process.platform === 'win32' ? 'ssh.exe' : 'ssh')) {
    for (const host of readSshHosts(path.join(os.homedir(), '.ssh', 'config'), new Set())) {
      out[`${host} (SSH)`] = { path: process.platform === 'win32' ? 'ssh.exe' : 'ssh', args: [host], icon: 'remote', sshHost: host };
    }
  }
  if (gen.wsl !== false && process.platform === 'win32') {
    for (const d of wslDistros()) {
      out[`${d} (WSL)`] = { path: 'wsl.exe', args: ['-d', d], icon: 'terminal-linux', wslDistro: d };
    }
  }
  return out;
}

/** Arguments reconnecting a generated SSH / WSL profile in a remote directory. */
export function remoteCwdArgs(p: Profile, dir: string): string[] | undefined {
  if (p.sshHost) {
    return ['-t', p.sshHost, `cd ${shQuote(dir)} 2>/dev/null; exec "$SHELL" -l`];
  }
  if (p.wslDistro) {
    return ['-d', p.wslDistro, '--cd', dir];
  }
  return undefined;
}

function toArgs(a: string | string[] | undefined): string[] {
  if (!a) {
    return [];
  }
  return (Array.isArray(a) ? a : [a]).map(substitute);
}

/** All usable profiles: configured ones (null disables) merged over detected ones. */
export function listProfiles(): Profile[] {
  const t = vscode.workspace.getConfiguration('terminal.integrated');
  const configured = t.get<Record<string, RawProfile | null>>(`profiles.${OS_KEY}`) ?? {};
  const defaultName = t.get<string | null>(`defaultProfile.${OS_KEY}`) ?? undefined;
  const merged: Record<string, RawProfile | null> = { ...detectedProfiles(), ...generatedProfiles(), ...configured };

  const profiles: Profile[] = [];
  for (const [name, raw] of Object.entries(merged)) {
    if (!raw || !raw.path) {
      continue;
    }
    const candidates = (Array.isArray(raw.path) ? raw.path : [raw.path]).map(substitute);
    const exe = candidates.map(findExecutable).find((p): p is string => !!p);
    if (!exe) {
      continue;
    }
    profiles.push({
      name,
      path: exe,
      args: toArgs(raw.args),
      env: raw.env ?? {},
      icon: typeof raw.icon === 'string' ? raw.icon : raw.icon?.id,
      color: raw.color,
      overrideName: raw.overrideName,
      isDefault: false,
      sshHost: raw.sshHost,
      wslDistro: raw.wslDistro,
    });
  }

  let def = profiles.find((p) => p.name === defaultName);
  if (!def) {
    const shell = vscode.env.shell || process.env.SHELL;
    def = profiles.find((p) => p.path === shell) ?? profiles.find((p) => path.basename(p.path) === path.basename(shell ?? ''));
    if (!def && shell && findExecutable(shell)) {
      def = { name: path.basename(shell), path: shell, args: [], env: {}, isDefault: false };
      profiles.unshift(def);
    }
  }
  if (def) {
    def.isDefault = true;
  } else if (profiles[0]) {
    profiles[0].isDefault = true;
  }
  return profiles;
}

export function resolveProfile(name?: string): Profile {
  const all = listProfiles();
  const p = (name && all.find((x) => x.name === name)) || all.find((x) => x.isDefault);
  if (p) {
    return p;
  }
  const shell = process.platform === 'win32' ? process.env.COMSPEC ?? 'cmd.exe' : process.env.SHELL ?? '/bin/sh';
  return { name: path.basename(shell), path: shell, args: [], env: {}, isDefault: true };
}

/** `terminal.integrated.env.<os>` merged into process env; null values unset. */
export function buildEnv(extra: Record<string, string | null>): NodeJS.ProcessEnv {
  const t = vscode.workspace.getConfiguration('terminal.integrated');
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const layer of [t.get<Record<string, string | null>>(`env.${OS_KEY}`) ?? {}, extra]) {
    for (const [k, v] of Object.entries(layer)) {
      if (v === null) {
        delete env[k];
      } else {
        env[k] = substitute(v.replace(new RegExp(`\\$\\{env:${k}\\}`, 'g'), env[k] ?? ''));
      }
    }
  }
  return env;
}

/** Initial cwd: explicit > `terminal.integrated.cwd` > first workspace folder > home. */
export function resolveCwd(explicit?: string): string {
  const candidates = [
    explicit,
    substitute(vscode.workspace.getConfiguration('terminal.integrated').get<string>('cwd') ?? ''),
    vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
  ];
  for (const c of candidates) {
    if (c) {
      const abs = path.isAbsolute(c) ? c : path.join(vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir(), c);
      try {
        if (fs.statSync(abs).isDirectory()) {
          return abs;
        }
      } catch {
        // Try the next one.
      }
    }
  }
  return os.homedir();
}
