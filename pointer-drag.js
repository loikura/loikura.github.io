export function bindPointerDrag(handle, { scrollArea, move, finish }) {
  let start;
  let current;
  let moved = false;
  let frame;

  function scrollAndMove() {
    if (!start || !moved) return;
    const area = scrollArea === window ? { top: 0, bottom: innerHeight } : scrollArea.getBoundingClientRect();
    const up = Math.max(0, area.top + 54 - current.clientY);
    const down = Math.max(0, current.clientY - area.bottom + 54);
    const step = Math.min(15, down / 5) - Math.min(15, up / 5);
    if (step) {
      scrollArea.scrollBy({ top: step, behavior: 'instant' });
      move(current, start);
    }
    frame = requestAnimationFrame(scrollAndMove);
  }

  let listeners;
  const document = handle.ownerDocument;

  function update(event) {
    if (event.pointerId !== start?.pointerId) return;
    current = event;
    if (!moved) {
      if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < 5) return;
      moved = true;
      if (scrollArea) frame = requestAnimationFrame(scrollAndMove);
    }
    move(event, start);
  }

  function stop(commit) {
    const dragged = moved;
    cancelAnimationFrame(frame);
    listeners.abort();
    start = current = undefined;
    moved = false;
    if (dragged) finish(commit);
  }

  handle.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || start) return;
    start = current = event;
    listeners = new AbortController();
    const options = { signal: listeners.signal };
    document.addEventListener('pointermove', update, options);
    document.addEventListener('pointerup', up => {
      if (up.pointerId !== start.pointerId) return;
      if (moved && (up.clientX !== current.clientX || up.clientY !== current.clientY)) update(up);
      stop(true);
    }, options);
    document.addEventListener('pointercancel', cancel => {
      if (cancel.pointerId === start.pointerId) stop(false);
    }, options);
    document.defaultView.addEventListener('blur', () => stop(false), options);
    handle.setPointerCapture(event.pointerId);
  });
}
