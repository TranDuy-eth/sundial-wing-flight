/**
 * Keyboard and optional mouse-yoke flight control handler for Sundial Wing.
 */
export function createInputControls(canvas) {
  const keys = new Set();
  let flaps = false;
  let gear = true;
  let mouseYoke = false;
  let mouseRoll = 0;
  let mousePitch = 0;

  const events = {
    drop: false,
    cameraToggle: false,
    restart: false,
    briefingToggle: false,
  };

  function isFlightKey(code) {
    return (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    );
  }

  function onKeyDown(e) {
    if (isFlightKey(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === 'KeyF') flaps = !flaps;
      else if (e.code === 'KeyG') gear = !gear;
      else if (e.code === 'Space') events.drop = true;
      else if (e.code === 'KeyC') events.cameraToggle = true;
      else if (e.code === 'KeyR') events.restart = true;
      else if (e.code === 'KeyP' || e.code === 'Escape') events.briefingToggle = true;
      else if (e.code === 'KeyM') {
        mouseYoke = !mouseYoke;
        mouseRoll = 0;
        mousePitch = 0;
      }
    }
    keys.add(e.code);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
  }

  function onPointerMove(e) {
    if (!mouseYoke || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouseRoll = Math.max(-1, Math.min(1, nx * 1.25));
    mousePitch = Math.max(-1, Math.min(1, ny * 1.25));
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  if (canvas) {
    canvas.addEventListener('pointermove', onPointerMove);
  }

  function axis(negCodes, posCodes) {
    let val = 0;
    for (const c of negCodes) if (keys.has(c)) val -= 1;
    for (const c of posCodes) if (keys.has(c)) val += 1;
    return Math.max(-1, Math.min(1, val));
  }

  function getControlState() {
    const kbPitch = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    const kbRoll = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
    const yaw = axis(['KeyQ'], ['KeyE']);
    const throttleDelta = axis(
      ['ControlLeft', 'ControlRight', 'Minus'],
      ['ShiftLeft', 'ShiftRight', 'Equal'],
    );

    const pitch = kbPitch !== 0 ? kbPitch : mouseYoke ? mousePitch : 0;
    const roll = kbRoll !== 0 ? kbRoll : mouseYoke ? mouseRoll : 0;

    return {
      pitch,
      roll,
      yaw,
      throttleDelta,
      wep: keys.has('KeyX'),
      brakes: keys.has('KeyB'),
      flaps,
      gear,
      mouseYoke,
    };
  }

  function consumeEvents() {
    const snapshot = { ...events };
    events.drop = false;
    events.cameraToggle = false;
    events.restart = false;
    events.briefingToggle = false;
    return snapshot;
  }

  function syncAircraftState(state) {
    if (!state) return;
    if (typeof state.flaps === 'boolean') flaps = state.flaps;
    if (typeof state.gear === 'boolean') gear = state.gear;
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    if (canvas) {
      canvas.removeEventListener('pointermove', onPointerMove);
    }
  }

  return {
    getControlState,
    consumeEvents,
    syncAircraftState,
    dispose,
  };
}
