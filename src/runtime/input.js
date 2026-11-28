const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const ORBIT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const KEYBOARD_ORBIT_PIXELS_PER_SECOND = 650;
const KEY_ACTIONS = new Map([
  ['Space', 'jump'],
  ['KeyE', 'interact'],
  ['KeyQ', 'ultimate'],
  ['KeyF', 'attack'],
  ['Enter', 'advance'],
  ['NumpadEnter', 'advance'],
]);
const PRIMARY = 1;
const SECONDARY = 2;
const DRAG_THRESHOLD = 5;
const MOUSE_LOOK_FALLBACK = 'data-mouse-look-fallback';

export function createInput(canvas) {
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const keys = new Set();
  const pressed = new Set();
  let pointerId = null;
  let buttons = 0;
  let lastX = 0;
  let lastY = 0;
  let dragX = 0;
  let dragY = 0;
  let orbitX = 0;
  let orbitY = 0;
  let primaryStartX = 0;
  let primaryStartY = 0;
  let orbiting = false;
  let mouseLookEnabled = true;
  let mouseLookEngaged = false;
  let mouseLookRequested = false;
  let lastMouseX;
  let lastMouseY;

  function isMouseLocked() {
    return document.pointerLockElement === canvas;
  }

  function isMouseLooking() {
    return (mouseLookRequested && isMouseLocked()) || canvas.hasAttribute(MOUSE_LOOK_FALLBACK);
  }

  function followMouseOnFocus() {
    if (!mouseLookEnabled || isMouseLocked()) return;
    lastMouseX = undefined;
    lastMouseY = undefined;
    canvas.setAttribute(MOUSE_LOOK_FALLBACK, '');
  }

  function onKeyDown(event) {
    const { code } = event;
    if (code === 'Escape') {
      canvas.blur();
      return;
    }
    const action = KEY_ACTIONS.get(code);
    if ((!action && !MOVEMENT_KEYS.has(code) && !ORBIT_KEYS.has(code)) || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey) return;

    event.preventDefault();
    if (event.repeat || keys.has(code)) return;
    keys.add(code);
    if (action) pressed.add(action);
    if (MOVEMENT_KEYS.has(code) && !mouseLookEngaged && canvas.requestPointerLock) {
      engageMouseLook();
    }
  }

  function updateButtons(event) {
    if ((event.buttons & PRIMARY) && !(buttons & PRIMARY)) {
      primaryStartX = event.clientX;
      primaryStartY = event.clientY;
      orbiting = false;
      pressed.add('primary');
    }
    if ((buttons & PRIMARY) && !(event.buttons & PRIMARY) && !orbiting) pressed.add('attack');
    buttons = event.buttons;
  }

  function onPointerDown(event) {
    if (isMouseLocked()) return;
    if (mouseLookEnabled && event.pointerType === 'mouse') return;
    if (pointerId !== null || !(event.buttons & (PRIMARY | SECONDARY))) return;

    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointerId = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    updateButtons(event);
  }

  function onPointerMove(event) {
    if (event.pointerId !== pointerId) return;

    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (buttons & PRIMARY) {
      dragX += dx;
      dragY += dy;
      if (orbiting) {
        orbitX += dx;
        orbitY += dy;
      } else {
        const totalX = event.clientX - primaryStartX;
        const totalY = event.clientY - primaryStartY;
        if (Math.hypot(totalX, totalY) >= DRAG_THRESHOLD) {
          orbiting = true;
          orbitX += totalX;
          orbitY += totalY;
        }
      }
    }
    updateButtons(event);
  }

  function releasePointer() {
    const captured = pointerId;
    pointerId = null;
    buttons = 0;
    if (captured !== null && canvas.hasPointerCapture(captured)) {
      canvas.releasePointerCapture(captured);
    }
  }

  function resetDeltas() {
    dragX = 0;
    dragY = 0;
    orbitX = 0;
    orbitY = 0;
  }

  function clear() {
    keys.clear();
    pressed.clear();
    resetDeltas();
    releasePointer();
    mouseLookEngaged = false;
    mouseLookRequested = false;
    canvas.removeAttribute(MOUSE_LOOK_FALLBACK);
    if (isMouseLocked()) document.exitPointerLock();
  }

  function engageMouseLook() {
    if (!mouseLookEnabled || mouseLookRequested || isMouseLocked()) return;

    if (!mouseLookEngaged) {
      releasePointer();
      if (!isMouseLooking()) followMouseOnFocus();
    }
    mouseLookEngaged = true;
    if (canvas.requestPointerLock) {
      mouseLookRequested = true;
      canvas.requestPointerLock()?.catch(onPointerLockError);
    }
  }

  function onMouseClick(event) {
    if (!mouseLookEnabled || !event.detail || (event.pointerType && event.pointerType !== 'mouse')) return;

    canvas.focus({ preventScroll: true });
    engageMouseLook();
  }

  function onPointerLockError() {
    mouseLookRequested = false;
  }

  function onPointerLockChange() {
    if (isMouseLocked()) {
      if (!mouseLookRequested) document.exitPointerLock();
      else canvas.removeAttribute(MOUSE_LOOK_FALLBACK);
    } else if (mouseLookRequested) {
      clear();
      canvas.blur();
    }
  }

  canvas.addEventListener('keydown', onKeyDown, options);
  window.addEventListener('keyup', event => keys.delete(event.code), options);
  canvas.addEventListener('focus', followMouseOnFocus, options);
  canvas.addEventListener('click', onMouseClick, options);
  document.addEventListener('pointerlockchange', onPointerLockChange, options);
  document.addEventListener('pointerlockerror', onPointerLockError, options);
  canvas.addEventListener('mouseenter', event => {
    if (!canvas.hasAttribute(MOUSE_LOOK_FALLBACK)) return;
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
  }, options);
  canvas.addEventListener('mousemove', event => {
    if (!isMouseLooking()) return;
    const locked = isMouseLocked();
    orbitX += locked ? event.movementX : event.clientX - (lastMouseX ?? event.clientX);
    orbitY += locked ? event.movementY : event.clientY - (lastMouseY ?? event.clientY);
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
  }, options);
  function onMouseLookButton(event) {
    if (!mouseLookEngaged || !isMouseLooking()) return;
    if ((buttons & PRIMARY) && !(event.buttons & PRIMARY) && event.target === canvas) pressed.add('attack');
    buttons = event.buttons;
  }
  canvas.addEventListener('mousedown', onMouseLookButton, options);
  window.addEventListener('mouseup', onMouseLookButton, options);
  canvas.addEventListener('pointerdown', onPointerDown, options);
  canvas.addEventListener('pointermove', onPointerMove, options);
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== pointerId) return;
    onPointerMove(event);
    releasePointer();
  }, options);
  function onPointerCancel(event) {
    if (event.pointerId !== pointerId) return;
    pressed.delete('primary');
    resetDeltas();
    releasePointer();
  }
  canvas.addEventListener('pointercancel', onPointerCancel, options);
  canvas.addEventListener('lostpointercapture', onPointerCancel, options);
  canvas.addEventListener('contextmenu', event => event.preventDefault(), options);
  canvas.addEventListener('blur', clear, options);
  window.addEventListener('blur', clear, options);
  document.addEventListener('visibilitychange', clear, options);

  return {
    sample(dt = 0) {
      const orbitStep = KEYBOARD_ORBIT_PIXELS_PER_SECOND * dt;
      const actions = {
        moveX: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
        moveZ: Number(keys.has('KeyS')) - Number(keys.has('KeyW')),
        primaryHeld: Boolean(buttons & PRIMARY),
        secondaryHeld: Boolean(buttons & SECONDARY),
        primaryPressed: pressed.has('primary'),
        dragX, dragY,
        orbitX: orbitX + (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * orbitStep,
        orbitY: orbitY + (Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))) * orbitStep,
        jump: pressed.has('jump'),
        interact: pressed.has('interact'),
        attack: pressed.has('attack'),
        ultimate: pressed.has('ultimate'),
        advance: pressed.has('advance'),
      };
      pressed.clear();
      resetDeltas();
      return actions;
    },
    clear,
    setMouseLookEnabled(enabled) {
      mouseLookEnabled = enabled;
      clear();
      if (document.activeElement === canvas) followMouseOnFocus();
    },
    dispose() {
      listeners.abort();
      clear();
    },
  };
}
