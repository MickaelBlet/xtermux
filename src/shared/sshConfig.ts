// Minimal ~/.ssh/config parsing for generated SSH profiles.

export interface SshConfigParse {
  hosts: string[];
  includes: string[];
}

/** Concrete `Host` aliases (patterns and negations skipped) and `Include` arguments. */
export function parseSshConfig(text: string): SshConfigParse {
  const hosts: string[] = [];
  const includes: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const m = /^(\S+?)(?:\s*=\s*|\s+)(.*)$/.exec(line);
    if (!m) {
      continue;
    }
    const key = m[1].toLowerCase();
    const values = m[2].match(/"[^"]*"|\S+/g)?.map((v) => v.replace(/^"(.*)"$/, '$1')) ?? [];
    if (key === 'host') {
      for (const h of values) {
        if (!/[*?!]/.test(h) && !hosts.includes(h)) {
          hosts.push(h);
        }
      }
    } else if (key === 'include') {
      includes.push(...values);
    }
  }
  return { hosts, includes };
}

/** Quotes a string for a POSIX shell. */
export function shQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}
