// The detail that comes in as the globe is zoomed: finer coasts and borders, rivers, lakes, towns and names.
// It is fetched only once someone zooms in, and only what is on screen is drawn.
import { CITIES, MAPS, getJson } from './data.js';
import { ICONS } from './icons.js';

// How far in the globe is, on the scale web maps use: 2 shows the world, 5 a country, 10 a city.
export const levelOf = (pixelsPerRadian) => Math.log2(pixelsPerRadian / 40.7);

const FILES = {
  countryNames: { level: 0, file: 'map/country-names.json' },
  names: { level: 3.6, file: 'map/detail/names.json' },
  landmarks: { level: 3.2, file: 'landmarks.json' },
  rivers: { level: 3.2, file: 'map/detail/rivers.json' },
  lakes: { level: 3.2, file: 'map/detail/lakes.json' },
  countries: { level: 4.8, file: 'map/detail/countries-10m.json' },
  provinces: { level: 3.8, file: 'map/detail/provinces.json' },
  urban: { level: 5, file: 'map/detail/urban.json' },
  counties: { level: 5.8, file: 'map/detail/counties.json', near: ([x, y]) => x < -60 && y > 12 },
};
const COUNTY_LINES = 6.4;
const NO_COUNTRY_NAMES = 7;
const LANDMARKS = 8.2;
const WATER = '#0f1c37';
const LINE = '#070d1b';

const layers = {}; // by name, once ready
const asked = new Set();
const waiting = []; // files that have arrived and are still to be unpacked
let unpacking = 0;
let isBusy;
let onReady;

// isBusy() says whether the globe is moving, which unpacking a file would make stutter. onReady is called after one.
export function initDetail(options) {
  ({ isBusy, onReady } = options);
}

// Fetch whatever this view needs that has not been asked for yet.
export function fetchDetail(level, center) {
  for (const [name, { level: from, file, near }] of Object.entries(FILES)) {
    if (level < from || asked.has(name) || (near && !near(center))) continue;
    asked.add(name);
    getJson(file).then(
      (json) => {
        waiting.push([name, json]);
        unpackSoon();
      },
      () => setTimeout(() => asked.delete(name), 10000), // offline, perhaps: a later move asks again
    );
  }
}

function unpackSoon() {
  clearTimeout(unpacking);
  unpacking = setTimeout(() => {
    if (!waiting.length) return;
    if (!isBusy()) {
      const [name, json] = waiting.shift();
      layers[name] = json.type === 'Topology' ? unpack(name, json) : json;
      onReady();
    }
    unpackSoon();
  }, 60);
}

// ---- shapes, cut into pieces so that those out of sight can be skipped

function unpack(name, topology) {
  const object = topology.objects[name];
  if (name === 'countries') {
    return {
      land: piecesOf(topojson.feature(topology, object)),
      borders: piecesOf(topojson.mesh(topology, object, (a, b) => a !== b)),
    };
  }
  if (name === 'counties') {
    const { features } = topojson.feature(topology, object);
    return {
      lines: piecesOf(topojson.mesh(topology, object, (a, b) => a !== b)),
      names: features.map((county) => {
        const { middle, reach } = d3.greatest(piecesOf(county), (piece) => piece.reach);
        return [county.properties.name, ...middle, reach * 1.6];
      }),
    };
  }
  return piecesOf(topojson.feature(topology, object));
}

function piecesOf(shape) {
  if (shape.type === 'FeatureCollection') return shape.features.flatMap(piecesOf);
  if (shape.type === 'Feature') {
    const from = shape.properties?.from ?? 0;
    return shape.geometry ? piecesOf(shape.geometry).map((piece) => ({ ...piece, from })) : [];
  }
  const { type, coordinates } = shape;
  if (type.startsWith('Multi')) return coordinates.map((part) => piece(part, type === 'MultiPolygon'));
  return coordinates ? [piece(coordinates, type === 'Polygon')] : [];
}

// middle and reach are a circle on the globe that holds the whole piece.
function piece(coordinates, isArea) {
  const outline = isArea ? coordinates[0] : coordinates;
  let [x, y, z] = [0, 0, 0];
  for (const [longitude, latitude] of outline) {
    const [a, b] = [longitude * (Math.PI / 180), latitude * (Math.PI / 180)];
    x += Math.cos(b) * Math.cos(a);
    y += Math.cos(b) * Math.sin(a);
    z += Math.sin(b);
  }
  const middle = [Math.atan2(y, x) * (180 / Math.PI), Math.atan2(z, Math.hypot(x, y)) * (180 / Math.PI)];
  let reach = 0;
  for (const point of outline) reach = Math.max(reach, d3.geoDistance(middle, point));
  return { coordinates, middle, reach, from: 0 };
}

const inSight = (pieces, { center, sight, level }) =>
  pieces.filter((p) => p.from <= level && d3.geoDistance(p.middle, center) < p.reach + sight).map((p) => p.coordinates);

// ---- drawing

// look is { ctx, path, level, center, sight, land }, with sight the distance in radians from the middle to a corner.
const fill = ({ ctx, path }, coordinates, colour) => {
  ctx.beginPath();
  path({ type: 'MultiPolygon', coordinates });
  ctx.fillStyle = colour;
  ctx.fill();
};
const line = ({ ctx, path }, coordinates, colour, width = 1) => {
  ctx.beginPath();
  path({ type: 'MultiLineString', coordinates });
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
};

// The finer land, or false while there is only the plain one.
export function drawFineLand(look) {
  if (look.level < FILES.countries.level || !layers.countries) return false;
  fill(look, inSight(layers.countries.land, look), look.land);
  return true;
}

export function drawFineBorders(look) {
  if (look.level < FILES.countries.level || !layers.countries) return false;
  line(look, inSight(layers.countries.borders, look), LINE, 1.5);
  return true;
}

// Everything that lies on the land, under the borders between countries.
export function drawLandDetail(look) {
  const { level } = look;
  if (layers.urban && level >= 5.5) fill(look, inSight(layers.urban, look), '#ffffff14');
  if (layers.counties && level >= COUNTY_LINES) line(look, inSight(layers.counties.lines, look), `${LINE}59`);
  if (layers.provinces) line(look, inSight(layers.provinces, look), `${LINE}80`);
  // Rivers and lakes are ranked from 0, the greatest, to 12.
  const rank = { ...look, level: (level - 3.2) * 2.2 };
  if (layers.rivers && level >= FILES.rivers.level)
    line(look, inSight(layers.rivers, rank), WATER, Math.min(2.5, 0.8 + (level - 3) * 0.25));
  if (layers.lakes && level >= FILES.lakes.level) fill(look, inSight(layers.lakes, rank), WATER);
}

// ---- names and landmarks

const STYLES = {
  landmark: { font: '600 12px', colour: '#fffbe6', height: 14 },
  country: { font: '700 12px', colour: '#ffffffb8', height: 14, spacing: 2, capitals: true },
  state: { font: '600 11px', colour: '#ffffff8c', height: 13, spacing: 1, capitals: true },
  city: { font: '550 12px', colour: '#ffffffc7', height: 14 },
  county: { font: '500 11px', colour: '#ffffff73', height: 13 },
};
const NUDGES = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [0, -2],
  [0, 2],
];
const ICON = 24; // pixels across
let labels = [];
let placedAt = 0; // the level they were placed at

function setFont(ctx, style) {
  ctx.font = `${style.font} Archivo, "Helvetica Neue", Arial, sans-serif`;
  ctx.letterSpacing = `${style.spacing ?? 0}px`;
}

// The names this view could show, the most important first.
function candidates({ level, scale, stageWidth, center }) {
  const { countryNames, names, landmarks, counties } = layers;
  const list = [];
  const add = (kind, entries, isShown) => {
    for (const [text, x, y, size, mapName] of entries)
      if (isShown(size, text, [x, y])) list.push({ kind, text, at: [x, y], mapName });
  };
  // A region is named while its name fits in it and it fits on the stage.
  const fits = (span, text) => span * scale > text.length * 8.5 && span * scale < stageWidth * 2;
  if (landmarks && level >= LANDMARKS)
    for (const { name, at, icon } of landmarks) list.push({ kind: 'landmark', text: name, at, icon });
  // From far out only a few great countries are named, away from the edge of the globe.
  if (countryNames && level < NO_COUNTRY_NAMES)
    add(
      'country',
      countryNames,
      (from, _, at) => from <= Math.max(1.7, level - 0.5) && d3.geoDistance(at, center) < 0.95,
    );
  if (names) {
    if (level >= 4) add('state', names.states, fits);
    if (level >= 4.3) add('city', names.cities, (from) => from <= level - 0.5);
  }
  if (counties && level >= COUNTY_LINES + 0.4) add('county', counties.names, fits);
  return list;
}

const countryShapes = new Map();
function isInCountry(name, at) {
  if (!countryShapes.size) {
    const { features } = topojson.feature(MAPS.countries, MAPS.countries.objects.countries);
    for (const country of features) countryShapes.set(country.properties.name, country);
  }
  const shape = countryShapes.get(name);
  return !!shape && d3.geoContains(shape, at);
}

// Choose the names that fit around the artists. taken holds the boxes already in use, and pins the artists' pins,
// each with whether its city is named by a tag.
export function placeLabels(look, taken, pins) {
  const { ctx, toScreen, stageWidth, stageHeight } = look;
  const boxes = [...taken];
  const isFree = (left, top, right, bottom) =>
    left > 4 &&
    top > 4 &&
    right < stageWidth - 4 &&
    bottom < stageHeight - 4 &&
    boxes.every((box) => right <= box[0] || left >= box[2] || bottom <= box[1] || top >= box[3]);
  labels = [];
  placedAt = look.level;
  for (const label of candidates(look)) {
    const point = toScreen(label.at);
    if (!point) continue;
    let [x, y] = point;
    const style = STYLES[label.kind];
    const text = style.capitals ? label.text.toUpperCase() : label.text;
    setFont(ctx, style);
    const w = ctx.measureText(text).width;
    const h = style.height;
    // A country's name may move a little to make room for the artists, as long as it stays in the country.
    let spots = [[-w / 2, -h / 2]];
    if (label.kind === 'country') {
      for (const [a, b] of NUDGES) spots.push([a * 24 - w / 2, b * 18 - h / 2, [x + a * 24, y + b * 18]]);
    }
    let pin;
    if (label.kind === 'city') {
      // Up close, a city's pin and the map's own point for it can be some way apart.
      pin = pins.find((p) => CITIES[p.city].name === text) ?? pins.find((p) => Math.hypot(p.x - x, p.y - y) < 14);
      if (pin?.named) continue;
      if (pin) [x, y] = [pin.x, pin.y];
      const gap = pin ? pin.r + 5 : 6;
      spots = [
        [gap, -h / 2],
        [-gap - w, -h / 2],
        [-w / 2, -gap - h],
        [-w / 2, gap],
      ];
      if (!pin && !isFree(x - 3, y - 3, x + 3, y + 3)) continue;
    } else if (label.icon) {
      const half = ICON / 2;
      const spot = besidePins(point, pins, look.level);
      if (!spot) continue;
      [x, y] = spot;
      if (!isFree(x - half, y - half, x + half, y + half)) continue;
      boxes.push([x - half, y - half, x + half, y + half]);
      spots = [
        [half + 4, -h / 2],
        [-half - 4 - w, -h / 2],
        [-w / 2, half + 2],
        [-w / 2, -half - 2 - h],
      ];
    }
    const spot = spots.find(
      ([a, b, middle]) =>
        isFree(x + a - 2, y + b, x + a + w + 2, y + b + h) &&
        (!middle || isInCountry(label.mapName, look.toPlace(middle))),
    );
    if (spot) boxes.push([x + spot[0] - 4, y + spot[1] - 1, x + spot[0] + w + 4, y + spot[1] + h + 1]);
    else if (!label.icon) continue;
    const nudge = [x - point[0], y - point[1]];
    labels.push({ ...label, text, spot, nudge, dot: label.kind === 'city' && !pin });
  }
}

// Names keep to their places while the globe moves, and go once it has zoomed out too far for them to fit.
export function drawLabels({ ctx, toScreen, level }) {
  if (level < placedAt - 0.5) return;
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const { kind, text, at, icon, spot, dot, nudge } of labels) {
    const point = toScreen(at);
    if (!point) continue;
    const [x, y] = [point[0] + nudge[0], point[1] + nudge[1]];
    const style = STYLES[kind];
    if (icon) drawIcon(ctx, icon, x, y);
    if (dot) {
      ctx.fillStyle = style.colour;
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    if (!spot) continue;
    setFont(ctx, style);
    ctx.strokeStyle = `${LINE}80`;
    ctx.lineWidth = 3;
    ctx.strokeText(text, x + spot[0], y + spot[1] + style.height / 2);
    ctx.fillStyle = style.colour;
    ctx.fillText(text, x + spot[0], y + spot[1] + style.height / 2);
  }
  ctx.restore();
}

function drawIcon(ctx, icon, x, y) {
  ctx.beginPath();
  ctx.roundRect(x - ICON / 2, y - ICON / 2, ICON, ICON, 5);
  ctx.fillStyle = '#0c0f17e6';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#fffbe680';
  ctx.stroke();
  ctx.save();
  ctx.translate(x - 9, y - 9);
  ctx.scale(0.9, 0.9);
  ctx.fillStyle = '#fffbe6';
  ctx.fill(ICONS[icon], 'evenodd');
  ctx.restore();
}

// A landmark under a city's pin waits until the view is close, and then stands just beside it.
function besidePins([x, y], pins, level) {
  for (const pin of pins) {
    const room = ICON / 2 + pin.r;
    const away = Math.max(Math.abs(x - pin.x), Math.abs(y - pin.y));
    if (away >= room) continue;
    if (level < 10.8 || !away) return null;
    const push = (room + 1) / away;
    return [pin.x + (x - pin.x) * push, pin.y + (y - pin.y) * push];
  }
  return [x, y];
}

// Where landmarks would go in this view, for the artists' tags to keep clear of.
export function landmarkBoxes({ level, toScreen }, pins) {
  if (!layers.landmarks || level < LANDMARKS) return [];
  const half = ICON / 2;
  return layers.landmarks.flatMap(({ at }) => {
    const point = toScreen(at);
    const spot = point && besidePins(point, pins, level);
    if (!spot) return [];
    const [x, y] = spot;
    return [[x - half, y - half, x + half, y + half]];
  });
}

export const hasLandmarks = (city) => !!layers.landmarks?.some(({ at }) => d3.geoDistance(at, CITIES[city].at) < 0.004);
