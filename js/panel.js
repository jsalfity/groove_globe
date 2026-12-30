// The panel beside the globe: the list of artists, or the one that is open.
import { $, esc, reducedMotion } from './dom.js';
import { ALBUMS, ARTISTS, CITIES, PLACES } from './data.js';
import { allYears, decadeName, filters, results, spanName } from './filters.js';
import { inView, view } from './globe.js';
import { renderAlbums } from './albums.js';
import { findAlbums } from './musicbrainz.js';
import { playShown, playersBlocked, showPlayer } from './player.js';
import { sceneById } from './scenes.js';
import { SPOTIFY, spotifyPath } from './spotify.js';

const panel = $('side');
let tab = 'songs'; // or 'albums'
let openAlbum = null; // the id of the album chosen on the Albums tab
let lastList = '';
const lookups = {}; // albums being found for artists who aren't in ALBUMS: { albums, state }, by the artist's name
let onClose;

export function initPanel({ onOpen, onBack }) {
  onClose = onBack;
  panel.addEventListener('click', (e) => {
    const row = e.target.closest('[data-i]');
    if (row) onOpen(ARTISTS[row.dataset.i]);
    const album = e.target.closest('[data-album]');
    if (album) clickAlbum(e, album.dataset.album);
  });
}

export function renderPanel() {
  panel.classList.toggle('open', !!filters.selected);
  if (filters.selected) renderArtist(filters.selected);
  else renderList();
}

// Choose what the panel shows when an artist opens: their top songs, or one of their albums.
export function setPanelView(album = null) {
  tab = album ? 'albums' : 'songs';
  openAlbum = album;
}

export const scrollPanelToTop = () => {
  panel.scrollTop = 0;
};

// ---- one artist or film

function activeIn({ years, decades }) {
  if (!years) return decades.map(decadeName).join(', ');
  const [first, last] = years;
  if (last === null) return `From ${first}`; // still active, or no end is recorded
  return first === last ? `${first}` : `${first} to ${last}`;
}

function renderArtist(artist) {
  const about = artist.composer
    ? `Score by ${artist.composer}, ${artist.year}. ${artist.where}.`
    : `${CITIES[artist.city].name}. ${artist.genres.join(', ')}. ${activeIn(artist)}.`;
  // An empty list means a lookup found nothing. A missing one hasn't been looked up yet.
  const known = ALBUMS[artist.name];
  const albums = known ?? lookups[artist.name]?.albums ?? [];
  const hasTab = !artist.composer && (!known || known.length > 0);
  const onAlbums = tab === 'albums' && hasTab;
  $('info').innerHTML = `<button class="back" type="button" id="back">Back to the list</button>
    <h2>${esc(artist.name)}</h2>
    <p>${esc(about)}</p>
    ${
      hasTab
        ? `<div class="tabs" role="tablist">
      <button type="button" role="tab" id="tab-songs" aria-selected="${!onAlbums}">Top songs</button>
      <button type="button" role="tab" id="tab-albums" aria-selected="${onAlbums}">Albums${known ? ` (${known.length})` : ''}</button></div>`
        : ''
    }`;
  if (onAlbums && !known) lookUpAlbums(artist);
  if (onAlbums) {
    renderAlbums(albums, openAlbum);
    if (!known) $('more').insertAdjacentHTML('afterbegin', `<p role="status">${lookupNote(artist)}</p>`);
  } else $('more').innerHTML = '';
  const url = `${SPOTIFY}/${spotifyPath(artist)}${onAlbums ? '/discography/all' : ''}`;
  const label = onAlbums ? 'See every release on Spotify' : `Open ${artist.name} in Spotify`;
  $('more').insertAdjacentHTML(
    'beforeend',
    `<a class="go" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`,
  );
  $('back').onclick = onClose;
  if (hasTab) {
    $('tab-songs').onclick = () => switchTab('songs');
    $('tab-albums').onclick = () => switchTab('albums');
  }
  // Until an album is chosen, the Albums tab shows only the covers.
  if (onAlbums) showPlayer(openAlbum && artist, openAlbum);
  else showPlayer(artist);
}

// Find albums for an artist who isn't in data/albums.json, showing them as they come in.
function lookUpAlbums(artist) {
  const { name, spotify } = artist;
  if (lookups[name]) return;
  const lookup = (lookups[name] = { albums: [], state: 'looking' });
  const update = () => {
    if (filters.selected === artist && tab === 'albums') renderPanel();
  };
  findAlbums(spotify, {
    onProgress: (albums) => {
      const isNew = albums.length > lookup.albums.length;
      lookup.albums = albums;
      if (isNew) update();
    },
  }).then(
    (albums) => {
      lookup.albums = albums;
      lookup.state = 'done';
      if (albums.length) ALBUMS[name] = albums;
      update();
    },
    () => {
      lookup.state = 'busy';
      update();
    },
  );
}

const lookupNote = (artist) =>
  ({
    looking: 'Looking up albums…',
    busy: 'The album list is too busy to answer right now. Try this tab again in a minute.',
    done: 'No albums found in the open music data. The link below has them all.',
  })[lookups[artist.name].state];

function switchTab(name) {
  const lookup = lookups[filters.selected.name];
  if (name === 'albums' && lookup?.state === 'busy') delete lookups[filters.selected.name]; // try again

  tab = name;
  renderPanel();
  scrollPanelToTop();
  $(`tab-${name}`).focus({ preventScroll: true });
}

// An album opens in its own Spotify player and starts. Whatever was playing keeps going until it does.
function clickAlbum(e, album) {
  if (playersBlocked() || e.metaKey || e.ctrlKey || e.shiftKey) return; // follow the link to Spotify instead
  e.preventDefault();
  openAlbum = album;
  renderPanel();
  panel.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  playShown();
}

// ---- the list

// Zoomed in by hand, the list covers only what is on screen.
const isLocal = () => filters.place === 'world' && view.zoom > 1.3;

function heading() {
  const scene = sceneById(filters.scene);
  const what = scene ? scene.name : filters.genre === 'Soundtracks' ? 'Film music' : filters.genre || 'Music';
  let where = `from ${PLACES[filters.place].from}`;
  if (isLocal()) where = 'around here';
  else if (filters.place === 'world') where = 'around the world';
  let when = '';
  if (!allYears()) when = filters.from === filters.to ? ` in ${spanName()}` : `, ${spanName()}`;
  return `${what} ${where}${when}`;
}

function countOf(artists) {
  const films = artists.filter((a) => a.composer).length;
  const words = (n, thing) => (n ? `${n} ${thing}${n > 1 ? 's' : ''}` : '');
  return [words(artists.length - films, 'artist'), words(films, 'film score')].filter(Boolean).join(' and ');
}

const row = (artist, note) => `<li>
  <button type="button" data-i="${ARTISTS.indexOf(artist)}"><b>${esc(artist.name)}</b><span>${esc(note)}</span></button></li>`;

function renderList() {
  showPlayer(null);
  $('more').innerHTML = '';
  if (filters.genre === null)
    return showList(`<h2>Pick a genre</h2>
    <p>Choose a record sleeve above to see its artists on the globe.</p><div id="list"></div>`);

  const local = isLocal();
  const hits = local ? results.hits.filter(inView) : results.hits;

  let summary;
  if (hits.length) summary = `${countOf(hits)}. Pick one to listen.`;
  else if (local) summary = 'Nobody here yet. Drag the globe or zoom out to find more.';
  else summary = 'Nobody here fits yet. Try other years or another genre.';

  const hitRows = hits.map((artist) => row(artist, CITIES[artist.city].name)).join('');
  const scene = sceneById(filters.scene);
  const html = `<h2>${esc(heading())}</h2>${scene ? `<p class="about">${esc(scene.about)}</p>` : ''}<p>${summary}</p>
    <div id="list">${hitRows && `<ul>${hitRows}</ul>`}</div>
    <small>A hand-picked sample of ${countOf(ARTISTS)}. An artist's pin marks a city they are tied to. A film's pin marks where it is set, or where it was filmed if the place is made up.</small>`;
  showList(html);
}

function showList(html) {
  if (html === lastList && $('list')) return; // same artists still in view: keep the scroll position
  lastList = html;
  $('info').innerHTML = html;
  scrollPanelToTop();
}
