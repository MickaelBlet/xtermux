import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import type { OpenLinkTarget, ResolvedLink } from './shared/protocol';

function stat(p: string): fs.Stats | undefined {
  try {
    return fs.statSync(p);
  } catch {
    return undefined;
  }
}

/** Candidate absolute paths for a raw link text, in priority order. */
export function candidatePaths(raw: string, cwd: string | undefined, roots: string[]): string[] {
  let p = raw;
  if (p.startsWith('file://')) {
    try {
      p = vscode.Uri.parse(p).fsPath;
    } catch {
      return [];
    }
  }
  if (p === '~' || p.startsWith('~/')) {
    return [path.join(os.homedir(), p.slice(1))];
  }
  if (path.isAbsolute(p)) {
    return [p];
  }
  const bases = [cwd, ...roots].filter((b): b is string => !!b);
  return [...new Set(bases.map((b) => path.resolve(b, p)))];
}

export function resolveLinks(paths: string[], cwd: string | undefined): ResolvedLink[] {
  const roots = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);
  return paths.map((p) => {
    for (const c of candidatePaths(p, cwd, roots)) {
      const s = stat(c);
      if (s) {
        return { path: p, resolved: c, isDir: s.isDirectory() };
      }
    }
    return { path: p };
  });
}

function isInWorkspace(p: string): boolean {
  return (vscode.workspace.workspaceFolders ?? []).some((f) => {
    const rel = path.relative(f.uri.fsPath, p);
    return !rel.startsWith('..') && !path.isAbsolute(rel);
  });
}

/** Opens a link target; files go to an editor group outside the Xtermux panel. */
export async function openLink(target: OpenLinkTarget, cwd: string | undefined, panelColumn: vscode.ViewColumn | undefined): Promise<void> {
  switch (target.kind) {
    case 'url':
      await vscode.env.openExternal(vscode.Uri.parse(target.uri));
      return;
    case 'search':
      await vscode.commands.executeCommand('workbench.action.quickOpen', target.text);
      return;
    case 'web': {
      const tpl = vscode.workspace.getConfiguration('xtermux').get<string>('searchWebUrl') || 'https://www.google.com/search?q=%s';
      const url = tpl.includes('%s') ? tpl.replace('%s', encodeURIComponent(target.query)) : tpl + encodeURIComponent(target.query);
      await vscode.env.openExternal(vscode.Uri.parse(url, true));
      return;
    }
    case 'dir': {
      const [r] = resolveLinks([target.path], cwd);
      const uri = vscode.Uri.file(r.resolved ?? target.path);
      if (isInWorkspace(uri.fsPath)) {
        await vscode.commands.executeCommand('revealInExplorer', uri);
      } else {
        await vscode.commands.executeCommand('vscode.openFolder', uri, { forceNewWindow: true });
      }
      return;
    }
    case 'file': {
      const [r] = resolveLinks([target.path], cwd);
      if (!r.resolved) {
        await vscode.commands.executeCommand('workbench.action.quickOpen', target.path);
        return;
      }
      const line = Math.max((target.line ?? 1) - 1, 0);
      const col = Math.max((target.col ?? 1) - 1, 0);
      const pos = new vscode.Position(line, col);
      const mode = vscode.workspace.getConfiguration('xtermux').get<string>('openLinksIn', 'mainWindow');
      let viewColumn: vscode.ViewColumn = vscode.ViewColumn.Beside;
      if (mode === 'mainWindow') {
        const group = vscode.window.tabGroups.all.find((g) => g.viewColumn !== panelColumn);
        viewColumn = group?.viewColumn ?? vscode.ViewColumn.Beside;
      }
      await vscode.window.showTextDocument(vscode.Uri.file(r.resolved), {
        viewColumn,
        selection: target.line ? new vscode.Range(pos, pos) : undefined,
        preview: false,
      });
      return;
    }
  }
}
