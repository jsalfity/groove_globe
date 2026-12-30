// Finds an artist's albums in MusicBrainz's open data, while the page runs.
const API = 'https://musicbrainz.org/ws/2';
const PAGE = 100;
const TRIES = 8;
const KINDS = ['Live', 'Compilation', 'Remix', 'Soundtrack']; // worth a label on the page
const SKIP = ['Interview', 'Spokenword', 'Audiobook', 'Audio drama', 'DJ-mix', 'Mixtape/Street'];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// MusicBrainz asks for at most one request a second, so requests take turns. It is often too busy to answer at first.
let turn = Promise.resolve();
const nextTurn = () => {
  const mine = turn;
  turn = turn.then(() => wait(1100));
  return mine;
};

async function ask(path, { signal, onBusy }) {
  for (let tries = 0; tries < TRIES; tries++) {
    if (tries) await wait(tries * 700);
    await nextTurn();
    signal?.throwIfAborted();
    const response = await fetch(`${API}/${path}&fmt=json`, { signal }).catch(() => null);
    if (response?.ok) return response.json();
    if (response?.status === 404) return null;
    signal?.throwIfAborted();
    onBusy?.();
  }
  throw new Error('MusicBrainz is too busy');
}

const spotifyAlbum = (release) =>
  (release.relations ?? []).map((r) => r.url?.resource.match(/open\.spotify\.com\/album\/(\w{22})/)?.[1]).find(Boolean);

// The artist's ids in MusicBrainz: those in data/artists.json, or else those linked to their Spotify page there. That can
// also be linked to a member's solo work, so the ones with the artist's own name count first.
async function idsOf({ name, spotify, musicbrainz }, options) {
  if (musicbrainz) return musicbrainz;
  const found = await ask(`url?resource=https://open.spotify.com/artist/${spotify}&inc=artist-rels`, options);
  const linked = (found?.relations ?? []).flatMap((r) => r.artist ?? []);
  const named = linked.filter((a) => a.name.toLowerCase() === name.toLowerCase());
  return [...new Set((named.length ? named : linked).map((a) => a.id))];
}

// Resolves to the albums of an artist from data/artists.json, as { title, year, kind, group, spotify }. group is the
// album's id in MusicBrainz, and spotify is missing when nobody has linked the album to Spotify there. onProgress gets
// those found so far after each page of results, since a long career takes several, and onBusy is called when MusicBrainz
// doesn't answer and is asked again.
export async function findInMusicBrainz(artist, { onProgress, onBusy, signal } = {}) {
  const options = { onBusy, signal };
  const albums = new Map(); // by release group, so each album appears once however often it was reissued
  for (const id of await idsOf(artist, options)) {
    for (let offset = 0, total = 1; offset < total; offset += PAGE) {
      const query = `artist=${id}&inc=url-rels+release-groups&type=album|ep&status=official&limit=${PAGE}&offset=${offset}`;
      const page = await ask(`release?${query}`, options);
      if (!page) break;
      total = page['release-count'];
      for (const release of page.releases) {
        const group = release['release-group'];
        const types = group['secondary-types'] ?? [];
        const album = spotifyAlbum(release);
        const known = albums.get(group.id);
        if (known) known.spotify ??= album; // another edition may be the one with the link
        if (known || types.some((t) => SKIP.includes(t)) || (!album && group.title.startsWith('['))) continue; // [untitled]
        const year = Number(group['first-release-date']?.slice(0, 4)) || undefined;
        const kind = KINDS.find((k) => types.includes(k)) ?? (group['primary-type'] === 'EP' ? 'EP' : undefined);
        albums.set(group.id, { title: group.title, year, kind, group: group.id, spotify: album });
      }
      onProgress?.([...albums.values()].map((album) => ({ ...album })));
    }
  }
  return [...albums.values()];
}
