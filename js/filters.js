// What the visitor has chosen, and which artists match it.
import { ARTISTS, CITIES } from './data.js';

export const FIRST_YEAR = 1950;
export const LAST_YEAR = new Date().getFullYear();

// Decades are written '50' to '90' for the 1900s and '00' to '20' for the 2000s.
const decadeStart = (d) => Number(`${d >= '50' ? '19' : '20'}${d}`);
export const decadeName = (d) => `${decadeStart(d)}s`;

// genre is null until one is picked, and nothing is shown then. '' is the "Everything" sleeve.
// scenes holds the ids of the genre's scenes that are switched on. They add up, and none means the whole genre.
// Nothing on the page sets place at the moment. When set, it goes back to 'world' as soon as the globe is moved by hand,
// and the list then follows whatever part of the globe is on screen.
export const filters = { genre: null, scenes: [], place: 'world', from: FIRST_YEAR, to: LAST_YEAR, selected: null };

// The artist or film with the sound, or null, and the genre whose sleeve it was picked from. No filter hides it.
export const nowPlaying = { artist: null, genre: null };

export const results = { hits: [] };

export const allYears = () => filters.from === FIRST_YEAR && filters.to === LAST_YEAR;
export const spanName = () => (filters.from === filters.to ? `${filters.from}` : `${filters.from} to ${filters.to}`);

// The spans of years an artist or film belongs to, as [first, last]. decades holds when an artist mattered, and years,
// where it is known, their whole career, so a year counts when it is in both. A last year of null has no known end.
function spansOf({ year, years, decades }) {
  if (year) return [[year, year]];
  const [start, end] = [years?.[0] ?? FIRST_YEAR, years?.[1] ?? LAST_YEAR];
  return decades
    .map((d) => [Math.max(start, decadeStart(d)), Math.min(end, decadeStart(d) + 9)])
    .filter(([first, last]) => first <= last);
}

export function runFilters() {
  const { genre, scenes, place, from, to } = filters;
  results.hits = [];
  if (genre === null) return;
  const anyYear = allYears();
  results.hits = ARTISTS.filter(
    (artist) =>
      (!genre || artist.genres.includes(genre)) &&
      (!scenes.length || scenes.some((id) => artist.scenes?.includes(id))) &&
      (place === 'world' || CITIES[artist.city].in.includes(place)) &&
      (anyYear || spansOf(artist).some(([first, last]) => first <= to && last >= from)),
  );
}

// Forget the chosen place once the globe is moved by hand.
export function leavePlace() {
  if (filters.place === 'world') return;
  filters.place = 'world';
  runFilters();
}
