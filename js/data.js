// Loads everything in data/. The exports are empty until loadData() has finished.

export let ARTISTS = []; // artists, then film scores in the same shape
export let MORE_ALBUMS = {}; // by artist name, albums that the live lookup can't find on Spotify
export let SCENES = []; // the subcultures inside each genre
export let CITIES = {};
export let PLACES = {};
export let MAPS = {};

export const getJson = async (file) => {
  const response = await fetch(new URL(`../data/${file}`, import.meta.url));
  if (!response.ok) throw new Error(`Could not load data/${file} (${response.status})`);
  return response.json();
};

// A film score is a pin like any other. Its genre and decade follow from it being a film and its year.
const filmAsPin = (film) => ({
  ...film,
  genres: ['Soundtracks'],
  decades: [String(film.year)[2] + '0'],
});

export async function loadData() {
  const [artists, films, moreAlbums, scenes, cities, places, land, countries, states] = await Promise.all(
    [
      'artists.json',
      'films.json',
      'more-albums.json',
      'scenes.json',
      'cities.json',
      'places.json',
      'map/land-110m.json',
      'map/countries-50m.json',
      'map/states-10m.json',
    ].map(getJson),
  );
  ARTISTS = [...artists, ...films.map(filmAsPin)];
  MORE_ALBUMS = moreAlbums;
  SCENES = scenes;
  CITIES = cities;
  PLACES = places;
  MAPS = { land, countries, states };
}
