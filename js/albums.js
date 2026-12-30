// The covers on the Albums tab of an open artist.
import { $, esc } from './dom.js';
import { SPOTIFY, songFacts } from './spotify.js';

let watcher;

export function renderAlbums(albums, openAlbum) {
  const tiles = albums.map(
    ({ title, year, kind, spotify }) =>
      `<a href="${SPOTIFY}/album/${esc(spotify)}" target="_blank" rel="noopener" data-album="${esc(spotify)}" aria-current="${spotify === openAlbum}">
        <i></i><b>${esc(title)}</b><span>${esc([year, kind].filter(Boolean).join(', '))}</span></a>`,
  );
  $('more').innerHTML = `<div class="albums">${tiles.join('')}</div>`;
  loadCovers();
}

// Covers come live from Spotify, each asked for only when its album scrolls into view.
function loadCovers() {
  watcher?.disconnect();
  watcher = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        watcher.unobserve(target);
        addCover(target);
      }
    },
    { root: $('side'), rootMargin: '200px' },
  );
  for (const tile of $('more').querySelectorAll('[data-album]')) watcher.observe(tile);
}

async function addCover(tile) {
  const { cover } = await songFacts(`spotify:album:${tile.dataset.album}`);
  if (!cover || !tile.isConnected) return;
  const image = new Image();
  image.alt = '';
  image.onerror = () => image.remove();
  image.src = cover;
  tile.querySelector('i').replaceChildren(image);
}
