// Checks the files in data/ for the mistakes that are easy to make by hand. Run: node scripts/check-data.mjs
import { readFileSync } from 'node:fs';
import { GENRES } from '../js/genres.js';

const problems = [];
const read = (name) => {
  try {
    return JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
  } catch (error) {
    console.error(`data/${name} is not valid JSON: ${error.message}`);
    process.exit(1);
  }
};
const artists = read('artists.json');
const films = read('films.json');
const scenes = read('scenes.json');
const cities = read('cities.json');
const places = read('places.json');
const landmarks = read('landmarks.json');
const moreAlbums = read('more-albums.json');
// js/icons.js only runs in a browser, so read the names from its text.
const icons = [
  ...readFileSync(new URL('../js/icons.js', import.meta.url), 'utf8').matchAll(/^ {2}(\w+): draw\(/gm),
].map(([, name]) => name);

const DECADES = ['50', '60', '70', '80', '90', '00', '10', '20'];
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isSpotifyId = (value) => /^[A-Za-z0-9]{22}$/.test(value);
const isPosition = (at) =>
  Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) && Math.abs(at[0]) <= 180 && Math.abs(at[1]) <= 90;

function checkPin(pin, file) {
  const need = (ok, message) => ok || problems.push(`${file}, ${pin.name || 'an entry without a name'}: ${message}`);
  need(isText(pin.name), 'needs a name');
  need(Object.hasOwn(cities, pin.city), `city "${pin.city}" is not in cities.json`);
  need(isSpotifyId(pin.spotify), 'spotify should be the 22 characters after /artist/ or /album/ in the Spotify link');
  return need;
}

for (const artist of artists) {
  const need = checkPin(artist, 'artists.json');
  const listed = (values, allowed) =>
    Array.isArray(values) && values.length > 0 && values.every((v) => allowed.includes(v));
  need(listed(artist.genres, GENRES), `genres should be one or more of: ${GENRES.join(', ')}`);
  need(listed(artist.decades, DECADES), `decades should be one or more of: ${DECADES.join(', ')}, in quotes`);
  for (const id of artist.scenes ?? []) {
    const scene = scenes.find((s) => s.id === id);
    need(scene, `scene "${id}" is not in scenes.json`);
    need(
      !scene || artist.genres.includes(scene.genre),
      `scene "${id}" belongs to ${scene?.genre}, which isn't in genres`,
    );
  }
  need(
    artist.musicbrainz === undefined ||
      (Array.isArray(artist.musicbrainz) && artist.musicbrainz.every((id) => /^[0-9a-f-]{36}$/.test(id))),
    'musicbrainz should be a list of ids from musicbrainz.org',
  );
  const { years } = artist;
  const isYears =
    Array.isArray(years) &&
    years.length === 2 &&
    Number.isInteger(years[0]) &&
    years[0] >= 1900 &&
    (years[1] === null || (Number.isInteger(years[1]) && years[1] >= years[0] && years[1] < 2030));
  need(years === undefined || isYears, 'years should be [first, last], with null as the last if they are still active');
  if (isYears)
    need(
      (artist.decades ?? []).some((d) => {
        const start = Number(`${d >= '50' ? '19' : '20'}${d}`);
        return years[0] <= start + 9 && (years[1] ?? 2029) >= start;
      }),
      'years and decades have no year in common',
    );
}
for (const { id, genre, name, about } of scenes) {
  const need = (ok, message) =>
    ok || problems.push(`scenes.json, ${id || name || 'an entry without an id'}: ${message}`);
  need(isText(id) && isText(name) && isText(about), 'needs an id, a name and an about');
  need(GENRES.includes(genre), `genre should be one of: ${GENRES.join(', ')}`);
  need(scenes.filter((s) => s.id === id).length === 1, 'the id is used twice');
}
for (const film of films) {
  const need = checkPin(film, 'films.json');
  need(isText(film.composer), 'needs a composer');
  need(isText(film.where), 'where should say where the film is set');
  need(Number.isInteger(film.year) && film.year >= 1950 && film.year < 2030, 'year should be from 1950 to 2029');
}
for (const [name, albums] of Object.entries(moreAlbums)) {
  const need = (ok, message) => ok || problems.push(`more-albums.json, ${name}: ${message}`);
  need(
    artists.some((artist) => artist.name === name),
    'is not in artists.json',
  );
  for (const { title, year, spotify } of albums) {
    need(isText(title) && Number.isInteger(year), 'each album needs a title and a year');
    need(isSpotifyId(spotify), `${title}: spotify should be the 22 characters after /album/ in the Spotify link`);
  }
}
for (const [key, city] of Object.entries(cities)) {
  const need = (ok, message) => ok || problems.push(`cities.json, ${key}: ${message}`);
  need(isText(city.name), 'needs a name');
  need(isPosition(city.at), 'at should be [longitude, latitude], longitude first');
  for (const list of ['in', 'near'])
    need(
      Array.isArray(city[list]) && city[list].every((place) => Object.hasOwn(places, place)),
      `${list} should list places from places.json, or be []`,
    );
}
for (const { name, city, icon, at } of landmarks) {
  const need = (ok, message) => ok || problems.push(`landmarks.json, ${name || 'an entry without a name'}: ${message}`);
  need(isText(name), 'needs a name');
  need(Object.hasOwn(cities, city), `city "${city}" is not in cities.json`);
  need(icons.includes(icon), `icon should be one of: ${icons.join(', ')}`);
  need(isPosition(at), 'at should be [longitude, latitude], longitude first');
}
for (const [file, pins] of [
  ['artists.json', artists],
  ['films.json', films],
]) {
  const names = pins.map((pin) => pin.name);
  for (const name of new Set(names.filter((n, i) => names.indexOf(n) !== i)))
    problems.push(`${file}: ${name} is listed twice`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `All good: ${artists.length} artists, ${films.length} film scores, ${Object.keys(cities).length} cities, ${landmarks.length} landmarks.`,
);
