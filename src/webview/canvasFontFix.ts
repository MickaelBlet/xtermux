// xterm's WebGL glyph atlas sets `ctx.font = "${italic} ${weight} ${size}px ${family}"`, which
// starts with a space for non-italic text. VS Code's Electron webviews reject such a value and
// keep `10px sans-serif` (tiny glyphs in wide cells); browsers accept it. Trim before assigning.
const desc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
if (desc?.set && desc.get) {
  const { get, set } = desc;
  Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {
    ...desc,
    get,
    set(this: CanvasRenderingContext2D, value: string) {
      set.call(this, typeof value === 'string' ? value.trim() : value);
    },
  });
}

export {};
