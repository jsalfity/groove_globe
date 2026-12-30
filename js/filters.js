// What the visitor has chosen, and which artists match it.
import { ARTISTS, CITIES } from './data.js';

// Decades are numbered 1 to 8, so DECADES[1] is the 1950s.
export const DECADES = [null, '50', '60', '70', '80', '90', '00', '10', '20'];
export const LAST_DECADE = DECADES.length - 1;
export const decadeName = (d) => `${d >= '50' ? '19' : '20'}${d}s`;

// genre is null until one is picked, and nothing is shown then. '' is the "Everything" sleeve.
// Nothing on the page sets place at the moment. When set, it goes back to 'world' as soon as the globe is moved by hand,
// and the list then follows whatever part of the globe is on screen.
export const filters = { genre: null, place: 'world', from: 1, to: LAST_DECADE, selected: null };

// The artist or film with the sound, or null. No filter hides it.
export const nowPlaying = { artist: null };

// hits are artists; near holds near misses as { artist, why }.
export const results = { hits: [], near: [] };

export const allDecades = () => filters.from === 1 && filters.to === LAST_DECADE;

const activeBetween = (artist, from, to) =>
  artist.decades.some((d) => {
    const i = DECADES.indexOf(d);
    return i >= from && i <= to;
  });

export function runFilters() {
  const { genre, place, from, to } = filters;
  const anyDecade = allDecades();
  results.hits = [];
  results.near = [];
  if (genre === null) return;
  for (const artist of ARTISTS) {
    if (genre && !artist.genres.includes(genre)) continue;
    const city = CITIES[artist.city];
    const inPlace = place === 'world' || city.in.includes(place);
    const nearPlace = city.near.includes(place);
    const inDecades = anyDecade || activeBetween(artist, from, to);
    const nearDecades = !anyDecade && activeBetween(artist, from - 1, to + 1);
    if (inPlace && inDecades) results.hits.push(artist);
    else if (inPlace && nearDecades) results.near.push({ artist, why: artist.decades.map(decadeName).join(', ') });
    else if (nearPlace && inDecades) results.near.push({ artist, why: city.name });
  }
}

// Forget the chosen place once the globe is moved by hand.
export function leavePlace() {
  if (filters.place === 'world') return;
  filters.place = 'world';
  runFilters();
}
