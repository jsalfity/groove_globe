// The decade bar: drag either handle, drag the lit stretch between them, or click one decade.
import { $, clamp } from './dom.js';
import { DECADES, LAST_DECADE, allDecades, decadeName, filters } from './filters.js';

const COUNT = LAST_DECADE;
const bar = $('decs');
const grips = [$('g1'), $('g2')];
let drag = null;
let onSpan;

// onChange(from, to) is called when a different span is chosen.
export function initDecades(onChange) {
  onSpan = onChange;
  $('years').innerHTML = DECADES.slice(1)
    .map((d) => `<button type="button" tabindex="-1" aria-label="${decadeName(d)}">${d}s</button>`)
    .join('');
  $('any').onclick = () => choose(1, COUNT);
  bar.addEventListener('pointerdown', startDrag);
  bar.addEventListener('pointermove', moveDrag);
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  for (const grip of grips) grip.addEventListener('keydown', stepGrip);
  renderDecades();
}

export function renderDecades() {
  const { from, to } = filters;
  $('any').setAttribute('aria-pressed', allDecades());
  [...$('years').children].forEach((year, i) => {
    const on = i + 1 >= from && i + 1 <= to;
    year.classList.toggle('on', on);
    year.setAttribute('aria-pressed', on);
  });
  [from, to].forEach((decade, i) => {
    grips[i].setAttribute('aria-valuenow', decade);
    grips[i].setAttribute('aria-valuetext', decadeName(DECADES[decade]));
  });
  if (!drag) rest();
}

// Positions along the bar run from 0 to 1.
function place(start, end) {
  bar.style.setProperty('--a', start);
  bar.style.setProperty('--b', end);
}

// Handles rest on the edges between decades.
const rest = () => place((filters.from - 1) / COUNT, filters.to / COUNT);

function choose(from, to) {
  if (from !== filters.from || to !== filters.to) onSpan(from, to);
}

function chooseOne(decade) {
  const already = filters.from === decade && filters.to === decade;
  already ? choose(1, COUNT) : choose(decade, decade);
}

function positionAt(clientX) {
  const rail = $('rail').getBoundingClientRect();
  return clamp((clientX - rail.left) / rail.width, 0, 1);
}

function startDrag(e) {
  if (e.button) return;
  for (const grip of grips) grip.classList.remove('hint');
  const at = positionAt(e.clientX);
  const grip = e.target.closest('.grip');
  const start = (filters.from - 1) / COUNT;
  const end = filters.to / COUNT;
  let part;
  if (grip) part = grip.id;
  else if (at > start && at < end && !allDecades()) part = 'both';
  else part = Math.abs(at - start) < Math.abs(at - end) ? 'g1' : 'g2';
  drag = { x: e.clientX, at, start, end, part, onGrip: !!grip, moved: false };
  bar.setPointerCapture(e.pointerId);
  if (grip) {
    grip.focus({ preventScroll: true });
    e.preventDefault();
  }
}

function moveDrag(e) {
  if (!drag) return;
  if (!drag.moved && Math.abs(e.clientX - drag.x) < 5) return;
  drag.moved = true;
  bar.classList.add('pull');
  let { start, end } = drag;
  const by = positionAt(e.clientX) - drag.at;
  if (drag.part === 'g1') start = clamp(start + by, 0, end - 1 / COUNT);
  else if (drag.part === 'g2') end = clamp(end + by, start + 1 / COUNT, 1);
  else {
    const shift = clamp(by, -start, 1 - end);
    start += shift;
    end += shift;
  }
  place(start, end);
  const from = Math.round(start * COUNT) + 1;
  choose(from, drag.part === 'both' ? from + filters.to - filters.from : Math.round(end * COUNT));
}

function endDrag(e) {
  if (!drag) return;
  const { moved, onGrip, at } = drag;
  drag = null;
  bar.classList.remove('pull');
  if (!moved && !onGrip && e.type === 'pointerup') chooseOne(Math.min(COUNT, 1 + Math.floor(at * COUNT)));
  rest();
}

function stepGrip(e) {
  const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (!by) return;
  e.preventDefault();
  const { from, to } = filters;
  if (e.currentTarget === grips[0]) choose(clamp(from + by, 1, to), to);
  else choose(from, clamp(to + by, from, COUNT));
}
