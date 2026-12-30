// Links into Spotify, and what its public oEmbed service says about a song or album.
export const SPOTIFY = 'https://open.spotify.com';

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
