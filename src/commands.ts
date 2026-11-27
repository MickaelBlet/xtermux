import * as vscode from 'vscode';
import { readConfig, readCustomActions } from './config';
import type { Manager } from './panel';
import { ACTIONS, actionById } from './shared/actions';
import { describeSteps } from './shared/customActions';

const MAX_DEPTH = 8;

/** Runs a catalog action or a custom action (its steps, in order). */
async function dispatch(m: Manager, action: string, args: unknown, depth = 0): Promise<void> {
  if (depth > MAX_DEPTH) {
    return;
  }
  const custom = actionById(action) ? undefined : readCustomActions().find((c) => c.id === action);
  if (custom) {
    for (const step of custom.steps) {
      await dispatch(m, step.action, step.args, depth + 1);
    }
    return;
  }
  const def = actionById(action);
  if (def?.host) {
    await vscode.commands.executeCommand(`xtermux.${action}`, args);
  } else if (def) {
    await m.sendAction(action, args);
  } else {
    void vscode.window.showWarningMessage(`Xtermux: unknown action "${action}".`);
  }
}

async function runCustomAction(m: Manager, args: unknown): Promise<void> {
  const actions = readCustomActions();
  let id = (args as { id?: string } | undefined)?.id;
  if (!id) {
    if (!actions.length) {
      const r = await vscode.window.showInformationMessage('No custom actions defined in "xtermux.actions".', 'Open Settings');
      if (r) {
        void vscode.commands.executeCommand('workbench.action.openSettings', 'xtermux.actions');
      }
      return;
    }
    const pick = await vscode.window.showQuickPick(
      actions.map((a) => ({ label: `${a.icon ? `$(${a.icon}) ` : ''}${a.name}`, description: a.description, detail: describeSteps(a), id: a.id })),
      { placeHolder: 'Run action', matchOnDetail: true },
    );
    id = pick?.id;
  }
  const a = actions.find((x) => x.id === id);
  if (a) {
    for (const step of a.steps) {
      await dispatch(m, step.action, step.args, 1);
    }
  } else if (id) {
    void vscode.window.showWarningMessage(`Xtermux: no custom action "${id}".`);
  }
}

async function customizeToolbar(args: unknown): Promise<void> {
  const cfg = vscode.workspace.getConfiguration('xtermux');
  if ((args as { reset?: boolean } | undefined)?.reset) {
    await cfg.update('toolbar', undefined, vscode.ConfigurationTarget.Global);
    return;
  }
  const current = cfg.get<string[]>('toolbar', ['toggleZoom', 'splitDown', 'splitRight', 'openSession', 'toggleTabOrientation']);
  const all = [
    ...ACTIONS.filter((a) => !a.noToolbar).map((a) => ({ id: a.id, label: a.title, icon: a.icon })),
    ...readConfig().customActions.map((c) => ({ id: c.id, label: `${c.name} (custom)`, icon: c.icon ?? 'play' })),
  ];
  const ordered = [...current.map((id) => all.find((x) => x.id === id)).filter((x): x is (typeof all)[number] => !!x), ...all.filter((x) => !current.includes(x.id))];
  const picks = await vscode.window.showQuickPick(
    ordered.map((x) => ({ label: `$(${x.icon ?? 'circle-outline'}) ${x.label}`, id: x.id, picked: current.includes(x.id) })),
    { canPickMany: true, placeHolder: 'Toolbar buttons (drag them in the tab bar to reorder)' },
  );
  if (!picks) {
    return;
  }
  const chosen = new Set(picks.map((p) => p.id));
  // Keep the existing order (and separators), append new picks.
  const next = [...current.filter((id) => id === 'separator' || chosen.has(id)), ...picks.map((p) => p.id).filter((id) => !current.includes(id))];
  await cfg.update('toolbar', next, vscode.ConfigurationTarget.Global);
}

export function registerCommands(ctx: vscode.ExtensionContext, m: Manager): void {
  const host: Record<string, (args?: unknown) => unknown> = {
    open: () => m.open(true),
    openHere: () => m.open(false),
    newWindow: () => m.create(true),
    toggleTabOrientation: () => {
      const next = readConfig().orientation === 'horizontal' ? 'vertical' : 'horizontal';
      return vscode.workspace.getConfiguration('xtermux').update('tabOrientation', next, vscode.ConfigurationTarget.Global);
    },
    searchTabs: () => m.searchTabs(),
    saveSessionAs: () => m.saveSessionAs(),
    openSession: () => m.openSession(),
    runAction: (args) => runCustomAction(m, args),
    customizeToolbar: (args) => customizeToolbar(args),
    openSettings: () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:xtermux.xtermux'),
  };
  for (const a of ACTIONS) {
    const run = a.host ? host[a.id] : (args?: unknown) => m.sendAction(a.id, args);
    if (!run) {
      throw new Error(`No host handler for xtermux.${a.id}`);
    }
    ctx.subscriptions.push(vscode.commands.registerCommand(`xtermux.${a.id}`, run));
  }
}
