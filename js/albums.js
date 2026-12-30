// The Albums tab of an open artist: looking up the albums, and their covers.
import { $, esc } from './dom.js';
import { MORE_ALBUMS } from './data.js';
import { findInMusicBrainz } from './musicbrainz.js';
import { SPOTIFY, songFacts } from './spotify.js';
import { findInWikidata } from './wikidata.js';

const KEY = 'globe-albums-2:'; // then the artist's Spotify id. Change the number when what is kept changes.
const OLD_KEY = 'globe-albums:';
const COVERS = 'https://coverartarchive.org/release-group';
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
  const more = MORE_ALBUMS[artist.name] ?? [];
  const lookup = (lookups[spotify] = { albums: combine([], more), state: 'looking' });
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
  const together = () => combine(fromMusicBrainz, [...fromWikidata, ...more]);
  const wikidata = findInWikidata(spotify, { signal })
    .catch(() => [])
    .then((albums) => {
      fromWikidata = albums;
      if (albums.length) change({ albums: together() });
    });
  const musicBrainz = findInMusicBrainz(artist, {
    signal,
    onProgress: (albums) => {
      fromMusicBrainz = albums;
      const found = together();
      if (JSON.stringify(found) !== JSON.stringify(lookup.albums)) change({ albums: found, state: 'looking' });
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

// Each album once, whether it has the same Spotify id or the same title in both lists. Those without a Spotify link are
// left out when they are only another edition of one that has it, or a live album, compilation or remix, which can run
// into the hundreds. An artist who has nothing else gets those too.
function combine(albums, others) {
  const plain = (title) =>
    title
      .normalize('NFKD')
      .replace(/[^\p{L}\p{N}]/gu, '')
      .toLowerCase() || title;
  const linked = albums.filter((a) => a.spotify);
  for (const album of others)
    if (!linked.some((a) => a.spotify === album.spotify || plain(a.title) === plain(album.title))) linked.push(album);
  const isSame = (a, b) => plain(a.title) === plain(b.title) && (!a.year || !b.year || Math.abs(a.year - b.year) <= 1);
  const all = [...linked];
  for (const album of albums) if (!album.spotify && !all.some((a) => isSame(a, album))) all.push(album);
  const main = all.filter((a) => a.spotify || !['Live', 'Compilation', 'Remix'].includes(a.kind));
  return (main.length ? main : all).sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.year ?? 9999) - (b.year ?? 9999),
  );
}

export const forgetLookup = ({ spotify }) => delete lookups[spotify];

try {
  for (const key of Object.keys(localStorage)) if (key.startsWith(OLD_KEY)) localStorage.removeItem(key);
} catch {} // storage is turned off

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

// An album without a Spotify link can't play here, so its tile opens a search for it on Spotify instead.
export function renderAlbums(artist, albums, openAlbum) {
  const tiles = albums.map(({ title, year, kind, group, spotify }) => {
    const about = `<i></i><b>${esc(title)}</b><span>${esc([year, kind].filter(Boolean).join(', '))}</span>`;
    if (spotify)
      return `<a href="${SPOTIFY}/album/${esc(spotify)}" target="_blank" rel="noopener" data-album="${esc(spotify)}" aria-current="${spotify === openAlbum}">${about}</a>`;
    const search = `${SPOTIFY}/search/${encodeURIComponent(`${artist.name} ${title}`)}/albums`;
    return `<a href="${esc(search)}" target="_blank" rel="noopener" class="search" data-group="${esc(group)}">${about}<em>Search Spotify ↗</em></a>`;
  });
  $('more').innerHTML = `<div class="albums">${tiles.join('')}</div>`;
  loadCovers();
}

// Covers come live from Spotify, or from the Cover Art Archive for an album without a link, each asked for only when its
// album scrolls into view.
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
  for (const tile of $('more').querySelectorAll('a')) watcher.observe(tile);
}

async function addCover(tile) {
  const { album, group } = tile.dataset;
  const cover = album ? (await songFacts(`spotify:album:${album}`)).cover : `${COVERS}/${group}/front-250`;
  if (!cover || !tile.isConnected) return;
  const image = new Image();
  image.alt = '';
  image.onerror = () => image.remove();
  image.src = cover;
  tile.querySelector('i').replaceChildren(image);
}
