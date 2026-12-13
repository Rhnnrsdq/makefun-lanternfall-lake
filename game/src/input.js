// Keyboard + mouse. Converts DOM events into canvas-space actions for main.js.
import { W, H } from './config.js';

/**
 * handlers: { down(), up(), aimBy(deltaDeg), aimAt(x, y), key(code), click(x, y) -> bool (consumed), gesture() }
 */
export function attachInput(canvas, handlers) {
  const state = { mouse: null, arrows: 0, spaceDown: false, mouseDown: false };
  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  window.addEventListener('keydown', (e) => {
    handlers.gesture();
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Space') { state.spaceDown = true; handlers.down(); return; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') state.arrows = e.code === 'ArrowUp' ? 1 : -1;
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') state.arrows = e.code === 'ArrowDown' ? -1 : 1;
    handlers.key(e.code);
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') { state.spaceDown = false; if (!state.mouseDown) handlers.up(); }
    if (e.code.startsWith('Arrow')) state.arrows = 0;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    handlers.gesture();
    const p = toCanvas(e);
    state.mouse = p;
    if (handlers.click(p.x, p.y)) return;
    state.mouseDown = true;
    handlers.down();
  });
  window.addEventListener('mouseup', () => {
    if (!state.mouseDown) return;
    state.mouseDown = false;
    if (!state.spaceDown) handlers.up();
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    state.mouse = p;
    handlers.aimAt(p.x, p.y);
  });
  canvas.addEventListener('mouseleave', () => { state.mouse = null; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => {
    if (state.spaceDown || state.mouseDown) handlers.up();
    state.spaceDown = state.mouseDown = false;
    state.arrows = 0;
  });
  /** Called once per frame: held arrow keys keep nudging the aim (left = steeper, right = flatter). */
  state.tick = (dt) => { if (state.arrows) handlers.aimBy(-state.arrows * 40 * dt); };
  return state;
}
