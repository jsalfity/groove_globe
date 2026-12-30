// The row of record sleeves that picks a genre, and the page colours that go with each one.
import { $, esc, reducedMotion } from './dom.js';
import { COLOURS, COVERS } from './genres.js';

const NAMES = Object.keys(COLOURS);
const crate = $('crate');

// The colours in use now, partway between two genres while they fade. The globe reads these when it draws.
export const theme = { accent: COLOURS[''][0], land: COLOURS[''][1], pin: COLOURS[''][2] };

let worn = '';
let fade = 0;

// onPick(genre) is called with '' for every genre, or null when the chosen sleeve is put back.
export function initSleeves(onPick) {
  crate.innerHTML = NAMES.map(
    (
      name,
    ) => `<button type="button" class="sl" data-g="${esc(name)}" aria-pressed="false" style="--c:${COLOURS[name][0]}">
      <i></i><span><svg viewBox="0 0 100 100" aria-hidden="true">${COVERS[name]}</svg><b>${esc(name || 'Everything')}</b></span>
    </button>`,
  ).join('');

  crate.onclick = (e) => {
    const sleeve = e.target.closest('.sl');
    if (sleeve) onPick(sleeve.getAttribute('aria-pressed') === 'true' ? null : sleeve.dataset.g);
  };
  crate.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const i = [...crate.children].indexOf(document.activeElement);
    if (!step || i < 0) return;
    e.preventDefault();
    const next = crate.children[(i + step + NAMES.length) % NAMES.length];
    next.focus({ preventScroll: true });
    onPick(next.dataset.g);
  };
}

// The disc of the genre that is playing shows, whichever genre is open, and turns while there is sound.
export function spinGenre(genre) {
  for (const sleeve of crate.children) sleeve.classList.toggle('on-air', sleeve.dataset.g === genre);
}

// Pull out the genre's sleeve, or none for null, and fade the page to its colours. onFade is called on every step.
export function wearGenre(genre, onFade) {
  for (const sleeve of crate.children) {
    const on = sleeve.dataset.g === genre;
    if (on && sleeve.getAttribute('aria-pressed') !== 'true') {
      const left = sleeve.offsetLeft - crate.offsetLeft - crate.clientWidth / 2 + sleeve.offsetWidth * 0.8;
      crate.scrollTo({ left, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
    sleeve.setAttribute('aria-pressed', on);
  }
  const colours = genre ?? '';
  if (colours === worn) return;
  worn = colours;

  const [accent, land, pin] = COLOURS[colours];
  document.documentElement.style.setProperty('--acc', accent);
  document.documentElement.style.setProperty('--pin', pin);
  const mix = {
    accent: d3.interpolateRgb(theme.accent, accent),
    land: d3.interpolateRgb(theme.land, land),
    pin: d3.interpolateRgb(theme.pin, pin),
  };
  const start = performance.now();
  const thisFade = ++fade;
  const step = (now) => {
    if (thisFade !== fade) return; // another genre was picked meanwhile
    const t = reducedMotion ? 1 : Math.min(1, Math.max(0, (now - start) / 400));
    for (const key in mix) theme[key] = mix[key](t);
    onFade();
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
