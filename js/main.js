// Starts the page and connects its parts: a choice in one part changes the filters, and the rest is drawn from those.
import { $ } from './dom.js';
import { CITIES, PLACES, loadData } from './data.js';
import { filters, runFilters } from './filters.js';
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
import { initSleeves, wearGenre } from './sleeves.js';
import { initStars, refreshStars } from './stars.js';
import { initYears, renderYears } from './years.js';

// Change some filters, which also closes the open artist, and bring the whole page up to date.
function choose(changes) {
  Object.assign(filters, { selected: null }, changes);
  runFilters();
  wearGenre(filters.genre, drawGlobe);
  renderYears();
  renderPanel();
  if (changes.place) flyTo(PLACES[changes.place].at, PLACES[changes.place].zoom);
  else settle();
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

async function start() {
  await loadData();
  initSleeves((genre) => choose({ genre }));
  initYears(chooseYears);
  initPanel({ onOpen: (artist) => openArtist(artist), onBack: closeArtist });
  initPlayer({ onOpen: openArtist, onPlayingChange: refreshPins });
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
