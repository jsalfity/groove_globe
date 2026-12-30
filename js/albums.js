// The Albums tab of an open artist: looking up the albums, and their covers.
import { $, esc } from './dom.js';
import { findInMusicBrainz } from './musicbrainz.js';
import { SPOTIFY, songFacts } from './spotify.js';
import { findInWikidata } from './wikidata.js';

const KEY = 'globe-albums:'; // then the artist's Spotify id
const ORDER = [undefined, 'EP', 'Soundtrack', 'Live', 'Remix', 'Compilation']; // studio albums first
const KEEP_FOR = 30 * 24 * 60 * 60 * 1000; // a month, in milliseconds

let watcher;

// ---- finding albums

// By the artist's Spotify id: { albums, state }. state is 'looking', 'slow' when MusicBrainz is busy but still being
// asked, 'busy' when it was given up on, or 'done'.
const lookups = {};
let current = null; // the lookup that is running, as { spotify, abort }

// The albums known so far, or undefined if nobody has looked. What was found before is kept in the visitor's browser.
export function albumsOf({ spotify }) {
  if (!lookups[spotify]) {
    const albums = recall(spotify);
    if (albums) lookups[spotify] = { albums, state: 'done' };
  }
  return lookups[spotify];
}

// Look for an artist's albums, unless that is done or underway. onUpdate is called whenever there is more to show.
export function lookUpAlbums(artist, onUpdate) {
  const { spotify } = artist;
  if (albumsOf(artist)) return;
  // MusicBrainz takes one question a second, so the artist on screen goes before one the visitor has left.
  if (current) {
    current.abort.abort();
    delete lookups[current.spotify];
  }
  const mine = (current = { spotify, abort: new AbortController() });
  const lookup = (lookups[spotify] = { albums: [], state: 'looking' });
  const change = (changes) => {
    if (mine.abort.signal.aborted) return;
    Object.assign(lookup, changes);
    onUpdate();
  };
  const finish = (changes) => {
    if (current === mine) current = null;
    change(changes);
  };
  // Wikidata answers first, and MusicBrainz adds most of the rest page by page.
  const { signal } = mine.abort;
  let fromWikidata = [];
  let fromMusicBrainz = [];
  const together = () => combine(fromMusicBrainz, fromWikidata);
  const wikidata = findInWikidata(spotify, { signal })
    .catch(() => [])
    .then((albums) => {
      fromWikidata = albums;
      if (albums.length) change({ albums: together() });
    });
  const musicBrainz = findInMusicBrainz(spotify, {
    signal,
    onProgress: (albums) => {
      fromMusicBrainz = albums;
      if (together().length > lookup.albums.length) change({ albums: together(), state: 'looking' });
    },
    onBusy: () => {
      if (lookup.state === 'looking') change({ state: 'slow' });
    },
  });
  Promise.all([musicBrainz, wikidata]).then(
    () => {
      const albums = together();
      if (albums.length) remember(spotify, albums);
      finish({ albums, state: 'done' });
    },
    () => finish({ state: 'busy' }),
  );
}

// Each album once, whether it has the same Spotify id or the same title in both lists.
function combine(albums, others) {
  const plain = (title) =>
    title
      .normalize('NFKD')
      .replace(/[^\p{L}\p{N}]/gu, '')
      .toLowerCase() || title;
  const all = [...albums];
  for (const album of others)
    if (!all.some((a) => a.spotify === album.spotify || plain(a.title) === plain(album.title))) all.push(album);
  return all.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.year ?? 9999) - (b.year ?? 9999));
}

export const forgetLookup = ({ spotify }) => delete lookups[spotify];

function recall(spotify) {
  try {
    const { at, albums } = JSON.parse(localStorage.getItem(KEY + spotify));
    return Date.now() - at < KEEP_FOR ? albums : null;
  } catch {
    return null; // never saved, or storage is turned off
  }
}

function remember(spotify, albums) {
  const save = () => localStorage.setItem(KEY + spotify, JSON.stringify({ at: Date.now(), albums }));
  try {
    save();
  } catch {
    // Probably full, so make room by letting the others go.
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith(KEY)) localStorage.removeItem(key);
      save();
    } catch {} // storage is turned off
  }
}

// ---- showing them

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
