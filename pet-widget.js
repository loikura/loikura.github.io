import { bindPointerDrag } from './pointer-drag.js';
import { storage } from './site-preferences.js';

const visibilityKey = 'yorunote-pet-visible';
const positionKey = 'yorunote-pet-launcher-position';
const edge = 8;
const controls = document.createElement('aside');
controls.className = 'pet-controls';
controls.setAttribute('aria-label', '大肥鱼控制');
controls.innerHTML = [
  '<button class="pet-launcher" type="button" aria-label="大肥鱼，可拖动" aria-expanded="false" aria-controls="pet-controls-panel">',
  '  <img src="/media/companion/poster.webp" alt="" width="34" height="34" draggable="false">',
  '</button>',
  '<div class="pet-controls-panel" id="pet-controls-panel" role="group" aria-label="大肥鱼" hidden>',
  '  <strong>大肥鱼</strong>',
  '  <p class="pet-controls-status" role="status"></p>',
  '  <div class="pet-controls-actions">',
  '    <button type="button" class="primary" data-pet-visibility="show">召唤</button>',
  '    <button type="button" class="outline" data-pet-visibility="hide">让它离开</button>',
  '  </div>',
  '</div>'
].join('\n');
const launcher = controls.querySelector('.pet-launcher');
const panel = controls.querySelector('.pet-controls-panel');
const status = controls.querySelector('.pet-controls-status');
const summon = controls.querySelector('[data-pet-visibility="show"]');
const dismiss = controls.querySelector('[data-pet-visibility="hide"]');
let pet;
let position = storage.read(positionKey);
let drag;
let draftPosition;
let ignoreClick = false;

function preferredVisibility() {
  return document.body.classList.contains('home-document') || storage.read(visibilityKey) === true;
}

function mountPet() {
  pet = document.createElement('aside');
  pet.className = 'pet';
  pet.id = 'pet';
  pet.setAttribute('aria-label', '网页宠物大肥鱼');
  pet.innerHTML = [
    '<div class="pet-message" id="pet-message" role="status"></div>',
    '<div class="pet-avatar">',
    '  <img id="pet-poster" src="/media/companion-hd/poster.webp" alt="" draggable="false">',
    '  <canvas id="pet-sprite" aria-hidden="true" hidden></canvas>',
    '  <button class="pet-hit" id="pet-hit" type="button" aria-label="摸摸大肥鱼，也可拖动"></button>',
    '</div>'
  ].join('\n');
  document.body.append(pet);
  import('./pet.js').catch(() => {
    // The still image remains available if animation assets cannot load.
  });
}

function showPet(visible) {
  if (visible && !pet) mountPet();
  if (pet && pet.hidden === visible) {
    pet.hidden = !visible;
    document.dispatchEvent(new Event('yorunote:pet'));
  }
  controls.toggleAttribute('data-pet-present', visible);
  launcher.title = visible ? '大肥鱼在这里' : '召唤大肥鱼';
  status.textContent = launcher.title;
  summon.disabled = visible;
  dismiss.disabled = !visible;
}


function viewport() {
  const visual = window.visualViewport;
  return {
    left: visual?.offsetLeft ?? 0,
    top: visual?.offsetTop ?? 0,
    width: Math.min(visual?.width ?? innerWidth, document.documentElement.clientWidth),
    height: visual?.height ?? innerHeight
  };
}

function bounds() {
  const view = viewport();
  return {
    left: view.left + edge, top: view.top + edge,
    width: Math.max(0, view.width - controls.offsetWidth - 2 * edge),
    height: Math.max(0, view.height - controls.offsetHeight - 2 * edge)
  };
}

function moveTo(left, top) {
  const area = bounds();
  const x = Math.max(0, Math.min(left - area.left, area.width));
  const y = Math.max(0, Math.min(top - area.top, area.height));
  controls.style.inset = (area.top + y) + 'px auto auto ' + (area.left + x) + 'px';
  return [area.width ? x / area.width : 0, area.height ? y / area.height : 0];
}

function positionPanel() {
  if (panel.hidden) return;
  const anchor = controls.getBoundingClientRect();
  const view = viewport();
  const minX = view.left + edge;
  const maxX = Math.max(minX, view.left + view.width - panel.offsetWidth - edge);
  const minY = view.top + edge;
  const maxY = Math.max(minY, view.top + view.height - panel.offsetHeight - edge);
  const above = anchor.top - panel.offsetHeight - 9;
  const left = Math.min(maxX, Math.max(minX, anchor.right - panel.offsetWidth));
  const top = Math.min(maxY, Math.max(minY, above < minY ? anchor.bottom + 9 : above));
  panel.style.inset = (top - anchor.top) + 'px auto auto ' + (left - anchor.left) + 'px';
}

function restorePosition() {
  if (Array.isArray(position) && position.length === 2 && position.every(Number.isFinite)) {
    const area = bounds();
    moveTo(area.left + position[0] * area.width, area.top + position[1] * area.height);
  } else controls.style.removeProperty('inset');
  positionPanel();
}

function savePosition(next) {
  position = next;
  storage.write(positionKey, next);
}

function setOpen(open, returnFocus = false) {
  panel.hidden = !open;
  launcher.setAttribute('aria-expanded', String(open));
  if (open) positionPanel();
  if (returnFocus) launcher.focus({ preventScroll: true });
}

function choose(visible) {
  storage.write(visibilityKey, visible);
  showPet(visible);
  setOpen(false, true);
}


launcher.addEventListener('pointerdown', () => { ignoreClick = false; });
bindPointerDrag(launcher, {
  move(event, start) {
    if (!drag) {
      const { left, top } = controls.getBoundingClientRect();
      drag = { left, top };
      ignoreClick = true;
      setOpen(false);
    }
    draftPosition = moveTo(drag.left + event.clientX - start.clientX, drag.top + event.clientY - start.clientY);
  },
  finish(commit) {
    if (commit) savePosition(draftPosition);
    drag = undefined;
    restorePosition();
  }
});
launcher.addEventListener('keydown', event => {
  const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!direction) return;
  event.preventDefault();
  const { left, top } = controls.getBoundingClientRect();
  const step = event.shiftKey ? 48 : 16;
  savePosition(moveTo(left + direction[0] * step, top + direction[1] * step));
  positionPanel();
});
launcher.addEventListener('click', event => {
  if (ignoreClick && event.detail) {
    ignoreClick = false;
    return;
  }
  setOpen(panel.hidden);
});

summon.addEventListener('click', () => choose(true));
dismiss.addEventListener('click', () => choose(false));

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
    event.preventDefault();
    setOpen(false, true);
  }
});
document.addEventListener('click', event => {
  if (!panel.hidden && !controls.contains(event.target)) setOpen(false);
});
document.addEventListener('yorunote:route', () => {
  if (document.documentElement.dataset.routeCut) setOpen(false);
});
window.addEventListener('storage', event => {
  if (!event.key || event.key === visibilityKey) {
    const visible = storage.read(visibilityKey);
    showPet(typeof visible === 'boolean' ? visible : preferredVisibility());
  }
  if (!event.key || event.key === positionKey) {
    position = storage.read(positionKey);
    if (!drag) restorePosition();
  }
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  showPet(preferredVisibility());
  position = storage.read(positionKey);
  restorePosition();
});

window.addEventListener('resize', restorePosition);
window.visualViewport?.addEventListener('resize', restorePosition);
window.visualViewport?.addEventListener('scroll', restorePosition);
document.body.append(controls);
restorePosition();
showPet(preferredVisibility());
