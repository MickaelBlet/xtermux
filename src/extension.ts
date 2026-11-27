import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { initKeymap } from './keymap';
import { Manager } from './panel';

export function activate(ctx: vscode.ExtensionContext): void {
  initKeymap(ctx);
  const manager = new Manager(ctx);
  ctx.subscriptions.push(manager);
  registerCommands(ctx, manager);
}

export function deactivate(): void {}
