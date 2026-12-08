import { bindPointerDrag } from './pointer-drag.js';
import { storage } from './site-preferences.js';

function setupReveal(region, trigger, panel, companion, hideOnMouseLeave = false) {
  let hovered = false;
  let pinned = false;
  const contains = target => region.contains(target) || companion?.contains(target);

  function reflect() {
    const open = hovered || pinned;
    trigger.setAttribute('aria-expanded', String(open));
    companion?.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
  }

  function close() {
    hovered = false;
    pinned = false;
    reflect();
  }

  region.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || region.hasAttribute('data-dragging')) return;
    hovered = true;
    reflect();
  });

  region.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = false;
    const focused = document.activeElement;
    const keyboardFocus = panel.contains(focused) && focused.matches(':focus-visible');
    if (hideOnMouseLeave && !keyboardFocus) pinned = false;
    if (keyboardFocus) pinned = true;
    else if (!pinned && panel.contains(focused)) focused.blur();
    reflect();
  });

  function toggle() {
    if (pinned) close();
    else {
      pinned = true;
      reflect();
    }
    return pinned;
  }

  trigger.addEventListener('click', event => {
    if (hovered && event.pointerType === 'mouse') return;
    toggle();
  });

  region.addEventListener('focusout', event => {
    if (!contains(event.relatedTarget)) close();
  });

  document.addEventListener('pointerdown', event => {
    if (!contains(event.target)) close();
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panel.inert) return;
    if (panel.contains(document.activeElement)) trigger.focus();
    close();
  });

  reflect();
  return { toggle, close };
}

const dock = document.querySelector('.site-dock');
const dockTab = dock.querySelector('.site-dock-tab');
const dockReveal = setupReveal(dock, dockTab, dock.querySelector('.site-dock-links'));
const positionKey = 'yorunote-dock-position';
let position = storage.read(positionKey);
let draftPosition;
let dragTop;
let ignoreDockClick = false;

function positionDock(value) {
  dock.dataset.side = value?.side === 'right' ? 'right' : 'left';
  if (Number.isFinite(value?.height)) {
    dock.style.setProperty('--note-position', Math.min(1, Math.max(0, value.height)) * 100 + 'dvh');
  } else dock.style.removeProperty('--note-position');
}

function saveDock(value) {
  position = value;
  storage.write(positionKey, value);
  positionDock(value);
}

function readDock() {
  if (dragTop !== undefined) return;
  position = storage.read(positionKey);
  positionDock(position);
}

dockTab.setAttribute('aria-description', '拖动便条，或用方向键调整位置');
dockTab.addEventListener('pointerdown', () => { ignoreDockClick = false; });
dockTab.addEventListener('click', event => {
  if (!ignoreDockClick || !event.detail) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

bindPointerDrag(dockTab, {
  move(event, start) {
    if (dragTop === undefined) {
      dragTop = dock.getBoundingClientRect().top;
      ignoreDockClick = true;
      dock.dataset.dragging = '';
      dockReveal.close();
    }
    draftPosition = {
      side: event.clientX < innerWidth / 2 ? 'left' : 'right',
      height: (dragTop + event.clientY - start.clientY) / innerHeight
    };
    positionDock(draftPosition);
  },
  finish(commit) {
    if (commit) saveDock(draftPosition);
    else positionDock(position);
    dragTop = undefined;
    delete dock.dataset.dragging;
  }
});

dockTab.addEventListener('keydown', event => {
  const directions = { ArrowLeft: ['left', 0], ArrowRight: ['right', 0], ArrowUp: [dock.dataset.side, -24], ArrowDown: [dock.dataset.side, 24] };
  if (!(event.key in directions)) return;
  event.preventDefault();
  const [side, offset] = directions[event.key];
  saveDock({ side, height: (dock.getBoundingClientRect().top + offset) / innerHeight });
});

positionDock(position);
addEventListener('pageshow', readDock);
addEventListener('storage', event => {
  if (event.key === positionKey) readDock();
});

const topBar = document.querySelector('.site-header-reveal');

if (topBar) {
  const toolbar = topBar.querySelector('.site-header');
  const tools = dock.querySelector('.site-dock-tools');
  const hideOnMouseLeave = topBar.hasAttribute('data-hide-on-mouse-leave');
  const topReveal = setupReveal(topBar, topBar.querySelector('.site-header-edge'), toolbar, tools, hideOnMouseLeave);
  tools.addEventListener('click', event => {
    const open = topReveal.toggle();
    if (open && event.detail === 0) toolbar.querySelector('select, button').focus();
  });
}
