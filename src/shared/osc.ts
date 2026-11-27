// Pure helpers for shell integration escape sequences.

/** Parses VS Code's `\\xAB` / `\\\\` escaping used by OSC 633 values. */
export function unescapeValue(v: string): string {
  return v.replace(/\\(\\|x([0-9a-fA-F]{2}))/g, (_m, a: string, hex?: string) =>
    hex ? String.fromCharCode(parseInt(hex, 16)) : a,
  );
}

/** Extracts a filesystem path from an OSC 7 `file://host/path` URI. */
export function parseOsc7(data: string): string | undefined {
  const m = /^file:\/\/[^/]*(\/.*)$/.exec(data.trim());
  if (!m) {
    return undefined;
  }
  try {
    let p = decodeURIComponent(m[1]);
    if (/^\/[A-Za-z]:/.test(p)) {
      p = p.slice(1);
    }
    return p;
  } catch {
    return undefined;
  }
}

/** OSC 7 `file://host/path` → host and path. */
export function parseOsc7Uri(data: string): { host: string; path: string } | undefined {
  const m = /^file:\/\/([^/]*)(\/.*)$/.exec(data.trim());
  const path = parseOsc7(data);
  return m && path ? { host: m[1], path } : undefined;
}

export type Osc9 =
  | { kind: 'progress'; state: 0 | 1 | 2 | 3 | 4; value: number }
  | { kind: 'cwd'; path: string }
  | { kind: 'notify'; body: string };

/**
 * OSC 9: ConEmu sub-commands (`4;state;progress`, `9;cwd`) or a plain notification (iTerm2 / Windows Terminal).
 */
export function parseOsc9(data: string): Osc9 | undefined {
  const m = /^(\d+);(.*)$/s.exec(data);
  if (m) {
    const [, sub, rest] = m;
    if (sub === '4') {
      const [st, pr] = rest.split(';');
      const state = parseInt(st, 10);
      if (!(state >= 0 && state <= 4)) {
        return undefined;
      }
      const value = Math.max(0, Math.min(100, parseInt(pr ?? '', 10) || 0));
      return { kind: 'progress', state: state as 0 | 1 | 2 | 3 | 4, value };
    }
    if (sub === '9') {
      const path = rest.replace(/^"(.*)"$/, '$1');
      return path ? { kind: 'cwd', path } : undefined;
    }
    // Other ConEmu codes (1-3, 5-12) are not notifications.
    if (/^([1-9]|1[0-2])$/.test(sub)) {
      return undefined;
    }
  }
  return data ? { kind: 'notify', body: data } : undefined;
}

/** OSC 777 `notify;title;body`. */
export function parseOsc777(data: string): { title: string; body: string } | undefined {
  const parts = data.split(';');
  if (parts[0] !== 'notify') {
    return undefined;
  }
  return { title: parts[1] ?? '', body: parts.slice(2).join(';') };
}
