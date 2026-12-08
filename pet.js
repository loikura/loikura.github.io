
// Playback adapts the MIT-licensed dsh-dafeiyu 0.1.23 WebUI renderer and
// desktop idle-overlay rules to a standalone page. See DAFEIYU-PLUGIN-MIT.txt.
import manifest from './companion-manifest.js';
import { get, preferredMotion, storage } from './site-preferences.js';

const { width, height, columns, chunkFrames, clips, microClips, idleRanges, interactionCooldown } = manifest;
const pet = get('pet');
const heroMotion = get('motion');
const hit = get('pet-hit');
const canvas = get('pet-sprite');
const poster = get('pet-poster');
const ctx = canvas.getContext('2d');
const speech = get('pet-message');
const atlases = new Map();
let clip = null;
let requestedClip = null;

let index = 0;
let spent = 0;
let previous = 0;
let raf = 0;
let microTimer = 0;
let speechTimer = 0;
let pending = 0;
let lastMicro = '';
let lastInteraction = -Infinity;
let gesture = null;
let releasedDrag = false;
let moving = false;

const originalActions = ['lion-dance', 'spin', 'cat', 'curtsy', 'cube', 'snowman', 'ghost'];
const idleActions = [...originalActions, ...microClips];
let originalAction;
let sawLionDance = false;

function releaseOriginalAction() {
  if (!originalAction) return;
  const video = originalAction;
  originalAction = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
  video.remove();
  delete pet.dataset.originalAction;
  paint();
}

function playOriginalAction(name) {
  const video = document.createElement('video');
  originalAction = video;
  video.hidden = true;
  video.className = 'pet-original-action';
  video.setAttribute('aria-hidden', 'true');
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;

  function finish() {
    if (originalAction !== video) return;
    releaseOriginalAction();
    scheduleMicro();
  }

  video.addEventListener('playing', () => {
    if (originalAction !== video) return;
    canvas.hidden = true;
    poster.hidden = true;
    video.hidden = false;
    pet.dataset.originalAction = name;
  });
  video.addEventListener('ended', finish, { once: true });
  video.addEventListener('error', finish, { once: true });
  pet.querySelector('.pet-avatar').append(video);
  video.src = '/media/companion-actions/' + name + '.webm';
  video.play().catch(finish);
}

function atlas(name, chunk = 0) {
  const key = name + '-' + chunk;
  let record = atlases.get(key);
  if (!record) {
    const sprite = new Image();
    record = { image: null, loaded: null };
    sprite.src = '/media/companion-web/' + key + '.webp';
    record.loaded = sprite.decode().then(() => (record.image = sprite)).catch(() => {
      if (atlases.get(key) === record) atlases.delete(key);
      return null;
    });
  }
  // Hold the current and upcoming strips, with a small cache for transitions.
  atlases.delete(key);
  atlases.set(key, record);
  if (atlases.size > 6) {
    const old = [...atlases.keys()].find(name => name !== 'idle-0' && name !== key);
    atlases.delete(old);
  }
  return record;
}

function paint() {
  if (!clip || !ctx || originalAction?.hidden === false) return;
  const chunk = Math.floor(index / chunkFrames);
  const tile = index % chunkFrames;
  const { image } = atlas(clip, chunk);
  if (!image) return;
  ctx.clearRect(0, 0, width, height);
  const tileWidth = image.naturalWidth / columns;
  const tileHeight = tileWidth * height / width;
  ctx.drawImage(image, (tile % columns) * tileWidth, Math.floor(tile / columns) * tileHeight,
    tileWidth, tileHeight, 0, 0, width, height);
  const active = clips[clip];
  const next = chunk + 1;
  if (tile >= chunkFrames - 27 && next * chunkFrames < active.count) atlas(clip, next);
  poster.hidden = true;
  canvas.hidden = false;
}

async function play(name, interrupt = false) {
  releaseOriginalAction();
  if (!interrupt && (clip === name || requestedClip === name)) return;
  requestedClip = name;
  const revision = ++pending;
  const ready = await atlas(name).loaded;
  if (revision !== pending) return;
  requestedClip = null;
  if (!ready) return;
  clip = name;
  index = 0;
  spent = 0;
  previous = 0;
  pet.dataset.clip = name;
  paint();
}

function scheduleMicro(first = false) {
  clearTimeout(microTimer);
  if (!moving || document.hidden || originalAction) return;
  const [min, max] = first || !sawLionDance ? [3600, 4700] : idleRanges.lively;
  microTimer = setTimeout(async () => {
    if (clip !== 'idle' || requestedClip || gesture?.moved) {
      scheduleMicro();
      return;
    }
    const next = idleActions.filter(name => name !== lastMicro);
    lastMicro = !sawLionDance ? 'lion-dance' : next[Math.floor(Math.random() * next.length)];
    if (originalActions.includes(lastMicro)) {
      sawLionDance = true;
      playOriginalAction(lastMicro);
      return;
    }
    await play(lastMicro);
    if (clip === 'idle') scheduleMicro();
  }, min + Math.random() * (max - min));
}

function tick(now) {
  if (clip && previous && originalAction?.hidden !== false) {
    const active = clips[clip];
    const delta = Math.min(now - previous, 180);
    spent += delta;
    if (spent >= active.frameMs) {
      const next = index + Math.floor(spent / active.frameMs);
      spent %= active.frameMs;
      if (active.loop || next < active.count) {
        index = next % active.count;
        paint();
      } else if (index !== active.count - 1) {
        index = active.count - 1;
        paint();
      } else if (!requestedClip || requestedClip === 'idle') {
        play('idle').then(() => { if (clip === 'idle') scheduleMicro(); });
      }
    }
  }
  previous = now;
  raf = requestAnimationFrame(tick);
}

function prefersStillPet() {
  return heroMotion ? heroMotion.getAttribute('aria-pressed') === 'true' :
    storage.read('yorunote-motion-v3') ?? preferredMotion.matches;
}

function updateMotion(first = false) {
  moving = !pet.hidden && !prefersStillPet() && !document.documentElement.dataset.routeCut;
  cancelAnimationFrame(raf);
  clearTimeout(microTimer);
  previous = 0;
  if (moving && !document.hidden) {
    const active = originalAction;
    active?.play().catch(() => {
      if (originalAction === active) {
        releaseOriginalAction();
        scheduleMicro();
      }
    });
    raf = requestAnimationFrame(tick);
    if (clip === 'idle') scheduleMicro(first);
  } else {
    originalAction?.pause();
  }
}

function say(message) {
  clearTimeout(speechTimer);
  speech.textContent = message;
  speechTimer = setTimeout(() => { speech.textContent = ''; }, 1800);
}

function moveTo(x, y) {
  const left = Math.max(6, Math.min(x, innerWidth - pet.offsetWidth - 6));
  const top = Math.max(6, Math.min(y, innerHeight - pet.offsetHeight - 6));
  pet.style.inset = top + 'px auto auto ' + left + 'px';
  pet.dataset.bubbleBelow = String(top < 76);
  return [left, top];
}

function restore() {
  if (pet.hidden) return;
  const saved = storage.read('loikura-companion-position');
  if (Array.isArray(saved) && saved.length === 2 && saved.every(Number.isFinite)) {
    moveTo(saved[0] * innerWidth, saved[1] * innerHeight);
  }
}

hit.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  const { left, top } = pet.getBoundingClientRect();
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, left, top, moved: false };
  releasedDrag = false;
  hit.setPointerCapture(event.pointerId);
});

hit.addEventListener('pointermove', event => {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (!gesture.moved && Math.abs(dx) + Math.abs(dy) <= 5) return;
  if (!gesture.moved) {
    gesture.moved = true;
    clearTimeout(microTimer);
    if (moving) play('dragging', true);
  }
  moveTo(gesture.left + dx, gesture.top + dy);
});

function release(event) {
  if (gesture?.id !== event.pointerId) return;
  if (gesture.moved) {
    releasedDrag = true;
    const { left, top } = pet.getBoundingClientRect();
    storage.write('loikura-companion-position', [left / innerWidth, top / innerHeight]);
    if (moving) play('dragging_release', true);
  }
  gesture = null;
}

for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  hit.addEventListener(event, release);
}
hit.addEventListener('click', event => {
  if (releasedDrag && event.detail) {
    releasedDrag = false;
    return;
  }
  const now = performance.now();
  if (now - lastInteraction < interactionCooldown || ['head_pat', 'poke', 'tail', 'dragging_release'].includes(clip)) return;
  lastInteraction = now;
  const rect = pet.querySelector('.pet-avatar').getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  let action = 'poke';
  let message = '怎么突然戳我？';
  if (event.detail === 0 || y < .45) {
    action = 'head_pat';
    message = '摸摸头……';
  } else if (x > .72) {
    action = 'tail';
    message = '尾巴会冒泡哦。';
  }
  say(message);
  if (moving) {
    clearTimeout(microTimer);
    play(action, true);
  }
});

let initialized = false;
function initializePet() {
  if (initialized || pet.hidden || prefersStillPet() || document.documentElement.dataset.routeCut) return;
  initialized = true;
  play('idle').then(() => updateMotion(true));
}

function syncMotion() {
  initializePet();
  updateMotion();
}

document.addEventListener('yorunote:motion', syncMotion);
if (!heroMotion) document.addEventListener('yorunote:route', syncMotion);
document.addEventListener('yorunote:pet', () => {
  if (pet.hidden) {
    clearTimeout(speechTimer);
    speech.textContent = '';
  } else restore();
  syncMotion();
});
preferredMotion.addEventListener('change', syncMotion);
window.addEventListener('storage', event => {
  if (!heroMotion && event.key === 'yorunote-motion-v3') syncMotion();
});
document.addEventListener('visibilitychange', () => updateMotion());
window.addEventListener('resize', restore);
restore();
canvas.width = width;
canvas.height = height;
initializePet();
