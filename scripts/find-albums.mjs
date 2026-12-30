// Fills data/albums.json for artists that aren't in it yet, from MusicBrainz's open data. Run: node scripts/find-albums.mjs
// To look an artist up again, remove their entry from data/albums.json first.
import { readFileSync, writeFileSync } from 'node:fs';

const API = 'https://musicbrainz.org/ws/2';
const PAGE = 100;
const KINDS = ['Live', 'Compilation', 'Remix', 'Soundtrack']; // worth a label on the page
const SKIP = ['Interview', 'Spokenword', 'Audiobook', 'Audio drama', 'DJ-mix', 'Mixtape/Street'];
const ORDER = [undefined, 'EP', 'Soundtrack', 'Live', 'Remix', 'Compilation']; // studio albums first

const file = (name) => new URL(`../data/${name}`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name), 'utf8'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// MusicBrainz asks for at most one request a second, and is often too busy to answer the first time.
async function ask(path) {
  for (let tries = 0; tries < 10; tries++) {
    await wait(1100 + tries * 1000);
    const response = await fetch(`${API}/${path}&fmt=json`, { headers: { 'User-Agent': 'groove-globe/1.0' } });
    if (response.ok) return response.json();
    if (response.status === 404) return null;
  }
  throw new Error('MusicBrainz is too busy. Run this again later: what was found so far is saved.');
}

const spotifyAlbum = (release) =>
  (release.relations ?? []).map((r) => r.url?.resource.match(/open\.spotify\.com\/album\/(\w{22})/)?.[1]).find(Boolean);

async function findAlbums({ spotify }) {
  const found = await ask(`url?resource=https://open.spotify.com/artist/${spotify}&inc=artist-rels`);
  const id = found?.relations.find((r) => r.artist)?.artist.id;
  if (!id) return [];
  const albums = new Map(); // by release group, so each album appears once however often it was reissued
  for (let offset = 0, total = 1; offset < total; offset += PAGE) {
    const query = `artist=${id}&inc=url-rels+release-groups&type=album|ep&status=official&limit=${PAGE}&offset=${offset}`;
    const page = await ask(`release?${query}`);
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
  }
  return [...albums.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.year - b.year);
}

const albums = read('albums.json');
for (const artist of read('artists.json')) {
  if (albums[artist.name]) continue;
  albums[artist.name] = await findAlbums(artist);
  writeFileSync(file('albums.json'), `${JSON.stringify(albums, null, 2)}\n`);
  console.log(`${artist.name}: ${albums[artist.name].length} albums`);
}
