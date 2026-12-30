// The stars behind the globe, and Live sound, which makes them move.
// Spotify's player is another site's frame, so this page can't read its audio. Live sound asks the browser to share
// this tab's audio instead. All the stars move as one: they fly outward from behind the globe, and the beat of the song
// briefly speeds up and brightens the whole field. They stay still when Live sound is off or hears nothing.
import { $, clamp } from './dom.js';

const BANDS = 48;
const BASS_BANDS = 14;
const LOWEST_HZ = 40;
const HIGHEST_HZ = 14000;
const STAR_COLOURS = ['#ffffff', '#ffffff', '#cfe0ff', '#ffe9c9'];
const DEAF_AFTER = 3000; // milliseconds of silence while a song plays

const stage = $('stage');
const sky = $('space');
const ctx = sky.getContext('2d');
const button = $('live');
const meters = [...button.firstElementChild.children];
const note = $('note');

let stars = [];
let frame = 0;
let lastFrame = 0;

let playing = false;
let playingSince = 0;
let live = null; // { stream, audio, analyser, bytes, heardAt } while Live sound is on
let deaf = false; // Live sound is on but hears nothing
let noteTimer = 0;

let gain = 1;
let bands = Array(BANDS).fill(0);
let bassAverage = 0;
let beat = 0;
let loudness = 0;

// Only desktop Chrome, Edge and similar can share a tab's sound.
const browser = navigator.userAgentData;
const canShareSound = !!(
  navigator.mediaDevices?.getDisplayMedia &&
  browser &&
  !browser.mobile &&
  browser.brands.some(({ brand }) => brand === 'Chromium')
);

export function initStars() {
  const hasMouse = matchMedia('(hover:hover) and (pointer:fine)').matches;
  button.hidden = !canShareSound && !hasMouse;
  button.onclick = () => (live ? stopLiveSound() : startLiveSound());
  addEventListener('resize', () => {
    if (!frame) requestAnimationFrame(() => drawStars(0));
  });
  wake();
}

// Redraw still stars, for when the stage they are centred on changes.
export function refreshStars() {
  if (!frame) drawStars(0);
}

export function setPlaying(value) {
  if (value && !playing) playingSince = performance.now();
  playing = value;
  document.body.classList.toggle('playing', value);
  wake();
}

// ---- Live sound

function say(text, stay = false) {
  note.textContent = text;
  note.hidden = !text;
  clearTimeout(noteTimer);
  if (text && !stay) noteTimer = setTimeout(() => say(''), 9000);
}

async function startLiveSound() {
  say('');
  if (!canShareSound)
    return say('Live sound only works in Chrome on a computer. This browser cannot share the sound of a tab.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1 },
      audio: true,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      surfaceSwitching: 'exclude',
    });
  } catch (error) {
    return say(
      error.name === 'NotAllowedError'
        ? 'Live sound needs your OK to share this tab. Nothing is recorded or sent anywhere.'
        : 'This browser could not share the sound of this tab.',
    );
  }
  if (!stream.getAudioTracks().length) {
    stream.getTracks().forEach((track) => track.stop());
    return say(
      'The stars got no sound, because the tab was shared without its audio. Click Live sound again, choose this tab, and leave "Also share tab audio" on.',
      true,
    );
  }
  const audio = new AudioContext();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0.35;
  analyser.minDecibels = -85;
  analyser.maxDecibels = -20;
  audio.createMediaStreamSource(stream).connect(analyser);
  audio.resume();
  live = { stream, audio, analyser, bytes: new Uint8Array(analyser.frequencyBinCount), heardAt: performance.now() };
  stream.getTracks().forEach((track) => track.addEventListener('ended', stopLiveSound));
  gain = 1;
  wake();
}

export function stopLiveSound() {
  if (!live) return;
  live.stream.getTracks().forEach((track) => track.stop());
  live.audio.close();
  live = null;
  setDeaf(false);
  for (const meter of meters) meter.style.transform = '';
  wake();
}

function setDeaf(value) {
  if (value === deaf) return;
  deaf = value;
  button.classList.toggle('deaf', value);
  button.querySelector('b').textContent = value ? 'No sound heard' : 'Live sound';
  say(
    value
      ? 'Live sound is on, but it can\'t hear the song. Click the yellow button to turn it off, then turn it on again, choose this tab, and leave "Also share tab audio" on. Check that this tab isn\'t muted, too.'
      : '',
    true,
  );
}

// How loud each band is right now, from 0 to 1, low notes first.
function listen(seconds) {
  const { analyser, bytes, audio } = live;
  const hzPerBin = audio.sampleRate / analyser.fftSize;
  const binAt = (i) => (LOWEST_HZ * (HIGHEST_HZ / LOWEST_HZ) ** (i / BANDS)) / hzPerBin;
  analyser.getByteFrequencyData(bytes);
  const raw = Array.from({ length: BANDS }, (_, i) => {
    const from = binAt(i);
    const to = binAt(i + 1);
    let peak = 0;
    if (to - from < 1.5) {
      // narrow bass bands fall between two readings
      const middle = (from + to) / 2;
      const bin = Math.floor(middle);
      peak = bytes[bin] + (bytes[bin + 1] - bytes[bin]) * (middle - bin);
    } else {
      for (let bin = Math.floor(from); bin < to; bin++) peak = Math.max(peak, bytes[bin] || 0);
    }
    return peak / 255;
  });
  const top = Math.max(...raw);
  if (top > 0.08) {
    live.heardAt = performance.now();
    // Turn quiet songs up slowly and loud ones down fast, so both move the stars.
    const speed = top * gain > 1 ? 8 : 0.6;
    gain += (Math.min(1.8, 0.95 / top) - gain) * Math.min(1, seconds * speed);
  }
  return raw.map((value) => (clamp(value * gain - 0.12, 0, 0.88) / 0.88) ** 1.35);
}

// ---- drawing

function wake() {
  button.setAttribute('aria-pressed', !!live);
  if (frame) return;
  lastFrame = performance.now();
  frame = requestAnimationFrame(tick);
}

const average = (values) => values.reduce((a, b) => a + b) / values.length;

function tick(now) {
  const seconds = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  const heard = live ? listen(seconds) : Array(BANDS).fill(0);
  setDeaf(!!live && playing && now - Math.max(live.heardAt, playingSince) > DEAF_AFTER);
  if (live) {
    const share = BANDS / meters.length;
    meters.forEach((meter, i) => {
      const height = Math.max(0.12, ...bands.slice(i * share, (i + 1) * share));
      meter.style.transform = `scaleY(${height.toFixed(2)})`;
    });
  }

  // The beat is how far the low notes jump above their own recent average, so steady bass doesn't pin it at full.
  const bass = average(heard.slice(0, BASS_BANDS));
  const jump = clamp((bass - bassAverage - 0.04) * 3.2, 0, 1);
  beat = Math.max(jump, beat - seconds * (0.5 + beat * 4));
  bassAverage += (bass - bassAverage) * Math.min(1, seconds * 2.5);
  loudness += (average(heard) - loudness) * Math.min(1, seconds * 3);
  bands = bands.map((band, i) => Math.max(heard[i], band - seconds * 2.4));

  drawStars(seconds);
  frame = live || Math.max(...bands) > 0.02 ? requestAnimationFrame(tick) : 0;
}

// A star's distance runs from 0 behind the globe to 1 at the far corner. Depth makes near stars bigger and faster.
function scatterStars(count) {
  stars = Array.from({ length: count }, (_, i) => ({
    angle: Math.random() * 2 * Math.PI,
    distance: Math.sqrt(Math.random()),
    depth: 0.25 + Math.random() ** 2.5 * 0.75,
    colour: STAR_COLOURS[i % STAR_COLOURS.length],
    opacity: 1,
  }));
}

function drawStars(seconds) {
  const density = Math.min(2, devicePixelRatio || 1);
  const w = innerWidth;
  const h = innerHeight;
  if (sky.width !== Math.round(w * density) || sky.height !== Math.round(h * density)) {
    sky.width = Math.round(w * density);
    sky.height = Math.round(h * density);
    scatterStars(Math.min(1600, Math.round((w * h) / 750)));
  }
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const box = stage.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const reach = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
  const speed = live && playing && !deaf ? 0.045 + loudness * 0.05 + beat * 0.3 : 0;

  for (const star of stars) {
    const move = seconds * speed * star.depth * (0.25 + star.distance);
    star.distance += move;
    star.opacity = Math.min(1, star.opacity + seconds * 1.5);
    if (star.distance > 1) {
      star.distance = Math.random() * 0.25;
      star.angle = Math.random() * 2 * Math.PI;
      star.opacity = 0;
    }
    const dx = Math.cos(star.angle);
    const dy = Math.sin(star.angle);
    const starX = x + dx * star.distance * reach;
    const starY = y + dy * star.distance * reach;
    const size = (0.8 + star.depth * 1.5) * (1 + beat * 0.75);
    const tail = Math.min(26, move * reach * 3.2);
    ctx.globalAlpha = Math.min(1, 0.4 + star.depth * 0.6 + beat * 0.35) * star.opacity;
    ctx.strokeStyle = ctx.fillStyle = star.colour;
    ctx.beginPath();
    if (tail > size) {
      ctx.lineWidth = size * 0.8;
      ctx.moveTo(starX, starY);
      ctx.lineTo(starX - dx * tail, starY - dy * tail);
      ctx.stroke();
    } else {
      ctx.arc(starX, starY, size * 0.62, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
