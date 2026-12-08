// The segmented linear day scale and three-hour divisions adapt Timeline Storyteller.
// Copyright (c) Microsoft Corporation. MIT, see TIMELINE-STORYTELLER-MIT.txt.
// https://github.com/microsoft/timelinestoryteller/blob/da086a02b884230cc86d9fd1702f63b7093237be/src/configurableTL.js

const hour = 3600;
export const day = 24 * hour;

export function chronologicalDay(start, entries) {
  const eventCounts = new Map();
  for (const { airingAt } of entries) {
    if (airingAt >= start && airingAt < start + day) {
      eventCounts.set(airingAt, (eventCounts.get(airingAt) || 0) + 1);
    }
  }
  const times = [...eventCounts.keys()].sort((a, b) => a - b);
  const boundaries = [start, ...times.filter(time => time > start), start + day];
  const spacing = Math.min(.64, times.length * .09);
  const last = boundaries.length - 1;
  // Each gap keeps part of its real duration and receives a share of display width.
  // This opens up closely spaced broadcasts without changing their order or time labels.
  function positionAt(time) {
    if (time <= start) return 0;
    if (time >= start + day) return 100;
    const upper = boundaries.findIndex(boundary => boundary >= time);
    const lower = upper - 1;
    const fraction = (time - boundaries[lower]) / (boundaries[upper] - boundaries[lower]);
    return 100 * ((time - start) / day * (1 - spacing) + (lower + fraction) / last * spacing);
  }
  return {
    ticks: Array.from({ length: 9 }, (_, index) => ({
      hour: index * 3, position: positionAt(start + index * 3 * hour),
    })),
    points: times.map(airingAt => ({ airingAt, count: eventCounts.get(airingAt), position: positionAt(airingAt) })),
  };
}

const curveStops = [[0, 50], [33, 15], [67, 85], [100, 50]];

export const dayCurvePath = curveStops.slice(1).reduce((path, [endX, endY], index) => {
  const [startX, startY] = curveStops[index];
  const step = (endX - startX) / 3;
  // Even spacing of the x control points keeps time proportional along the x axis.
  return `${path} C ${startX + step} ${startY}, ${endX - step} ${endY}, ${endX} ${endY}`;
}, 'M 0 50');

export function dayCurveHeight(position) {
  const index = curveStops.findIndex(([endX]) => position <= endX && endX > 0);
  const [startX, startY] = curveStops[index - 1];
  const [endX, endY] = curveStops[index];
  const progress = (position - startX) / (endX - startX);
  return startY + (endY - startY) * progress ** 2 * (3 - 2 * progress);
}

export function bindTimelineWheel(scroll) {
  let idle;
  scroll.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? scroll.clientWidth : 1;
    const max = scroll.scrollWidth - scroll.clientWidth;
    const next = Math.min(max, Math.max(0, scroll.scrollLeft + event.deltaY * unit * 2.2));
    if (Math.abs(next - scroll.scrollLeft) < 1) return;

    event.preventDefault();
    scroll.dataset.wheeling = '';
    scroll.scrollLeft = next;
    clearTimeout(idle);
    idle = setTimeout(() => { delete scroll.dataset.wheeling; }, 160);
  }, { passive: false });
}
