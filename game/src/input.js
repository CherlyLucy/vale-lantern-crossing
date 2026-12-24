// Keyboard + mouse input: held keys, one-shot presses, drag-to-look and
// wheel zoom. The game loop polls this; nothing here knows the rules.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.dragYaw = 0;
    this.wheel = 0;
    this.clicked = false;
    let dragging = false, lastX = 0;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; this.clicked = true; });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this.dragYaw -= (e.clientX - lastX) * 0.0052;
      lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); },
      { passive: false });
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }
  /** True once per physical press. */
  hit(...names) { return names.some((n) => this.pressed.has(n)); }
  /** Call at the end of each frame. */
  endFrame() { this.pressed.clear(); this.dragYaw = 0; this.wheel = 0; this.clicked = false; }
}
