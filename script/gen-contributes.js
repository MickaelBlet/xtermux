// Regenerates package.json `contributes.commands` / `contributes.keybindings` and the action id
// completions of `xtermux.actions` / `xtermux.toolbar` from src/shared/actions.ts
// (run after `tsc`: reads out/shared/actions.js).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const { ACTIONS } = require(path.join(root, 'out', 'shared', 'actions.js'));
const WHEN = "activeWebviewPanelId == 'xtermux'";

function contributes() {
  const commands = ACTIONS.map((a) => ({
    command: `xtermux.${a.id}`,
    title: a.title,
    category: 'Xtermux',
    ...(a.icon ? { icon: `$(${a.icon})` } : {}),
  }));
  const keybindings = [];
  for (const a of ACTIONS) {
    const command = `xtermux.${a.id}`;
    if (!a.mac) {
      for (const key of a.keys ?? []) keybindings.push({ command, key, when: WHEN });
      continue;
    }
    for (const key of a.keys ?? []) keybindings.push({ command, key, when: `${WHEN} && !isMac` });
    for (const key of a.mac) keybindings.push({ command, key, when: `${WHEN} && isMac` });
  }
  return { commands, keybindings };
}

/** Action id: catalog ids are suggested, custom action ids are still accepted. */
function actionId(ids) {
  return {
    anyOf: [
      { type: 'string', enum: ids.map((a) => a.id), enumDescriptions: ids.map((a) => a.title) },
      { type: 'string', description: 'Custom action id.' },
    ],
  };
}

/** Every codicon name (aliases included) of the bundled @vscode/codicons. */
function codicons() {
  const mapping = require(path.join(root, 'node_modules', '@vscode', 'codicons', 'src', 'template', 'mapping.json'));
  return [...new Set(Object.values(mapping).flat())].sort();
}

/** Writes the generated schemas into the configuration properties. */
function schemas(props) {
  const step = props['xtermux.actions'].items.properties;
  step.icon = { anyOf: [{ type: 'string', enum: codicons() }, { type: 'string' }], description: 'Codicon name.' };
  step.action = { ...actionId(ACTIONS), description: 'Xtermux action id or custom action id.' };
  const steps = step.actions.items.anyOf;
  steps[0] = { ...actionId(ACTIONS), description: 'Action id.' };
  steps[2].properties.action = actionId(ACTIONS);
  const toolbar = ACTIONS.filter((a) => !a.noToolbar);
  props['xtermux.toolbar'].items = actionId([...toolbar, { id: 'separator', title: 'Separator' }]);
  return props;
}

const file = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
const { commands, keybindings } = contributes();
const props = pkg.contributes.configuration.properties;
const before = JSON.stringify(props);
schemas(props);
if (process.argv.includes('--check')) {
  const ok =
    JSON.stringify(pkg.contributes.commands) === JSON.stringify(commands) &&
    JSON.stringify(pkg.contributes.keybindings) === JSON.stringify(keybindings) &&
    JSON.stringify(props) === before;
  if (!ok) {
    console.error('package.json contributes are stale: run `npm run gen`.');
    process.exit(1);
  }
} else {
  pkg.contributes.commands = commands;
  pkg.contributes.keybindings = keybindings;
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
}
