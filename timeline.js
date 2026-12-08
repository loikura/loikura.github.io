import { api } from './site.js';
import { bindTimelineWheel, chronologicalDay, day, dayCurveHeight, dayCurvePath } from './timeline-scale.js';

const scroll = document.querySelector('#timeline-scroll');
const days = document.querySelector('#timeline-days');
const back = document.querySelector('#timeline-back');
const forward = document.querySelector('#timeline-forward');
const jump = document.querySelector('#timeline-jump');
const status = document.querySelector('#timeline-status');
const range = document.querySelector('#timeline-range');
const form = document.querySelector('#timeline-search');
const keyword = document.querySelector('#timeline-keyword');
const matches = document.querySelector('#timeline-matches');
const searchStatus = document.querySelector('#timeline-search-status');
const results = document.querySelector('#timeline-results');
const reset = document.querySelector('#timeline-reset');
const more = document.querySelector('#timeline-more');
const zone = { timeZone: 'Asia/Shanghai' };
const date = new Intl.DateTimeFormat('zh-CN', { ...zone, month: 'numeric', day: 'numeric' });
const fullDate = new Intl.DateTimeFormat('zh-CN', { ...zone, year: 'numeric', month: 'numeric', day: 'numeric' });
const weekday = new Intl.DateTimeFormat('zh-CN', { ...zone, weekday: 'long' });
const clock = new Intl.DateTimeFormat('zh-CN', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const offset = 8 * 3600;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const svgNamespace = 'http://www.w3.org/2000/svg';
const dayEntries = new WeakMap();
const axisInset = 3;
const axisHeight = .15;
const cardEdges = [42, 58];
let week;
let weekLeft = 0;
let weekError = '';
let series;
let searchRequest;
let episodeRequest;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const timeTooltip = element('span', 'timeline-point-time');
timeTooltip.hidden = true;
timeTooltip.setAttribute('aria-hidden', 'true');
document.body.append(timeTooltip);

function showPointTime(event) {
  const point = event.target.closest('.timeline-point');
  if (!point) return;
  timeTooltip.textContent = point.getAttribute('aria-label');
  timeTooltip.hidden = false;
  const pin = point.getBoundingClientRect();
  const width = timeTooltip.offsetWidth;
  const height = timeTooltip.offsetHeight;
  const edge = document.documentElement.clientWidth;
  const left = Math.max(6, Math.min(edge - width - 6, pin.left + (pin.width - width) / 2));
  const top = pin.top > height + 10 ? pin.top - height - 8 : pin.bottom + 8;
  timeTooltip.style.left = left + 'px';
  timeTooltip.style.top = top + 'px';
}

function hidePointTime() {
  timeTooltip.hidden = true;
}

days.addEventListener('pointerover', showPointTime);
days.addEventListener('pointerout', event => {
  if (event.target.closest('.timeline-point')) hidePointTime();
});
days.addEventListener('focusin', showPointTime);
days.addEventListener('focusout', hidePointTime);
scroll.addEventListener('scroll', hidePointTime, { passive: true });
addEventListener('resize', hidePointTime);

function axisPosition(position) {
  return {
    x: axisInset + position * (1 - 2 * axisInset / 100),
    y: 50 + (dayCurveHeight(position) - 50) * axisHeight,
  };
}

function placeOnBoard(element, x, y) {
  element.style.setProperty('--position', x + '%');
  element.style.setProperty('--height', y + '%');
}

function plotPath(drawing, className, points) {
  const path = document.createElementNS(svgNamespace, 'path');
  path.classList.add(className);
  path.setAttribute('d', points);
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  drawing.append(path);
  return path;
}

function showBoard(start, entries, slots, firstDay, weekView) {
  const board = element('div', 'timeline-board');
  const track = element('div', 'timeline-track');
  track.setAttribute('role', 'group');
  track.setAttribute('aria-label', '当天 24 小时的播出时间轴');
  const drawing = document.createElementNS(svgNamespace, 'svg');
  drawing.classList.add('timeline-drawing');
  drawing.setAttribute('viewBox', '0 0 100 100');
  drawing.setAttribute('preserveAspectRatio', 'none');
  drawing.setAttribute('aria-hidden', 'true');
  const { ticks, points } = chronologicalDay(start, entries);
  const anchors = new Map(points.map(({ airingAt, position }) => [airingAt, axisPosition(position)]));

  plotPath(drawing, 'timeline-axis', 'M 0 50 H 3 M 97 50 H 100');
  const axis = plotPath(drawing, 'timeline-axis', dayCurvePath);
  axis.setAttribute('transform', `translate(${axisInset}, ${50 * (1 - axisHeight)}) scale(${1 - 2 * axisInset / 100}, ${axisHeight})`);

  for (const { hour, position } of ticks) {
    const tick = element('span', 'timeline-tick');
    const { x, y } = axisPosition(position);
    placeOnBoard(tick, x, y);
    if (hour === 0 || hour === 24) tick.dataset.edge = String(hour);
    if (hour % 6 === 0) tick.append(element('span', '', String(hour).padStart(2, '0') + ':00'));
    track.append(tick);
  }
  for (const { airingAt, count } of points) {
    const point = element('span', 'timeline-point');
    const { x, y } = anchors.get(airingAt);
    placeOnBoard(point, x, y);
    const stamp = airingAt * 1000;
    const label = `${date.format(stamp)} ${clock.format(stamp)} · ${count} 集`;
    point.tabIndex = 0;
    point.setAttribute('aria-label', label);
    point.setAttribute('role', 'img');
    if (count > 1) point.dataset.multiple = '';
    if (airingAt * 1000 <= Date.now()) point.dataset.aired = '';
    track.append(point);
  }
  board.append(drawing, track);
  if (!entries.length) {
    board.append(element('p', 'timeline-empty', '暂无已公布排期'));
    return board;
  }

  const list = element('ol', 'timeline-episodes');
  const step = 100 / slots;
  const edge = step / 2;
  const lanes = [[], []];
  [...entries].sort((a, b) => a.airingAt - b.airingAt).forEach((entry, index) => {
    lanes[index % 2].push({ entry, index });
  });
  const cards = [];
  lanes.forEach((lane, laneIndex) => {
    const cardEdge = cardEdges[laneIndex];
    let floor = edge;
    lane.forEach(({ entry, index }, slot) => {
      const anchor = anchors.get(entry.airingAt);
      const ceiling = 100 - edge - step * (lane.length - slot - 1);
      const x = Math.min(ceiling, Math.max(floor, anchor.x));
      floor = x + step;

      const halfway = (cardEdge + anchor.y) / 2;
      plotPath(drawing, 'timeline-connector',
        `M ${anchor.x} ${anchor.y} C ${anchor.x} ${halfway}, ${x} ${halfway}, ${x} ${cardEdge}`);
      const card = showEpisode(entry, firstDay && index < 4, weekView);
      if (laneIndex === 0) card.dataset.above = '';
      placeOnBoard(card, x, cardEdge);
      cards[index] = card;
    });
  });
  list.append(...cards);
  board.append(list);
  return board;
}

function showDay(start, entries, index, weekView) {
  const stamp = start * 1000;
  const slots = Math.max(3, Math.ceil(entries.length / 2) + 1);
  const column = element('li', 'timeline-day');
  column.dataset.start = String(start);
  column.style.setProperty('--slots', slots);
  dayEntries.set(column, entries);
  const heading = element('h2', 'timeline-date');
  const when = element('time', '', date.format(stamp));
  when.dateTime = new Date((start + offset) * 1000).toISOString().slice(0, 10);
  heading.append(when, element('span', '', weekView && index === 0 ? '今天' : weekday.format(stamp)));
  column.append(heading, showBoard(start, entries, slots, index === 0, weekView));
  return column;
}

function showEpisode(entry, eager, weekView) {
  const row = element('li', 'timeline-episode');
  const link = element('a', 'timeline-title');
  link.href = 'https://anilist.co/anime/' + entry.mediaId;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.draggable = false;
  link.title = entry.title;
  const cover = element('span', 'timeline-cover');
  if (entry.cover) {
    const image = element('img', '');
    image.src = entry.cover;
    image.alt = '';
    image.loading = eager ? 'eager' : 'lazy';
    image.decoding = 'async';
    image.draggable = false;
    image.width = 220;
    image.height = 310;
    image.addEventListener('error', () => image.remove(), { once: true });
    cover.append(image);
  }
  const copy = element('span', 'timeline-name');
  const episode = `第 ${entry.episode} 集`;
  const timing = entry.airingAt * 1000 > Date.now() ? '待播' : '已播';
  const time = element('time', 'timeline-airtime', clock.format(entry.airingAt * 1000));
  time.dateTime = new Date(entry.airingAt * 1000).toISOString();
  const caption = element('small', 'timeline-episode-meta');
  caption.append(time, weekView ? ` · ${episode}` : ` · ${episode} · ${timing}`);
  copy.append(element('strong', '', entry.title), caption);
  link.append(cover, copy);
  row.append(link);
  return row;
}

function updateControls() {
  back.disabled = scroll.scrollLeft < 1;
  forward.disabled = scroll.scrollLeft + scroll.clientWidth >= scroll.scrollWidth - 1;
}

function step(direction) {
  scroll.scrollBy({ left: direction * scroll.clientWidth * .9, behavior: reduced.matches ? 'instant' : 'smooth' });
}

back.addEventListener('click', () => step(-1));
forward.addEventListener('click', () => step(1));
jump.addEventListener('change', () => {
  const column = days.children[Number(jump.value)];
  if (column) scroll.scrollTo({ left: column.offsetLeft, behavior: reduced.matches ? 'instant' : 'smooth' });
  jump.value = '';
});
scroll.addEventListener('scroll', updateControls, { passive: true });
new ResizeObserver(updateControls).observe(scroll);

bindTimelineWheel(scroll);

let drag;
let suppressClick = false;
scroll.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  suppressClick = false;
  drag = { id: event.pointerId, start: event.clientX, left: scroll.scrollLeft };
});
scroll.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const moved = event.clientX - drag.start;
  if (!suppressClick && Math.abs(moved) < 6) return;
  if (!suppressClick) {
    suppressClick = true;
    scroll.setPointerCapture(event.pointerId);
    scroll.dataset.dragging = '';
  }
  scroll.scrollLeft = drag.left - moved;
});
function endDrag() {
  drag = undefined;
  delete scroll.dataset.dragging;
}
scroll.addEventListener('pointerup', endDrag);
scroll.addEventListener('pointercancel', endDrag);
scroll.addEventListener('lostpointercapture', endDrag);
scroll.addEventListener('pointerleave', () => { if (!suppressClick) endDrag(); });
scroll.addEventListener('click', event => {
  if (!suppressClick || !event.detail) return;
  suppressClick = false;
  event.preventDefault();
  event.stopPropagation();
}, true);

function startOfDay(stamp) {
  return Math.floor((stamp + offset) / day) * day - offset;
}

function renderTimeline(entries, { from, to, append = false } = {}) {
  const weekView = from !== undefined;
  const byDate = new Map();
  if (weekView) {
    for (let start = from; start < to; start += day) byDate.set(start, []);
  }
  for (const entry of entries) {
    const start = startOfDay(entry.airingAt);
    if (!byDate.has(start)) byDate.set(start, []);
    byDate.get(start).push(entry);
  }
  if (!append) jump.length = 1;
  const lastDay = append ? days.lastElementChild : null;
  const columns = [];
  for (const [start, items] of byDate) {
    if (lastDay?.dataset.start === String(start)) {
      const existing = dayEntries.get(lastDay);
      lastDay.replaceWith(showDay(start, [...existing, ...items], days.childElementCount - 1, false));
      continue;
    }
    const index = jump.length - 1;
    const label = weekView ? date.format(start * 1000) : fullDate.format(start * 1000);
    jump.add(new Option(`${label} ${weekday.format(start * 1000)}`, String(index)));
    columns.push(showDay(start, items, index, weekView));
  }
  if (append) days.append(...columns);
  else days.replaceChildren(...columns);
  scroll.hidden = days.childElementCount === 0;
  scroll.setAttribute('aria-label', weekView ? '未来七天播出刻度' : '单部番剧播出刻度');
  if (!append) scroll.scrollTo({ left: weekView ? weekLeft : 0, behavior: 'instant' });
  jump.disabled = scroll.hidden;
  updateControls();
}

function showWeek() {
  range.textContent = '未来七天番剧排期 · 北京时间';
  status.textContent = weekError || '正在读取播出排期…';
  more.hidden = true;
  if (!week || week.status === 'unavailable') {
    renderTimeline([]);
    return;
  }
  const { from, to, entries } = week;
  range.textContent = `${date.format(from * 1000)} – ${date.format((to - 1) * 1000)} · 北京时间`;
  status.textContent = week.status === 'stale' ? '暂时显示上次同步的排期。'
    : entries.length ? `${entries.length} 集排期快照 · 可滚轮横移或向左滑动` : '这一周暂无已公布的播出时间。';
  renderTimeline(entries, { from, to });
}

function renderMatches(items, message) {
  searchStatus.textContent = message;
  results.replaceChildren(...items.map(item => {
    const row = element('li', '');
    const button = element('button', 'outline', item.title);
    button.type = 'button';
    button.addEventListener('click', () => showSeries(item));
    row.append(button);
    return row;
  }));
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const query = keyword.value.trim();
  if (!query) return;
  searchRequest?.abort();
  const controller = new AbortController();
  searchRequest = controller;
  const key = query.normalize('NFKC').toLowerCase();
  const local = new Map();
  for (const entry of week?.entries ?? []) {
    if (entry.title.normalize('NFKC').toLowerCase().includes(key)) local.set(entry.mediaId, entry);
  }
  reset.hidden = false;
  matches.hidden = false;
  renderMatches([...local.values()], local.size ? '本周匹配如下，正在搜索更多番剧…' : '正在搜索番剧…');
  try {
    const { results: found } = await api(`airing-timeline/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    for (const item of found) local.set(item.mediaId, item);
    renderMatches([...local.values()], local.size ? '选择一部番剧查看单集排期。' : '没有找到匹配的番剧。');
  } catch (error) {
    if (!controller.signal.aborted) searchStatus.textContent = error.message;
  }
});

async function loadEpisodes(selection, page) {
  episodeRequest?.abort();
  const controller = new AbortController();
  episodeRequest = controller;
  status.textContent = '正在读取单集排期…';
  more.disabled = true;
  try {
    const result = await api(`airing-timeline/episodes?id=${selection.mediaId}&page=${page}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    selection.count += result.entries.length;
    selection.page = page;
    range.textContent = `${result.work.title} · 北京时间`;
    status.textContent = selection.count ? `已载入 ${selection.count} 集 · 可滚轮横移或向左滑动`
      : 'AniList 暂无这部番剧的单集播出时间。';
    renderTimeline(result.entries, { append: page > 1 });
    more.hidden = !result.more;
  } catch (error) {
    if (!controller.signal.aborted) {
      status.textContent = error.message;
      more.hidden = false;
      more.textContent = '重试读取排期';
    }
  } finally {
    if (!controller.signal.aborted) more.disabled = false;
  }
}

function showSeries(item) {
  searchRequest?.abort();
  if (!series) weekLeft = scroll.scrollLeft;
  matches.hidden = true;
  series = { mediaId: item.mediaId, page: 0, count: 0 };
  range.textContent = `${item.title} · 北京时间`;
  more.hidden = true;
  renderTimeline([]);
  reset.focus({ preventScroll: true });
  loadEpisodes(series, 1);
}

more.addEventListener('click', () => {
  more.textContent = '加载后续排期';
  loadEpisodes(series, series.page + 1);
});
reset.addEventListener('click', () => {
  searchRequest?.abort();
  episodeRequest?.abort();
  series = undefined;
  matches.hidden = true;
  reset.hidden = true;
  keyword.value = '';
  keyword.focus({ preventScroll: true });
  showWeek();
});

async function load() {
  try {
    week = await api('airing-timeline');
    if (week.status === 'unavailable') weekError = '暂时无法获取排期，请稍后刷新。';
  } catch (error) {
    weekError = error.message;
  }
  if (!series) showWeek();
}

load();
