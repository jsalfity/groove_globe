// Finds an artist's albums in MusicBrainz's open data. The page and scripts/find-albums.mjs both use it.
const API = 'https://musicbrainz.org/ws/2';
const PAGE = 100;
const TRIES = 10;
const KINDS = ['Live', 'Compilation', 'Remix', 'Soundtrack']; // worth a label on the page
const SKIP = ['Interview', 'Spokenword', 'Audiobook', 'Audio drama', 'DJ-mix', 'Mixtape/Street'];
const ORDER = [undefined, 'EP', 'Soundtrack', 'Live', 'Remix', 'Compilation']; // studio albums first

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// MusicBrainz asks for at most one request a second, so requests take turns. It is often too busy to answer at first.
let turn = Promise.resolve();
const nextTurn = () => {
  const mine = turn;
  turn = turn.then(() => wait(1100));
  return mine;
};

async function ask(path, options) {
  for (let tries = 0; tries < TRIES; tries++) {
    if (tries) await wait(tries * 700);
    await nextTurn();
    const response = await fetch(`${API}/${path}&fmt=json`, options).catch(() => null);
    if (response?.ok) return response.json();
    if (response?.status === 404) return null;
  }
  throw new Error('MusicBrainz is too busy');
}

const spotifyAlbum = (release) =>
  (release.relations ?? []).map((r) => r.url?.resource.match(/open\.spotify\.com\/album\/(\w{22})/)?.[1]).find(Boolean);

// Resolves to the albums of the artist with this Spotify id. onProgress gets those found so far after each page of
// results, since a long career takes several. options are passed on to fetch.
export async function findAlbums(spotify, { onProgress, options } = {}) {
  const found = await ask(`url?resource=https://open.spotify.com/artist/${spotify}&inc=artist-rels`, options);
  const id = found?.relations.find((r) => r.artist)?.artist.id;
  if (!id) return [];
  const albums = new Map(); // by release group, so each album appears once however often it was reissued
  const sorted = () =>
    [...albums.values()].sort(
      (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.year ?? 9999) - (b.year ?? 9999),
    );
  for (let offset = 0, total = 1; offset < total; offset += PAGE) {
    const query = `artist=${id}&inc=url-rels+release-groups&type=album|ep&status=official&limit=${PAGE}&offset=${offset}`;
    const page = await ask(`release?${query}`, options);
    if (!page) break;
    total = page['release-count'];
    for (const release of page.releases) {
      const group = release['release-group'];
      const types = group['secondary-types'] ?? [];
      const album = spotifyAlbum(release);
      if (!album || albums.has(group.id) || types.some((t) => SKIP.includes(t))) continue;
      const year = Number(group['first-release-date']?.slice(0, 4)) || undefined;
      const kind = KINDS.find((k) => types.includes(k)) ?? (group['primary-type'] === 'EP' ? 'EP' : undefined);
      albums.set(group.id, { title: group.title, year, kind, spotify: album });
    }
    onProgress?.(sorted());
  }
  return sorted();
}
