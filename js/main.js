// Starts the page and connects its parts: a choice in one part changes the filters, and the rest is drawn from those.
import { $, clamp } from './dom.js';
import { CITIES, PLACES, loadData } from './data.js';
import { filters, nowPlaying, runFilters } from './filters.js';
import {
  drawGlobe,
  flyTo,
  globeIsMoving,
  initGlobe,
  refreshPins,
  refreshSoon,
  resizeGlobe,
  settle,
  view,
} from './globe.js';
import { initPanel, renderPanel, scrollPanelToTop, setPanelView } from './panel.js';
import { initPlayer } from './player.js';
import { artistsIn, initScenes, renderScenes, sceneById } from './scenes.js';
import { initSleeves, spinGenre, wearGenre } from './sleeves.js';
import { initStars, refreshStars } from './stars.js';
import { initYears, renderYears } from './years.js';

// Change some filters, which also closes the open artist, and bring the whole page up to date.
function choose(changes) {
  Object.assign(filters, { selected: null }, changes);
  runFilters();
  wearGenre(filters.genre, drawGlobe);
  renderScenes();
  renderYears();
  renderPanel();
  if (changes.place) flyTo(PLACES[changes.place].at, PLACES[changes.place].zoom);
  else if (!globeIsMoving()) settle(); // a globe on the move settles when it stops
}

const homesOf = (scene) => artistsIn(sceneById(scene)).map((artist) => CITIES[artist.city].at);

// The middle of some places, kept away from the poles.
function middleOf(places) {
  const [east, north] = d3.geoCentroid({ type: 'MultiPoint', coordinates: places });
  return Number.isFinite(east) ? [east, clamp(north, -40, 50)] : view.center;
}

// Whether most of these places are well inside the side of the globe that faces us when it is turned to center.
const faces = (center, places) => places.filter((at) => d3.geoDistance(center, at) < 1).length > places.length / 2;

// Switch scenes on or off, and turn the globe to the middle of them all, unless it already shows them well enough.
// When they are too far apart to see at once, it turns only as far that way as keeps the new one in sight.
function chooseScenes(scenes, added) {
  choose({ scenes });
  if (!scenes.length) return;
  const homes = scenes.map(homesOf);
  const middle = middleOf(homes.flat());
  const atRest = !globeIsMoving() && view.zoom <= 1.3;
  if (!added) {
    if (!atRest || d3.geoDistance(view.center, middle) > 0.8) flyTo(middle, 1);
    return;
  }
  if (atRest && scenes.length > 1 && homes.every((places) => faces(view.center, places))) return;
  const newPlaces = homesOf(added);
  const path = d3.geoInterpolate(middle, middleOf(newPlaces));
  const step = d3.range(0, 1, 0.1).find((t) => faces(path(t), newPlaces)) ?? 1;
  flyTo(path(step), 1);
}

// Dragging the slider passes many years quickly, so the pins follow it and the name tags and list catch up after.
function chooseYears(from, to) {
  Object.assign(filters, { selected: null, from, to });
  runFilters();
  renderYears();
  refreshSoon();
}

function openArtist(artist, album = null) {
  setPanelView(album);
  filters.selected = artist;
  renderPanel();
  scrollPanelToTop();
  flyTo(CITIES[artist.city].at, Math.max(view.zoom, 1)); // turn to the artist without zooming in, so the stars stay in view
}

function closeArtist() {
  filters.selected = null;
  renderPanel();
  settle();
}

function onPlayingChange() {
  spinGenre(nowPlaying.artist && nowPlaying.genre);
  refreshPins();
}

async function start() {
  await loadData();
  initSleeves((genre) => choose({ genre, scenes: [] }));
  initScenes(chooseScenes);
  initYears(chooseYears);
  initPanel({ onOpen: (artist) => openArtist(artist), onBack: closeArtist });
  initPlayer({ onOpen: openArtist, onPlayingChange });
  initGlobe({
    onArtist: (artist) => openArtist(artist),
    onSettled: () => {
      if (!filters.selected) renderPanel();
    },
  });

  choose({});
  new ResizeObserver(() => {
    resizeGlobe();
    refreshStars();
  }).observe($('stage'));
  initStars();
  // Tags are measured in the page's font, so place them again once it has loaded.
  document.fonts?.ready.then(() => {
    if (!globeIsMoving()) settle();
  });
}

start().catch((error) => {
  console.error(error);
  $('info').textContent = 'The Groove Globe could not load. Check your connection and reload the page.';
});
