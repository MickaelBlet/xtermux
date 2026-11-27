import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

export interface Injection {
  args: string[];
  env: Record<string, string>;
}

function scriptsDir(): string {
  return path.join(vscode.env.appRoot, 'out', 'vs', 'workbench', 'contrib', 'terminal', 'common', 'scripts');
}

function same(args: string[], ...options: string[][]): boolean {
  return options.some((o) => o.length === args.length && o.every((v, i) => v === args[i]));
}

/** Mirrors VS Code's shell integration injection; undefined when the shell/args are unsupported. */
export function getInjection(shellPath: string, args: string[], nonce: string): Injection | undefined {
  const dir = scriptsDir();
  const shell = path.basename(shellPath).toLowerCase().replace(/\.exe$/, '');
  const env: Record<string, string> = { VSCODE_INJECTION: '1', VSCODE_NONCE: nonce, VSCODE_STABLE: '1' };
  const script = (f: string) => path.join(dir, f);
  if (!fs.existsSync(dir)) {
    return undefined;
  }

  switch (shell) {
    case 'bash': {
      if (!same(args, [], ['-l'], ['--login'])) {
        return undefined;
      }
      if (args.length) {
        env.VSCODE_SHELL_LOGIN = '1';
      }
      return { args: ['--init-file', script('shellIntegration-bash.sh')], env };
    }
    case 'zsh': {
      let newArgs: string[];
      if (same(args, [], ['-i'])) {
        newArgs = ['-i'];
      } else if (same(args, ['-l'], ['--login'], ['-il'], ['-li'], ['-l', '-i'], ['-i', '-l'])) {
        newArgs = ['-il'];
      } else {
        return undefined;
      }
      const user = os.userInfo().username.replace(/[^\w.-]/g, '_');
      const zdotdir = path.join(os.tmpdir(), `${user}-xtermux-zsh`);
      const files: [string, string][] = [
        ['shellIntegration-rc.zsh', '.zshrc'],
        ['shellIntegration-profile.zsh', '.zprofile'],
        ['shellIntegration-env.zsh', '.zshenv'],
        ['shellIntegration-login.zsh', '.zlogin'],
      ];
      try {
        fs.mkdirSync(zdotdir, { recursive: true, mode: 0o700 });
        for (const [src, dst] of files) {
          fs.copyFileSync(script(src), path.join(zdotdir, dst));
        }
      } catch {
        return undefined;
      }
      const userZdotdir = process.env.ZDOTDIR || os.homedir();
      if (path.resolve(userZdotdir) === path.resolve(zdotdir)) {
        return undefined;
      }
      env.ZDOTDIR = zdotdir;
      env.USER_ZDOTDIR = userZdotdir;
      return { args: newArgs, env };
    }
    case 'fish': {
      if (!same(args, [], ['-l'], ['--login'])) {
        return undefined;
      }
      return { args: [...args, '--init-command', `source "${script('shellIntegration.fish')}"`], env };
    }
    case 'pwsh':
    case 'powershell': {
      if (!same(args, [], ['-l'], ['-login'], ['-nol'], ['-nologo'])) {
        return undefined;
      }
      return {
        args: [...args, '-noexit', '-command', `try { . "${script('shellIntegration.ps1')}" } catch {}`],
        env,
      };
    }
    default:
      return undefined;
  }
}
