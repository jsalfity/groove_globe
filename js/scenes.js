// The row of scenes under the record sleeves: the subcultures of the chosen genre, such as grime in hip hop.
import { $, esc, reducedMotion } from './dom.js';
import { ARTISTS, SCENES } from './data.js';
import { filters } from './filters.js';

const row = $('scenes');
let shownGenre = null;

export const sceneById = (id) => SCENES.find((scene) => scene.id === id);
export const artistsIn = (scene) =>
  ARTISTS.filter((artist) => artist.genres.includes(scene.genre) && artist.scenes?.includes(scene.id));

// onPick(id) is called with null when the chosen scene is let go or "All" is picked.
export function initScenes(onPick) {
  row.onclick = (e) => {
    const button = e.target.closest('button');
    if (button) onPick(button.dataset.scene === filters.scene ? null : button.dataset.scene || null);
  };
}

export function renderScenes() {
  const { genre, scene } = filters;
  if (genre !== shownGenre) {
    shownGenre = genre;
    const scenes = SCENES.filter((s) => genre && s.genre === genre)
      .map((s) => ({ ...s, count: artistsIn(s).length }))
      .filter((s) => s.count);
    row.hidden = !scenes.length;
    row.innerHTML =
      `<button type="button" data-scene="">All ${esc(genre ?? '')}</button>` +
      scenes
        .map(
          ({ id, name, count }) => `<button type="button" data-scene="${esc(id)}">${esc(name)}<i>${count}</i></button>`,
        )
        .join('');
    row.scrollLeft = 0;
  }
  for (const button of row.children) {
    const on = button.dataset.scene === (scene ?? '');
    if (on && button.ariaPressed === 'false') {
      const left = button.offsetLeft - row.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
      row.scrollTo({ left, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
    button.ariaPressed = on;
  }
}
