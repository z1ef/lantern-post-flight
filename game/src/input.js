// Keyboard and mouse controls. Keys steer pitch, bank and throttle;
// holding the mouse button steers toward the pointer instead. One-shot
// actions (drop, pause, start) are queued so the game loop consumes them.

import { clamp } from './rng.js';

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseSeen: false,
    queued: [],
    consume(action) {
      const index = this.queued.indexOf(action);
      if (index === -1) return false;
      this.queued.splice(index, 1);
      return true;
    },
    controls() {
      let pitchIn = 0;
      let bankIn = 0;
      let throttleDelta = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) pitchIn += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) pitchIn -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) bankIn -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) bankIn += 1;
      if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyR')) throttleDelta += 0.55;
      if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyF')) throttleDelta -= 0.55;
      if (this.mouseDown && this.mouseSeen) {
        bankIn = clamp(this.mouseX * 1.6, -1, 1);
        pitchIn = clamp(-this.mouseY * 1.5, -1, 1);
      }
      return { pitchIn, bankIn, throttleDelta };
    },
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') input.queued.push('drop');
    if (event.code === 'Enter') input.queued.push('confirm');
    if (event.code === 'KeyP' || event.code === 'Escape') input.queued.push('pause');
    if (event.code === 'KeyM') input.queued.push('mute');
    if (event.code === 'Digit1') input.queued.push('difficulty0');
    if (event.code === 'Digit2') input.queued.push('difficulty1');
    if (event.code === 'Digit3') input.queued.push('difficulty2');
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    input.mouseSeen = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    input.mouseDown = true;
    input.queued.push('click');
    input.clickX = event.offsetX;
    input.clickY = event.offsetY;
  });
  window.addEventListener('pointerup', () => {
    input.mouseDown = false;
  });

  return input;
}
