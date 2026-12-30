// The globe: drawing, pins and name tags, and moving it by hand or by flying to a place.
import { $, clamp, esc, reducedMotion } from './dom.js';
import { CITIES, MAPS } from './data.js';
import {
  drawFineBorders,
  drawFineLand,
  drawLabels,
  drawLandDetail,
  fetchDetail,
  hasLandmarks,
  initDetail,
  landmarkBoxes,
  levelOf,
  placeLabels,
} from './detail.js';
import { filters, leavePlace, nowPlaying, results } from './filters.js';
import { theme } from './sleeves.js';

const MIN_ZOOM = 0.8;
const MAX_ZOOM = 800;
const MAX_TILT = 85;
const FAR_SIDE = 1.5; // radians from the centre of the view, just short of the edge of the globe
const DEGREES = 57.3; // in a radian
const PIN_OUTLINE = '#070d1b';
const TAG_HEIGHT = 23;
const BIG_CITY = 10; // artists
const TAG_FONT = '700 14px Archivo, "Helvetica Neue", Arial, sans-serif';

const stage = $('stage');
const canvas = $('globe');
const ctx = canvas.getContext('2d');
const tags = $('tags');
const measure = document.createElement('canvas').getContext('2d');

// The middle of the view as [longitude, latitude]. At zoom 1 the whole globe fits the stage.
export const view = { center: [-30, 28], zoom: 1 };

let width = 0;
let height = 0;
let radius = 0; // at zoom 1
let moving = false;
let flight = 0;
let nudgeFrame = 0;
let settleTimer = 0;
let shownTags = [];
let shapes;
let onSettle;
let onOpen;

const projection = d3.geoOrthographic().clipAngle(90).precision(0.4);
const path = d3.geoPath(projection, ctx);

// onSettled is called when the globe comes to rest, onArtist(artist) when a name tag is clicked.
export function initGlobe({ onSettled, onArtist }) {
  onSettle = onSettled;
  onOpen = onArtist;
  const { land, countries, states } = MAPS;
  const inner = (a, b) => a !== b;
  initDetail({ isBusy: () => moving || pointers.size > 0, onReady: refreshPins });
  shapes = {
    roughLand: topojson.feature(land, land.objects.land),
    land: topojson.feature(countries, countries.objects.countries),
    borders: topojson.mesh(countries, countries.objects.countries, inner),
    states: topojson.mesh(states, states.objects.states, inner),
    grid: d3.geoGraticule().step([15, 15])(),
  };

  tags.addEventListener('click', clickTag);
  stage.addEventListener('pointerdown', pointerDown);
  stage.addEventListener('pointermove', pointerMove);
  stage.addEventListener('pointerup', pointerUp);
  stage.addEventListener('pointercancel', pointerUp);
  stage.addEventListener('wheel', wheel, { passive: false });
  $('zin').onclick = () => flyByHand(view.center, Math.min(MAX_ZOOM, view.zoom * 1.8));
  $('zout').onclick = () => flyByHand(view.center, Math.max(MIN_ZOOM, view.zoom / 1.8));
  $('whole').onclick = () => flyByHand([view.center[0], 20], 1);
}

// Fits the globe to the stage. Call it whenever the stage changes size.
export function resizeGlobe() {
  const density = Math.min(2, devicePixelRatio || 1);
  width = stage.clientWidth;
  height = stage.clientHeight;
  radius = Math.min(width, height) * 0.45;
  canvas.width = width * density;
  canvas.height = height * density;
  ctx.setTransform(density, 0, 0, density, 0, 0);
  if (!flight || !moving) settle();
}

export const globeIsMoving = () => moving;

// Redraw the pins and tags after a different artist starts playing. A moving globe does it when it settles.
export function refreshPins() {
  if (moving || !width) return;
  placeTags();
  drawGlobe();
}

// ---- drawing

function aimProjection() {
  projection
    .rotate([-view.center[0], -view.center[1]])
    .scale(radius * view.zoom)
    .translate([width / 2, height / 2])
    .clipExtent([
      [-5, -5],
      [width + 5, height + 5],
    ]);
}

// What the detail needs to know about the view.
function lookNow() {
  const scale = radius * view.zoom;
  return {
    ctx,
    path,
    land: theme.land,
    center: view.center,
    scale,
    level: levelOf(scale),
    sight: Math.asin(Math.min(1, Math.hypot(width, height) / 2 / scale)),
    toPlace: (point) => projection.invert(point),
    stageWidth: width,
    stageHeight: height,
    toScreen: (at) => {
      if (isFarSide(at)) return null;
      const point = projection(at);
      return point && onStage(point) ? point : null;
    },
  };
}

function fillCircle(x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeShape(shape, colour) {
  ctx.beginPath();
  path(shape);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawGlobe() {
  if (!width) return;
  aimProjection();
  const look = lookNow();
  fetchDetail(look.level, look.center);
  const r = radius * view.zoom;
  const x = width / 2;
  const y = height / 2;
  ctx.clearRect(0, 0, width, height);

  const airEdge = r + radius * 0.16;
  const air = ctx.createRadialGradient(x, y, Math.max(0, r - 2), x, y, airEdge);
  const glow = d3.rgb(theme.accent);
  for (const [stop, opacity] of [
    [0, 0.75],
    [0.12, 0.4],
    [0.45, 0.12],
    [1, 0],
  ]) {
    glow.opacity = opacity;
    air.addColorStop(stop, String(glow));
  }
  fillCircle(x, y, airEdge, air);

  const sea = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  sea.addColorStop(0, '#142647');
  sea.addColorStop(1, '#070d1b');
  fillCircle(x, y, r, sea);
  strokeShape(shapes.grid, '#ffffff14');

  // Coarse land without borders keeps the globe smooth while it turns.
  const isRough = moving && view.zoom < 3;
  if (!drawFineLand(look)) {
    ctx.beginPath();
    path(isRough ? shapes.roughLand : shapes.land);
    ctx.fillStyle = theme.land;
    ctx.fill();
  }
  if (!isRough) {
    drawLandDetail(look);
    if (view.zoom > 1.8) strokeShape(shapes.states, `${PIN_OUTLINE}80`);
    if (!drawFineBorders(look)) strokeShape(shapes.borders, PIN_OUTLINE);
  }
  drawLabels(look);

  for (const pin of visiblePins()) {
    fillCircle(pin.x, pin.y, pin.r, theme.pin);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PIN_OUTLINE;
    ctx.stroke();
  }
}

// ---- pins

const onStage = ([x, y]) => x > 0 && y > 0 && x < width && y < height;
const isFarSide = (at) => d3.geoDistance(at, view.center) > FAR_SIDE;

export function inView(artist) {
  const { at } = CITIES[artist.city];
  if (isFarSide(at)) return false;
  aimProjection();
  const point = projection(at);
  return !!point && onStage(point);
}

// The artist playing and the one that is open are always pinned and named, whatever the filters say.
const alwaysShown = () => [...new Set([nowPlaying.artist, filters.selected])].filter(Boolean);
const alwaysShownIn = (pin) => alwaysShown().filter((artist) => artist.city === pin.city);

// One pin per city on screen, the most important first.
function visiblePins() {
  const pins = {};
  const add = (artist) => {
    pins[artist.city] ??= { city: artist.city, hits: [] };
    pins[artist.city].hits.push(artist);
  };
  results.hits.forEach(add);
  for (const artist of alwaysShown()) if (!results.hits.includes(artist)) add(artist);

  return Object.values(pins)
    .filter((pin) => {
      const { at } = CITIES[pin.city];
      if (isFarSide(at)) return false;
      const point = projection(at) || [-1, -1];
      [pin.x, pin.y] = point;
      pin.r = 4 + 1.6 * Math.sqrt(pin.hits.length);
      return onStage(point);
    })
    .sort((a, b) => alwaysShownIn(b).length - alwaysShownIn(a).length || b.hits.length - a.hits.length);
}

// ---- name tags

// The lists of tags to try beside a pin, from the fullest to the shortest.
function tagChoices(pin) {
  const { name } = CITIES[pin.city];
  const all = pin.hits.map((artist) => ({ text: artist.name, artist }));
  const always = alwaysShownIn(pin);
  for (const artist of [...always].reverse()) {
    const [tag] = all.splice(
      all.findIndex((t) => t.artist === artist),
      1,
    );
    tag.className = artist === nowPlaying.artist ? 'now' : 'sel';
    all.unshift(tag);
  }
  const first = (n) => [
    ...all.slice(0, n),
    { text: name, count: `+${all.length - n}`, className: 'city', city: pin.city },
  ];

  const choices = [];
  if (view.zoom >= 2 || results.hits.length <= 12) {
    // Close in on a city with landmarks, a short list leaves room for them.
    const isCityView = view.zoom >= 80 && hasLandmarks(pin.city);
    if (all.length <= (isCityView ? 4 : Math.max(4, view.zoom * 1.5))) choices.push(all);
    for (const n of isCityView ? [3, 1] : [5, 3, 1]) if (all.length > n + 1) choices.push(first(n));
  }
  if (always.length && all.length > 1)
    choices.push(all.length > always.length + 1 ? first(always.length) : all, all.slice(0, always.length));
  // Last, a single artist's name, or the city's badge.
  choices.push(all.length > 1 ? [{ text: name, count: all.length, className: 'city', city: pin.city }] : all);
  return choices;
}

// What a tag needs beside its text: room for the note of the one playing, or for a city's count.
function tagPadding({ className, count }) {
  if (className === 'now') return 36;
  return count ? 38 + 8 * Math.max(0, String(count).length - 1) : 18;
}

// Tags are placed only when the globe is still. Each city tries every side of its pin, then shorter lists,
// and stays a dot if nothing fits.
function placeTags() {
  aimProjection();
  const pins = visiblePins();
  const boxes = pins.map((pin) => [pin.x - pin.r, pin.y - pin.r, pin.x + pin.r, pin.y + pin.r]);
  boxes.push([0, height - 170, 70, height]); // the zoom buttons
  const landmarks = landmarkBoxes(lookNow(), pins);
  const placed = [];
  measure.font = TAG_FONT;
  const tagWidth = (tag) => Math.ceil(measure.measureText(tag.text).width) + tagPadding(tag);

  const clears = ([left, top, right, bottom], box) =>
    right <= box[0] || left >= box[2] || bottom <= box[1] || top >= box[3];
  const isFree = ([left, top, right, bottom], pinIndex, over) =>
    left > 4 &&
    top > 4 &&
    right < width - 4 &&
    bottom < height - 4 &&
    boxes.every(
      (box, i) => i === pinIndex || (over === 'pins' && i < pins.length) || clears([left, top, right, bottom], box),
    ) &&
    (over || landmarks.every((box) => clears([left, top, right, bottom], box)));

  // over is what the tags may cover, if they must: 'landmarks', or 'pins' for those and other pins too.
  const tryToPlace = (list, pinIndex, over = null) => {
    const pin = pins[pinIndex];
    const w = Math.max(...list.map(tagWidth));
    const h = list.length * TAG_HEIGHT;
    const spotsAt = (gap) => {
      const right = pin.x + gap;
      const left = pin.x - gap - w;
      return [
        [right, pin.y - h / 2],
        [left, pin.y - h / 2],
        [right, pin.y - 12],
        [left, pin.y - 12],
        [right, pin.y + 12 - h],
        [left, pin.y + 12 - h],
        [pin.x - w / 2, pin.y - gap - h],
        [pin.x - w / 2, pin.y + gap],
      ];
    };
    // Among landmarks, tags may stand a little further off.
    const spots = spotsAt(pin.r + 10);
    if (landmarks.length) spots.push(...spotsAt(pin.r + 36));
    const spot = spots.find(([x, y]) => isFree([x, y, x + w, y + h], pinIndex, over));
    if (!spot) return false;
    const [x, y] = spot;
    boxes.push([x, y, x + w, y + h]);
    list.forEach((tag, i) => {
      const alignRight = x + w < pin.x;
      placed.push({ ...tag, x: alignRight ? x + w - tagWidth(tag) : x, y: y + i * TAG_HEIGHT });
    });
    return true;
  };

  pins.forEach((pin, i) => {
    const choices = tagChoices(pin);
    const named =
      choices.some((list) => tryToPlace(list, i)) || choices.some((list) => tryToPlace(list, i, 'landmarks'));
    // In a crowded region the biggest cities would lose out to small ones at the edges, so let theirs cover pins.
    if (!named && pin.hits.length >= BIG_CITY) tryToPlace(choices.at(-1), i, 'pins');
    // Name these even on top of other pins.
    const missing = alwaysShownIn(pin).filter((artist) => !placed.some((tag) => tag.artist === artist && !tag.city));
    if (missing.length)
      tryToPlace(
        missing.map((artist) => ({
          text: artist.name,
          artist,
          className: artist === nowPlaying.artist ? 'now' : 'sel',
        })),
        i,
        'pins',
      );
  });

  tags.innerHTML = placed
    .map(
      (tag, i) =>
        `<button type="button" tabindex="-1" data-t="${i}" class="${tag.className || ''}" style="transform:translate(${Math.round(tag.x)}px,${Math.round(tag.y)}px)">${esc(tag.text)}${tag.count ? `<i>${tag.count}</i>` : ''}</button>`,
    )
    .join('');
  shownTags = placed;

  // The map's own names fit in around the artists, and leave out a city that a tag has named.
  const taken = [...boxes];
  placeLabels(
    lookNow(),
    taken,
    pins.map((pin) => ({ ...pin, named: placed.some((tag) => tag.city === pin.city) })),
  );
}

function clickTag(e) {
  const button = e.target.closest('button');
  if (!button) return;
  const { city, artist } = shownTags[button.dataset.t];
  // Close in, a city with landmarks opens up far enough to see them apart.
  if (city) {
    let zoom = clamp(view.zoom * 2, 20, 60);
    if (view.zoom >= 18) zoom = hasLandmarks(city) ? 360 : 60;
    if (view.zoom >= 300) zoom = MAX_ZOOM;
    flyByHand(CITIES[city].at, Math.max(view.zoom, zoom));
  } else onOpen(artist);
}

// ---- moving

function setMoving(value) {
  if (value === moving) return;
  moving = value;
  stage.classList.toggle('moving', value);
}

// Come to rest: draw in full detail and bring the tags and the list up to date.
export function settle() {
  clearTimeout(settleTimer);
  setMoving(false);
  stage.classList.remove('moving');
  if (!width) return;
  placeTags();
  drawGlobe();
  onSettle();
}

// Show changed pins at once, and settle when the changes stop coming. For the year slider, which can pass many a second.
export function refreshSoon() {
  if (flight && moving) return; // the flight draws them, and settles when it lands
  stage.classList.add('moving'); // hides the tags
  cancelAnimationFrame(nudgeFrame);
  nudgeFrame = requestAnimationFrame(drawGlobe);
  clearTimeout(settleTimer);
  settleTimer = setTimeout(settle, 160);
}

// Redraw after a small move by hand, and settle once the moves stop.
function nudge() {
  leavePlace();
  cancelAnimationFrame(flight);
  setMoving(true);
  cancelAnimationFrame(nudgeFrame);
  nudgeFrame = requestAnimationFrame(drawGlobe);
  clearTimeout(settleTimer);
  settleTimer = setTimeout(settle, 160);
}

function flyByHand(center, zoom) {
  leavePlace();
  flyTo(center, zoom);
}

export function flyTo(center, zoom) {
  cancelAnimationFrame(flight);
  clearTimeout(settleTimer);
  const fromCenter = [...view.center];
  const fromZoom = view.zoom;
  const distance = d3.geoDistance(fromCenter, center);
  const arrive = () => {
    view.center = [...center];
    view.zoom = zoom;
    settle();
  };
  if (reducedMotion || (distance < 0.0005 && Math.abs(zoom - fromZoom) < 0.01)) return arrive();

  const between = d3.geoInterpolate(fromCenter, center);
  const zoomRatio = Math.log(zoom / fromZoom);
  const duration = Math.min(2200, 700 + distance * 900 + Math.abs(zoomRatio) * 250);
  // Long flights pull back on the way, further when they start or end close to the ground.
  const pullBack = Math.min(1.6, distance * 1.3) * Math.min(1, Math.log(Math.max(zoom, fromZoom)) + 0.2);
  const start = performance.now();
  setMoving(true);
  const step = (now) => {
    const t = clamp((now - start) / duration, 0, 1);
    if (t === 1) return arrive();
    const eased = d3.easeCubicInOut(t);
    view.center = between(eased);
    view.zoom = Math.max(
      Math.min(1, zoom, fromZoom),
      fromZoom * Math.exp(zoomRatio * eased - pullBack * Math.sin(Math.PI * eased)),
    );
    drawGlobe();
    flight = requestAnimationFrame(step);
  };
  flight = requestAnimationFrame(step);
}

const wrapLongitude = (degrees) => ((degrees + 540) % 360) - 180;

function turnBy(longitude, latitude) {
  view.center = [wrapLongitude(view.center[0] + longitude), clamp(view.center[1] + latitude, -MAX_TILT, MAX_TILT)];
}

// ---- drag, pinch and wheel

const pointers = new Map(); // where each finger or the mouse was last seen
const distanceBetween = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function pointerDown(e) {
  if (e.target.closest('button')) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  stage.classList.add('drag');
  cancelAnimationFrame(flight);
  if (moving) nudge();
}

function pointerMove(e) {
  const before = pointers.get(e.pointerId);
  if (!before) return;
  const now = [e.clientX, e.clientY];
  if (pointers.size === 2) {
    const [, other] = [...pointers].find(([id]) => id !== e.pointerId);
    const factor = distanceBetween(now, other) / Math.max(1, distanceBetween(before, other));
    zoomBy(factor, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
  } else {
    const degreesPerPixel = DEGREES / (radius * view.zoom);
    const shrink = Math.max(0.3, Math.cos(view.center[1] / DEGREES)); // longitudes are closer together near the poles
    turnBy((-(now[0] - before[0]) * degreesPerPixel) / shrink, (now[1] - before[1]) * degreesPerPixel);
    nudge();
  }
  pointers.set(e.pointerId, now);
}

function pointerUp(e) {
  pointers.delete(e.pointerId);
  if (!pointers.size) stage.classList.remove('drag');
}

function wheel(e) {
  e.preventDefault();
  zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY);
}

// Zoom toward the pointer, so the place under it stays put.
function zoomBy(factor, clientX, clientY) {
  const box = stage.getBoundingClientRect();
  const point = [clientX - box.left, clientY - box.top];
  const onGlobe = distanceBetween(point, [width / 2, height / 2]) < radius * view.zoom * 0.95;
  aimProjection();
  const place = onGlobe ? projection.invert(point) : null;
  view.zoom = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  // Each pass turns the place closer to the pointer.
  for (let pass = 0; place && pass < 4; pass++) {
    aimProjection();
    const now = projection.invert(point);
    turnBy(wrapLongitude(place[0] - now[0]), place[1] - now[1]);
  }
  nudge();
}
