// The year slider: drag either handle, drag the lit stretch between them, or click a decade under it.
// Each handle shows the exact year it is on. While one is dragged, the years also show large over the globe.
import { $, clamp } from './dom.js';
import { FIRST_YEAR, LAST_YEAR, allYears, filters, spanName } from './filters.js';

const COUNT = LAST_YEAR - FIRST_YEAR + 1;
const bar = $('decs');
const grips = [$('g1'), $('g2')];
let drag = null;
let onSpan;

const decades = [];
for (let year = FIRST_YEAR; year <= LAST_YEAR; year += 10) decades.push([year, Math.min(year + 9, LAST_YEAR)]);

// onChange(from, to) is called when a different span of years is chosen, and on every year passed while dragging.
export function initYears(onChange) {
  onSpan = onChange;
  $('years').innerHTML = decades
    .map(
      ([from, to]) =>
        `<button type="button" tabindex="-1" aria-label="${from} to ${to}" style="flex-grow:${to - from + 1}">${String(from).slice(2)}s</button>`,
    )
    .join('');
  $('rail').style.setProperty('--decade', `${1000 / COUNT}%`);
  for (const grip of grips) {
    grip.setAttribute('aria-valuemin', FIRST_YEAR);
    grip.setAttribute('aria-valuemax', LAST_YEAR);
    grip.addEventListener('keydown', stepGrip);
  }
  $('any').onclick = () => choose(FIRST_YEAR, LAST_YEAR);
  bar.addEventListener('pointerdown', startDrag);
  bar.addEventListener('pointermove', moveDrag);
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  renderYears();
}

export function renderYears() {
  const { from, to } = filters;
  $('any').setAttribute('aria-pressed', allYears());
  [...$('years').children].forEach((button, i) => {
    const on = decades[i][0] <= to && decades[i][1] >= from;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
  });
  [from, to].forEach((year, i) => {
    grips[i].setAttribute('aria-valuenow', year);
    grips[i].textContent = year;
  });
  $('span').textContent = spanName();
  // The handles stand outside the span, so they never cover each other, even on a single year.
  bar.style.setProperty('--a', (from - FIRST_YEAR) / COUNT);
  bar.style.setProperty('--b', (to - FIRST_YEAR + 1) / COUNT);
}

function choose(from, to) {
  if (from !== filters.from || to !== filters.to) onSpan(from, to);
}

function chooseDecade([from, to]) {
  const already = filters.from === from && filters.to === to;
  already ? choose(FIRST_YEAR, LAST_YEAR) : choose(from, to);
}

// Where a pointer is along the bar, in years since the start of the first one.
function yearsAlong(clientX) {
  const rail = $('rail').getBoundingClientRect();
  return ((clientX - rail.left) / rail.width) * COUNT;
}

function startDrag(e) {
  if (e.button) return;
  const at = yearsAlong(e.clientX);
  const { from, to } = filters;
  const start = from - FIRST_YEAR;
  const end = to - FIRST_YEAR + 1;
  const grip = e.target.closest('.grip');
  let part;
  if (grip) part = grip.id;
  else if (at > start && at < end && !allYears()) part = 'both';
  else part = Math.abs(at - start) < Math.abs(at - end) ? 'g1' : 'g2';
  drag = { x: e.clientX, at, from, to, part, onGrip: !!grip, moved: false };
  bar.setPointerCapture(e.pointerId);
  if (grip) {
    grip.focus({ preventScroll: true });
    e.preventDefault();
  }
}

function moveDrag(e) {
  if (!drag) return;
  if (!drag.moved && Math.abs(e.clientX - drag.x) < 4) return;
  drag.moved = true;
  document.body.classList.add('pull');
  const { from, to, part } = drag;
  const by = Math.round(yearsAlong(e.clientX) - drag.at);
  if (part === 'g1') choose(clamp(from + by, FIRST_YEAR, to), to);
  else if (part === 'g2') choose(from, clamp(to + by, from, LAST_YEAR));
  else {
    const shift = clamp(by, FIRST_YEAR - from, LAST_YEAR - to);
    choose(from + shift, to + shift);
  }
}

function endDrag(e) {
  if (!drag) return;
  const { moved, onGrip, at } = drag;
  drag = null;
  document.body.classList.remove('pull');
  if (moved || onGrip || e.type !== 'pointerup') return;
  const year = FIRST_YEAR + clamp(Math.floor(at), 0, COUNT - 1);
  chooseDecade(decades.find(([, to]) => year <= to));
}

function stepGrip(e) {
  const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
  if (!by) return;
  e.preventDefault();
  const { from, to } = filters;
  if (e.currentTarget === grips[0]) choose(clamp(from + by, FIRST_YEAR, to), to);
  else choose(from, clamp(to + by, from, LAST_YEAR));
}
