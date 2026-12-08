const market = document.querySelector('.ratings-night-market');
const ranking = document.querySelector('.ratings-page');
const shutter = market.querySelector('.market-shutter');
const retract = document.querySelector('.market-retract');
const feed = document.querySelector('.ratings-feed');
let tiles = [];
let waitingForEntries;
function stopLaying() {
  waitingForEntries?.disconnect();
  waitingForEntries = null;
  for (const tile of tiles) tile.cancel();
  tiles = [];
}

function tileFrames(origin, rect, reduced) {
  const dx = origin.x - (rect.left + rect.width / 2);
  const dy = origin.y - (rect.top + rect.height / 2);
  return reduced ? [
    {opacity: 0, clipPath: 'inset(0 0 85% 0)'},
    {opacity: 1, clipPath: 'inset(0)'},
  ] : [
    {opacity: 0, transform: `translate(${dx}px, ${dy}px) perspective(850px) rotateX(72deg) scale(.26)`},
    {offset: .80, opacity: 1, transform: 'translateY(-4px) perspective(850px) rotateX(9deg) scale(.99)'},
    {opacity: 1, transform: 'none'},
  ];
}

function layTiles(origin) {
  if (!feed.childElementCount) return;
  stopLaying();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bounds = Array.from(feed.children, tile => tile.getBoundingClientRect());
  tiles = Array.from(feed.children, (tile, index) => {
    const rect = bounds[index];
    const frames = tileFrames(origin, rect, reduced);
    return tile.animate(frames, {
      duration: reduced ? 200 : 460, delay: Math.round(Math.sqrt(index) * (reduced ? 74 : 130)),
      easing: 'cubic-bezier(.20,.65,.28,1)', fill: 'backwards',
    });
  });
}

async function foldBoard() {
  if (document.body.dataset.board !== 'open') return;
  const rows = [...feed.children];
  const current = rows.map(row => {
    const style = getComputedStyle(row);
    return {opacity: style.opacity, transform: style.transform, clipPath: style.clipPath};
  });
  stopLaying();
  document.body.dataset.board = 'closing';
  ranking.inert = true;
  retract.disabled = true;
  shutter.hidden = false;
  shutter.inert = true;
  const door = shutter.getBoundingClientRect();
  const origin = {x: door.left + door.width / 2, y: door.bottom};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const visible = rows.map((row, index) => ({row, index, rect: row.getBoundingClientRect()}))
    .filter(({rect, index}) => rect.bottom > 0 && rect.top < innerHeight && +current[index].opacity > 0)
    .reverse();
  tiles = visible.map(({row, rect, index}, order) => {
    row.classList.add('market-folding');
    const [folded] = tileFrames(origin, rect, reduced);
    return row.animate([current[index], folded], {
      duration: reduced ? 240 : 460, delay: Math.round(Math.sqrt(order) * (reduced ? 80 : 130)),
      easing: 'cubic-bezier(.55,.06,.76,.44)', fill: 'both',
    });
  });
  await Promise.allSettled(tiles.map(tile => tile.finished));
  document.body.dataset.board = 'closed';
  for (const {row} of visible) row.classList.remove('market-folding');
  stopLaying();
  window.scrollTo({top: 0, behavior: 'instant'});
  shutter.setAttribute('aria-expanded', 'false');
  retract.hidden = true;
  retract.disabled = false;
  shutter.inert = false;
  shutter.focus({preventScroll: true});
}

function openBoard() {
  if (document.body.dataset.board !== 'closed') return;
  const door = shutter.getBoundingClientRect();
  document.body.dataset.board = 'open';
  shutter.setAttribute('aria-expanded', 'true');
  shutter.hidden = true;
  retract.hidden = false;
  ranking.inert = false;
  const origin = {x: door.left + door.width / 2, y: door.bottom};
  if (feed.childElementCount) layTiles(origin);
  else {
    waitingForEntries = new MutationObserver(() => layTiles(origin));
    waitingForEntries.observe(feed, {childList: true});
  }
  retract.focus({preventScroll: true});
}

shutter.addEventListener('click', openBoard);
retract.addEventListener('click', foldBoard);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) foldBoard();
});
