import * as vscode from 'vscode';

const MAX = 500;
const KEYS = { command: 'xtermux.history.commands', directory: 'xtermux.history.directories' } as const;

export type HistoryKind = keyof typeof KEYS;

/** Recent commands / directories shared by every Xtermux window, most recent first. */
export class History {
  constructor(private readonly state: vscode.Memento) {}

  get(kind: HistoryKind): string[] {
    return this.state.get<string[]>(KEYS[kind]) ?? [];
  }

  add(kind: HistoryKind, value: string): void {
    const v = value.trim();
    if (!v) {
      return;
    }
    const list = [v, ...this.get(kind).filter((x) => x !== v)].slice(0, MAX);
    void this.state.update(KEYS[kind], list);
  }

  remove(kind: HistoryKind, value: string): void {
    void this.state.update(KEYS[kind], this.get(kind).filter((x) => x !== value));
  }
}
