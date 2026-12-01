// Keyboard and mouse, read fresh every frame. Tapped keys (interact, craft,
// swing, pause) report once per press; held keys report while down. The
// craft panel's number keys and the pack's use keys share the same row.
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mousePressed = false;

  function codeToAction(code) {
    switch (code) {
      case 'KeyW': case 'ArrowUp': return 'up';
      case 'KeyS': case 'ArrowDown': return 'down';
      case 'KeyA': case 'ArrowLeft': return 'left';
      case 'KeyD': case 'ArrowRight': return 'right';
      case 'KeyE': return 'gather';
      case 'Space': return 'swing';
      default: return null;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    pressed.add(event.code);
    const action = codeToAction(event.code);
    if (action) held.add(action);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    const action = codeToAction(event.code);
    if (action) held.delete(action);
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) mousePressed = true;
  });

  return {
    /** The frame's held and tapped input; call once per frame. */
    read() {
      const snapshot = {
        up: held.has('up'),
        down: held.has('down'),
        left: held.has('left'),
        right: held.has('right'),
        gather: held.has('gather'),
        interactPressed: pressed.has('KeyE'),
        swingPressed: pressed.has('Space') || mousePressed,
        craftPressed: pressed.has('KeyC'),
        pausePressed: pressed.has('KeyP') || pressed.has('Escape'),
        restartPressed: pressed.has('KeyR'),
        startPressed: pressed.has('Enter'),
        mutePressed: pressed.has('KeyM'),
        useSlot: -1,
        craftSlot: -1,
        mouseX,
        mouseY,
        mousePressed,
      };
      for (let i = 0; i < 7; i += 1) {
        if (pressed.has(`Digit${i + 1}`)) {
          snapshot.useSlot = i;
          snapshot.craftSlot = i;
        }
      }
      pressed.clear();
      mousePressed = false;
      return snapshot;
    },
  };
}
