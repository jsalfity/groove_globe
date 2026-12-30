// Fills data/albums.json for artists that aren't in it yet, from MusicBrainz's open data. Run: node scripts/find-albums.mjs
// The page looks up anyone missing when their Albums tab is opened, so this only saves visitors that wait.
// To look an artist up again, remove their entry from data/albums.json first.
import { readFileSync, writeFileSync } from 'node:fs';
import { findAlbums } from '../js/musicbrainz.js';

const file = (name) => new URL(`../data/${name}`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name), 'utf8'));
const options = { headers: { 'User-Agent': 'groove-globe/1.0' } };

const albums = read('albums.json');
for (const artist of read('artists.json')) {
  if (albums[artist.name]) continue;
  albums[artist.name] = await findAlbums(artist.spotify, { options }).catch((error) => {
    console.error(`${error.message}. Run this again later: what was found so far is saved.`);
    process.exit(1);
  });
  writeFileSync(file('albums.json'), `${JSON.stringify(albums, null, 2)}\n`);
  console.log(`${artist.name}: ${albums[artist.name].length} albums`);
}
