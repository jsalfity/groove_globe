// Links into Spotify, and what its public oEmbed service says about a song or album.
export const SPOTIFY = 'https://open.spotify.com';

// Spotify's embedded player gives phones and Safari only clips, even to someone who is logged in. It goes by the browser's
// name, so this does too: 'phone', 'safari', or '' where logging in brings full songs. An iPad calls itself Safari on a Mac.
const browser = navigator.userAgent;
const isPhone = /iPhone|iPad|iPod|Mobile/.test(browser);
const isSafari = /Safari\//.test(browser) && !/Chrome|Chromium|Android/.test(browser);
export const clipsOnly = isPhone ? 'phone' : isSafari ? 'safari' : '';

const kind = (artist) => (artist.composer ? 'album' : 'artist'); // a film plays its score's album

// The part of a Spotify link after the domain: for an album when its id is given, or else for the artist or film.
export const spotifyPath = (artist, album) => (album ? `album/${album}` : `${kind(artist)}/${artist.spotify}`);

const answers = {};

// Resolves to { title, cover } for a uri such as spotify:track:…, both empty when Spotify doesn't say.
export function songFacts(uri) {
  answers[uri] ??= fetch(`${SPOTIFY}/oembed?url=${encodeURIComponent(uri)}`)
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}))
    .then(({ title = '', thumbnail_url: cover = '' }) => ({ title, cover: /^https:/.test(cover) ? cover : '' }));
  return answers[uri];
}
