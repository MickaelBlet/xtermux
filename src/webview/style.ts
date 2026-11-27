import { config } from './vscode';

let colorVars: string[] = [];
let customStyle: HTMLStyleElement | undefined;

function setVar(name: string, value: string | undefined): void {
  if (value) {
    document.body.style.setProperty(name, value);
  } else {
    document.body.style.removeProperty(name);
  }
}

const px = (n: number) => `${n}px`;

/** Applies `xtermux.*` appearance settings as CSS variables, theme color overrides and custom CSS. */
export function applyStyle(): void {
  const s = config.style;
  const p = s.padding;
  setVar('--tx-pad', `${px(p.top)} ${px(p.right)} ${px(p.bottom)} ${px(p.left)}`);
  setVar('--tx-pad-left', px(p.left));
  setVar('--tx-pad-top', px(p.top));
  setVar('--tx-splitter', px(s.splitterSize));
  setVar('--tx-border-w', px(s.paneBorderWidth));
  setVar('--tx-radius', px(s.paneBorderRadius));
  setVar('--tx-tab-h', s.tabHeight ? px(s.tabHeight) : undefined);
  setVar('--tx-tab-max-w', px(s.tabMaxWidth));
  setVar('--tx-tab-font', s.tabFontFamily || undefined);
  setVar('--tx-tab-font-size', s.tabFontSize ? px(s.tabFontSize) : undefined);
  setVar('--tx-title-h', px(s.paneTitleBarHeight));

  // Theme colors: VS Code sets `--vscode-*` on <html>; values set on <body> win for every descendant.
  colorVars.forEach((v) => document.body.style.removeProperty(v));
  colorVars = Object.entries(s.colors).map(([id, color]) => {
    const name = `--vscode-${id.replace(/\./g, '-')}`;
    document.body.style.setProperty(name, color);
    return name;
  });

  if (s.customCss) {
    if (!customStyle) {
      customStyle = document.createElement('style');
      customStyle.id = 'xtermux-custom-css';
    }
    customStyle.textContent = s.customCss;
    document.head.appendChild(customStyle); // keep it last
  } else {
    customStyle?.remove();
  }
}
