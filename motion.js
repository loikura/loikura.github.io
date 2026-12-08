import { createWeather } from './weather.js';
import { createCoverCutouts } from './cover-cutouts.js';
import { get, preferredMotion, storage } from './site-preferences.js';

const visual = document.querySelector('.hero-visual');
const root = document.documentElement;
const title = get('hero-title');
const weatherStyles = { day: 'daylight', dusk: 'leaves', night: 'rain' };
const paintInterval = 1000 / 30;
let theme = root.dataset.theme;
let scene;
let nightModule;
let cutouts;
const weather = createWeather(get('home-weather'), weatherStyles[theme]);
let view = false;
let frame = 0;
let previous = 0;
let nextPaint = 0;
let elapsed = 0;
let paused = storage.read('yorunote-motion-v3') ?? preferredMotion.matches;

function resizeCover() {
  if (!view || root.dataset.routeCut) return;
  if (theme === 'night') {
    if (!nightModule && !paused) {
      nightModule = import('./night-scene.js').then(({ setupScene }) => {
        scene = setupScene(get('scene'));
      }).catch(error => {
        nightModule = undefined;
        console.warn('夜景封面加载失败。', error);
      });
    }
    scene?.resize();
    scene?.render(elapsed);
  } else {
    if (cutouts === undefined && !paused) cutouts = createCoverCutouts(get('cover-cutouts'), visual.querySelector('.hero-image'));
    cutouts?.setTheme(theme);
    cutouts?.resize();
    cutouts?.render(elapsed);
  }
}

function falling(time) {
  frame = requestAnimationFrame(falling);
  if (time + .5 < nextPaint) return;
  const delta = previous ? Math.min(.09, (time - previous) / 1000) : 0;
  nextPaint = previous ? Math.max(time + paintInterval / 2, nextPaint + paintInterval) : time + paintInterval;
  previous = time;
  elapsed = (elapsed + delta) % 600;
  if (view) (theme === 'night' ? scene : cutouts)?.render(elapsed);
  weather?.render(delta, elapsed);
}

function syncLoop() {
  cancelAnimationFrame(frame);
  previous = 0;
  nextPaint = 0;
  if (paused || (!view && theme === 'day')) {
    weather?.clear();
  } else if (!document.hidden && !root.dataset.routeCut) {
    frame = requestAnimationFrame(falling);
  }
}

function updateEffects() {
  const motion = get('motion');
  motion.setAttribute('aria-pressed', String(paused));
  get('motion-label').textContent = paused ? '播放动效' : '暂停动效';
  get('motion-icon').textContent = paused ? '▷' : 'Ⅱ';
  root.dataset.motion = paused ? 'paused' : 'playing';
  document.dispatchEvent(new Event('yorunote:motion'));
  title.toggleAttribute('data-typing', theme === 'dusk' && (!preferredMotion.matches || !paused));
  resizeCover();
  syncLoop();
}

new ResizeObserver(resizeCover).observe(visual);
addEventListener('resize', () => weather?.resize());
new IntersectionObserver(([region]) => {
  if (view === region.isIntersecting) return;
  view = region.isIntersecting;
  visual.toggleAttribute('data-visible', view);
  if (view) resizeCover();
  if (theme === 'day') syncLoop();
}).observe(visual);
document.addEventListener('visibilitychange', updateEffects);
document.addEventListener('yorunote:route', updateEffects);
document.addEventListener('yorunote:theme', () => {
  theme = root.dataset.theme;
  weather?.setStyle(weatherStyles[theme]);
  updateEffects();
});
preferredMotion.addEventListener('change', () => {
  paused = storage.read('yorunote-motion-v3') ?? preferredMotion.matches;
  updateEffects();
});
get('motion').addEventListener('click', () => {
  paused = !paused;
  storage.write('yorunote-motion-v3', paused);
  updateEffects();
});
weather?.resize();
updateEffects();
