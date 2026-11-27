// User actions from `xtermux.actions`: `{ name, id?, icon?, description?, text | action (+args) | actions }`.

export interface Step {
  action: string;
  args?: unknown;
}

export interface CustomAction {
  id: string;
  name: string;
  icon?: string;
  description?: string;
  steps: Step[];
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** `"actionId"`, `{ text }` or `{ action, args? }`. */
function parseStep(x: unknown): Step | undefined {
  if (typeof x === 'string') {
    return x ? { action: x } : undefined;
  }
  if (!x || typeof x !== 'object') {
    return undefined;
  }
  const o = x as Record<string, unknown>;
  if (typeof o.text === 'string') {
    return { action: 'sendInput', args: { text: o.text } };
  }
  const action = str(o.action);
  return action ? { action, args: o.args } : undefined;
}

export function parseCustomActions(raw: unknown): CustomAction[] {
  const out: CustomAction[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    if (!x || typeof x !== 'object') {
      continue;
    }
    const o = x as Record<string, unknown>;
    const id = str(o.id) ?? str(o.name);
    if (!id) {
      continue;
    }
    const steps = (Array.isArray(o.actions) ? o.actions.map(parseStep) : [parseStep(o)]).filter((s): s is Step => !!s);
    if (!steps.length) {
      continue;
    }
    out.push({ id, name: str(o.name) ?? id, icon: str(o.icon), description: str(o.description), steps });
  }
  return out;
}

/** One-line summary for pickers. */
export function describeSteps(a: CustomAction): string {
  return a.steps
    .map((s) => (s.action === 'sendInput' ? String((s.args as { text?: unknown } | undefined)?.text ?? '').replace(/\r/g, '⏎') : s.action))
    .join(' → ')
    .slice(0, 200);
}
