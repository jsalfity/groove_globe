# The Groove Globe

An interactive globe in space for exploring music by genre, place and year, and playing it on Spotify. Drag and zoom the globe, pick a record sleeve, choose a span of years, and click an artist to listen. Film scores are pinned where the movie is set.

## Run it on your computer

The page needs a small local web server, so opening `index.html` by double-clicking won't work. In this folder, run:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. There is nothing to install or build: what is in this folder is what the site serves.

To hear full songs instead of short clips, log in to Spotify in the same browser. Live sound, which moves the stars to the music, works only in Chrome and similar browsers on a computer.

## Where things are

| Path | What it holds |
| --- | --- |
| `index.html` | The page's structure |
| `css/style.css` | All styles |
| `js/main.js` | Start here: loads the data and connects the parts |
| `js/filters.js` | The chosen genre, place and years, and which artists match |
| `js/globe.js` | Drawing and moving the globe, its pins and name tags |
| `js/sleeves.js`, `js/genres.js` | The row of record sleeves, with each genre's colours and cover art |
| `js/scenes.js` | The row of scenes inside the chosen genre |
| `js/years.js` | The year slider |
| `js/panel.js` | The list and artist details beside the globe |
| `js/albums.js` | The covers on an artist's Albums tab |
| `js/musicbrainz.js` | Finds an artist's albums in open music data |
| `js/player.js` | Spotify's player, the now playing bar and the login button |
| `js/spotify.js` | Links to Spotify, and song titles and covers from its oEmbed service |
| `js/stars.js` | The stars and Live sound |
| `data/` | Artists, their albums, films, cities and places, and the map shapes in `data/map/` |
| `vendor/` | Copies of the D3 and TopoJSON libraries |

## Add an artist

Add an entry to `data/artists.json`:

```json
{
  "name": "The Clash",
  "city": "London",
  "genres": ["Punk"],
  "decades": ["70", "80"],
  "spotify": "3RGLhK1IP9jnYFH4BRFJBS"
}
```

- `spotify` is the part after `/artist/` in the link from Share, Copy link to artist, on Spotify. Leave out any `?` and what follows it.
- `genres` must be names used in `js/genres.js`.
- `decades` runs from `"50"` to `"20"`, where `"00"`, `"10"` and `"20"` are the 2000s, 2010s and 2020s.
- `years` is optional: the first and last year they were active, such as `[1976, 1986]`, with `null` as the last if they still are or nobody recorded it. The year slider shows an artist in the years that are in both `years` and `decades`, or in every year of their `decades` without it.
- `scenes` is optional: ids from `data/scenes.json`, each of which has its `genre`, `name` and an `about` sentence.
- `city` must be in `data/cities.json`. For a new city, add it there with `at` as `[longitude, latitude]`, longitude first. `in` lists the regions from `data/places.json` that it belongs to, and `near` lists those it is only close to. Either can be `[]`.

A film score goes in `data/films.json` instead, with its composer, year, where it is set, and the id of its Spotify album.

You don't need to add albums. When someone opens the Albums tab of an artist who isn't in `data/albums.json`, the page looks them up on MusicBrainz, which takes a few seconds. To save visitors that wait, run `node scripts/find-albums.mjs`, which stores them. Either way, an album that nobody has linked to Spotify there will be missing. You can add one by hand in `data/albums.json`.

Then check your changes with [Node.js](https://nodejs.org), and look at the page:

```
node scripts/check-data.mjs
```

The code is formatted with `npx prettier@3 --write .`

## Spotify's content

From Spotify itself, keep only artist and album ids in `data/`. Album titles and years there come from MusicBrainz and Wikidata, which are open data. Song titles, covers and track lists come from Spotify while the page runs, because its [developer terms](https://developer.spotify.com/terms) don't allow scraping its pages or storing its content.

## Credits

Album titles, years and links come from [MusicBrainz](https://musicbrainz.org) and [Wikidata](https://www.wikidata.org). Map shapes come from [Natural Earth](https://www.naturalearthdata.com) and the US Census Bureau, through [world-atlas](https://github.com/topojson/world-atlas) and [us-atlas](https://github.com/topojson/us-atlas). The globe is drawn with [D3](https://d3js.org) and [TopoJSON](https://github.com/topojson/topojson-client). Songs play through Spotify's own embedded player.
