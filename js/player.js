// Spotify's player and the now playing bar.
// Each artist or album opened gets Spotify's own player in the panel. Once one has played, it stays alive in the bar at the
// bottom while you browse, until another player starts or you close it.
import { $, esc } from './dom.js';
import { CITIES } from './data.js';
import { filters, nowPlaying } from './filters.js';
import { SPOTIFY, clipsOnly, songFacts, spotifyPath } from './spotify.js';
import { setPlaying, stopLiveSound } from './stars.js';

const PLAYER_HEIGHT = 352;
const PLAY = 'M5 2l13 8-13 8z';
const PAUSE = 'M4 2h4v16H4zM12 2h4v16h-4z';

// A player is { artist, album, genre, element, controller, uri, song, cover, position, duration, paused, seekTo, seekUntil }.
// album is an album's id, or null for the artist's top songs. genre is the sleeve it was opened from.
// untitled is true when Spotify doesn't tell the page which song is on, see setSong().
// controller is null until Spotify's script has loaded. If it can't, plain is true and a plain player is used.
let shown = null; // the player open in the panel
let playing = null; // the player that has the sound, often the same one
let spare = null; // a player getting ready to take over the panel, see showSpare()

// In a published Claude page other sites' frames are blocked, so the panel shows only a link to Spotify there.
let blocked = /claude/.test(location.hostname);
export const playersBlocked = () => blocked;

let onChange;

// onOpen(artist, album) is called when the artist in the bar is clicked, and onPlayingChange when a different artist,
// or none, has the sound.
export function initPlayer({ onOpen, onPlayingChange }) {
  onChange = onPlayingChange;
  document.addEventListener('securitypolicyviolation', (e) => {
    if (/frame|child/.test(e.effectiveDirective)) blocked = true;
  });
  addEventListener('resize', renderBar);
  // The plain player reports nothing, so a click into it counts as pressing play.
  addEventListener('blur', () =>
    setTimeout(() => {
      const target = document.activeElement;
      if (!shown || shown.controller || target?.tagName !== 'IFRAME' || !shown.element.contains(target)) return;
      hasStarted(shown);
      setPlaying(true);
    }),
  );

  $('now').onclick = () => playing && onOpen(playing.artist, playing.album);
  $('pp').onclick = togglePlay;
  $('again').onclick = startOver;
  $('next').onclick = nextSong;
  $('stop').onclick = stop;
  $('pos').oninput = previewSeek;
  $('pos').onchange = seek;
  initPausedClicks();
  initSpaceBar();
  initLogin();
}

// ---- the players

let spotifyApi = null;
function loadSpotify() {
  spotifyApi ??= new Promise((resolve) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement('script');
    script.src = `${SPOTIFY}/embed/iframe-api/v1`;
    script.onerror = () => resolve(null);
    document.head.append(script);
    setTimeout(() => resolve(null), 6000);
  });
  return spotifyApi;
}

const isFor = (player, artist, album) => player?.artist === artist && player.album === album;

// Show the player for this artist or album in the panel, or none for null. A playing one moves to the bar.
export function showPlayer(artist, album = null) {
  aimTip(artist, album);
  if (spare && !isFor(spare, artist, album)) remove(spare);
  if (shown && !isFor(shown, artist, album)) {
    if (shown !== playing) remove(shown);
    shown = null;
  }
  if (artist && !blocked && !shown) {
    if (isFor(playing, artist, album) && !playing.untitled) shown = playing;
    else {
      shown = newPlayer(artist, album, genreOf(artist));
      connect(shown);
    }
  }
  renderBar();
}

// The open genre, unless the artist is not in it. '' is the "Everything" sleeve.
const genreOf = ({ genres }) => (filters.genre === '' || genres.includes(filters.genre) ? filters.genre : genres[0]);

// Leave the player that is playing to the bar, and put a fresh one for the same artist or album in the panel. The fresh
// one loads out of sight first, so that the list of songs never goes away and a click on it always counts.
function showSpare({ artist, album, genre }) {
  if (spare) return;
  const [player, previous] = [newPlayer(artist, album, genre), shown];
  spare = player;
  player.element.classList.add('spare');
  let done = false;
  const swap = () => {
    if (done || spare !== player) return;
    done = true;
    if (shown !== previous || previous !== playing) return remove(player); // something else happened meanwhile
    spare = null;
    shown = player;
    player.element.classList.remove('spare');
    renderBar();
  };
  player.onReady = () => setTimeout(swap, 400); // Spotify is ready a moment before it has drawn the songs
  setTimeout(swap, 6000);
  connect(player);
}

// Start the player in the panel, now or as soon as it is ready.
export function playShown() {
  if (!shown || shown === playing) return;
  if (shown.ready) shown.controller.play();
  else shown.playWhenReady = true;
}

function newPlayer(artist, album, genre) {
  const player = { artist, album, genre, element: document.createElement('div'), controller: null };
  player.element.className = 'pl';
  player.element.append(document.createElement('div'));
  $('players').append(player.element);
  return player;
}

async function connect(player) {
  const { artist, album } = player;
  const path = spotifyPath(artist, album);
  const api = await loadSpotify();
  if (!player.element.isConnected) return;
  if (!api) {
    player.plain = true;
    player.element.innerHTML = `<iframe title="Spotify player for ${esc(artist.name)}" src="${SPOTIFY}/embed/${esc(path)}" allow="autoplay; encrypted-media; clipboard-write; fullscreen"></iframe>`;
    return;
  }
  const options = { uri: `spotify:${path.replace('/', ':')}`, width: '100%', height: PLAYER_HEIGHT };
  api.createController(player.element.firstChild, options, (controller) => {
    player.controller = controller;
    controller.addListener('ready', () => {
      player.ready = true;
      if (player.playWhenReady) controller.play();
      player.onReady?.();
    });
    controller.addListener('playback_started', (e) => {
      if (player.element.isConnected) hasStarted(player);
      if (e?.data?.playingURI) setSong(player, e.data.playingURI);
    });
    controller.addListener('playback_update', (e) => playbackUpdate(player, e.data));
  });
}

function playbackUpdate(player, { isPaused, playingURI, duration, position }) {
  if (!player.element.isConnected) return;
  if (!isPaused) hasStarted(player);
  if (playing !== player) return;
  if (playingURI) setSong(player, playingURI);
  if (!isPaused) noteLogin(duration);
  player.duration = duration || 0;
  // Just after a seek, Spotify may still report the old position. Wait for one near the target.
  const caughtUp = !player.seekTo || Math.abs(position - player.seekTo) < 2500 || performance.now() > player.seekUntil;
  if (caughtUp) {
    player.position = position || 0;
    player.seekTo = 0;
  }
  player.paused = isPaused;
  setPlaying(!isPaused);
  renderProgress();
}

function hasStarted(player) {
  if (playing === player) return;
  const previous = playing;
  playing = player;
  remove(previous);
  renderBar();
}

function remove(player) {
  if (!player) return;
  if (player === playing) playing = null;
  if (player === shown) shown = null;
  if (player === spare) spare = null;
  player.controller?.destroy();
  player.element.remove();
}

function stop() {
  const open = playing === shown ? playing : null;
  remove(playing);
  setPlaying(false);
  stopLiveSound();
  if (open)
    showPlayer(open.artist, open.album); // a fresh player for what is still open in the panel
  else renderBar();
}

// ---- the now playing bar

// While the big player is open in the panel, the bar shows the song itself, because Spotify's player can only be in
// one place at a time. Otherwise the player itself is laid over the bar.
function renderBar() {
  $('dock').hidden = !playing;
  const { artist = null, genre = null } = playing ?? {};
  if (nowPlaying.artist !== artist || nowPlaying.genre !== genre) {
    Object.assign(nowPlaying, { artist, genre });
    onChange();
  }
  if (!playing) return;
  const { element, controller, song, cover, untitled } = playing;
  const inBar = playing !== shown;
  $('mini').style.visibility = inBar ? 'hidden' : '';
  $('keys').hidden = !controller;
  $('seek').hidden = !controller || (inBar && untitled); // with full songs, Spotify's player in the bar has its own
  $('song').textContent = song || artist.name;
  $('who').textContent = song ? artist.composer || artist.name : '';
  $('cover').style.backgroundImage = cover ? `url("${cover.replace(/["\\\n]/g, '')}")` : '';
  $('now').innerHTML = `<b>${esc(artist.name)}</b><span>${esc(CITIES[artist.city].name)}</span>`;
  renderProgress();
  element.classList.toggle('docked', inBar);
  if (inBar) {
    const slot = $('slot').getBoundingClientRect();
    element.style.setProperty('--l', `${slot.left}px`);
    element.style.setProperty('--t', `${slot.top}px`);
    element.style.setProperty('--w', `${slot.width}px`);
  }
}

// With clips, Spotify reports the address of each song. With full songs it reports only the artist or album they play
// from, so the title can't be looked up. Spotify's own player does show it, so that player moves to the bar, and the
// panel gets a fresh one to pick other songs from.
async function setSong(player, uri) {
  if (player.uri === uri) return;
  player.uri = uri;
  player.untitled = !uri.includes(':track:');
  if (player.untitled) {
    if (player === shown) showSpare(player);
    renderBar();
    return;
  }
  player.song = '';
  player.cover = '';
  renderBar();
  const { title, cover } = await songFacts(uri);
  if (player.uri !== uri) return; // the song changed meanwhile
  player.song = title;
  player.cover = cover;
  renderBar();
}

// While it is paused, Spotify's player ignores clicks on its songs. So when one has had no effect, swap in a fresh player,
// which does take them.
function initPausedClicks() {
  addEventListener('blur', () => {
    const player = shown;
    if (!player || player !== playing || !player.paused) return;
    setTimeout(() => {
      if (document.hasFocus() && player === shown && player === playing && player.paused) showSpare(player);
    }, 700);
  });
}

// ---- start over, next song and the space bar

// With nothing playing yet, this starts the player that is open in the panel, as soon as it is ready.
const togglePlay = () => (playing ? playing.controller?.togglePlay() : playShown());

// Spotify's own restart() goes back to the first song of the list, so this seeks to the start of the song instead.
const startOver = () => jumpTo(0);

// Spotify gives pages no command for the next song, but its player moves on by itself when a song ends.
// So this jumps past the end of the song. The last song has nothing after it, and there restart() goes to the first.
function nextSong() {
  const player = playing;
  if (!player?.duration) return;
  const { uri } = player;
  jumpTo(Math.ceil(player.duration / 1000) + 1);
  setTimeout(() => {
    const stuck = player === playing && player.uri === uri && player.position > player.duration - 500;
    if (stuck) player.controller.restart();
  }, 2000);
}

// Spotify's player ignores a seek to 0, but takes -1 as the start.
const seekPlayer = (seconds) => playing.controller.seek(seconds || -1);

function jumpTo(seconds) {
  if (!playing?.controller) return;
  playing.seekTo = 0;
  seekPlayer(seconds);
  if (playing.paused) playing.controller.resume();
}

function initSpaceBar() {
  // Someone moving around with Tab or the arrows still needs space to press the button they are on.
  let byKeyboard = false;
  let tabbedAt = -1000;
  let handled = false;
  addEventListener('pointerdown', () => (byKeyboard = false), true);
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Tab') tabbedAt = performance.now();
      if (e.key === 'Tab' || e.key.startsWith('Arrow')) byKeyboard = true;
      if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (byKeyboard && e.target.closest?.('button, a')) return;
      if (!(playing ? playing.controller : shown && !shown.plain)) return;
      e.preventDefault();
      handled = true;
      if (!e.repeat) togglePlay();
    },
    true,
  );
  // A button is pressed when space comes back up, so stop that too.
  addEventListener(
    'keyup',
    (e) => {
      if (e.key !== ' ' || !handled) return;
      handled = false;
      e.preventDefault();
    },
    true,
  );
  // A click in Spotify's player sends the keys there. Take them back once the click is done, unless Tab led there.
  addEventListener('blur', () => {
    if (performance.now() - tabbedAt < 500) return;
    setTimeout(() => {
      const target = document.activeElement;
      const player = [shown, playing].find((p) => p?.controller && p.element.contains(target));
      if (player && target.tagName === 'IFRAME') {
        target.blur();
        window.focus();
      }
    }, 300);
  });
}

// ---- the song slider

let sliding = false;

function clock(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function renderTimes(position, duration) {
  $('pos').style.setProperty('--p', duration ? `${(position / duration) * 100}%` : '0%');
  $('pos').setAttribute('aria-valuetext', `${clock(position)} of ${clock(duration)}`);
  $('t0').textContent = clock(position);
  $('t1').textContent = clock(duration);
}

function renderProgress() {
  if (!playing) return;
  const { position = 0, duration = 0, paused } = playing;
  if (!sliding) {
    $('pos').value = duration ? (position / duration) * 1000 : 0;
    $('pos').disabled = !duration;
    renderTimes(position, duration);
  }
  const label = paused ? 'Play' : 'Pause';
  if ($('pp').ariaLabel === label) return;
  $('pp').ariaLabel = label;
  $('pp').innerHTML =
    `<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="${paused ? PLAY : PAUSE}"/></svg>`;
}

function previewSeek(e) {
  sliding = true;
  if (playing) renderTimes((e.target.value / 1000) * playing.duration, playing.duration);
}

function seek(e) {
  sliding = false;
  if (!playing?.controller || !playing.duration) return;
  const target = Math.min(playing.duration - 500, (e.target.value / 1000) * playing.duration);
  playing.position = playing.seekTo = target;
  playing.seekUntil = performance.now() + 2500;
  seekPlayer(Math.round(target / 1000));
  renderProgress();
}

// ---- the login button
// The page can't ask Spotify who is logged in. But the player reports each song's length: a clip of up to 30 seconds
// when logged out, the full song when logged in. So the button changes on that evidence only, and changes back if clips
// return. The last answer is remembered for the next visit, and the next song corrects it.
// Where Spotify plays only clips whoever is logged in, see clipsOnly, the button opens Spotify instead.

const LOGIN_KEY = 'globe-login';
const TIP_KEY = 'globe-tip-hidden';
const login = $('login');
const tip = $('tip');
if (clipsOnly) {
  login.textContent = 'Open Spotify';
  login.href = `${SPOTIFY}/`;
}
const loggedOut = { html: login.innerHTML, href: login.href };

function initLogin() {
  let loggedIn = false;
  let tipHidden = false;
  try {
    loggedIn = localStorage.getItem(LOGIN_KEY) === 'in';
    tipHidden = localStorage.getItem(TIP_KEY) === 'yes';
  } catch {} // storage can be turned off
  initTip(tipHidden);
  renderLogin(loggedIn);

  // An idle player is rebuilt when the visitor comes back, so it can notice the login.
  let leftToLogIn = false;
  for (const link of [login, tip])
    link.addEventListener('click', (e) => {
      if (e.target.closest('a')) leftToLogIn = !clipsOnly;
    });
  addEventListener('focus', () => {
    if (!leftToLogIn) return;
    leftToLogIn = false;
    if (!shown || shown === playing) return;
    const { artist, album } = shown;
    remove(shown);
    showPlayer(artist, album);
  });
}

// ---- the tip about full songs, under the genres until it is closed or a full song plays

function initTip(isHidden) {
  const link = (text) => `<a href="${esc(loggedOut.href)}" target="_blank" rel="noopener">${text}</a>`;
  let text = `Songs play in full once you ${link('log in to Spotify')}.`;
  if (clipsOnly === 'phone') text = `Phones only get short clips. Hear it all in ${link('Spotify')}.`;
  if (clipsOnly === 'safari') text = 'Safari only gets short clips here. For full songs, log in to Spotify in Chrome.';
  tip.firstElementChild.innerHTML = text;
  tip.hidden = isHidden;
  $('untip').onclick = () => {
    tip.hidden = true;
    try {
      localStorage.setItem(TIP_KEY, 'yes');
    } catch {}
  };
}

// On a phone the tip opens whatever is open here, or else Spotify itself.
function aimTip(artist, album) {
  const link = tip.querySelector('a');
  if (clipsOnly && link) link.href = `${SPOTIFY}/${artist ? spotifyPath(artist, album) : ''}`;
}

function renderLogin(loggedIn) {
  tip.classList.toggle('done', loggedIn);
  if (login.classList.contains('in') === loggedIn) return;
  login.classList.toggle('in', loggedIn);
  login.innerHTML = loggedIn ? '✓ Logged in to Spotify' : loggedOut.html;
  login.href = loggedIn ? `${SPOTIFY}/` : loggedOut.href;
  login.title = loggedIn ? 'Full songs are playing, so your Spotify login works. Click to open Spotify.' : '';
}

function noteLogin(duration) {
  const fullSong = duration > 60000;
  const clip = duration > 0 && duration < 30600;
  if (!fullSong && !clip) return; // a short song or a clip, so it proves nothing
  renderLogin(fullSong);
  try {
    if (fullSong) localStorage.setItem(LOGIN_KEY, 'in');
    else localStorage.removeItem(LOGIN_KEY);
  } catch {}
}
