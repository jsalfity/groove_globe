// Finds an artist's albums in Wikidata. It answers at once and has some that MusicBrainz lacks, but far fewer in all.
const API = 'https://query.wikidata.org/sparql?format=json&query=';

// What Wikidata calls each kind of album, with the label the page gives it. The first match counts.
const KINDS = [
  ['Q169930', 'EP'],
  ['Q209939', 'Live'],
  ['Q222910', 'Compilation'],
  ['Q963099', 'Remix'],
  ['Q4176708', 'Soundtrack'],
  ['Q208569', undefined], // studio album
  ['Q482994', undefined], // album
];

const question = (spotify) => `
  SELECT ?album ?albumLabel ?id (MIN(YEAR(?date)) AS ?year) (GROUP_CONCAT(DISTINCT STR(?form)) AS ?forms) WHERE {
    ?artist wdt:P1902 "${spotify}".
    ?album wdt:P175 ?artist; wdt:P2205 ?id.
    OPTIONAL { ?album wdt:P577 ?date }
    OPTIONAL { ?album wdt:P31|wdt:P7937 ?form }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,pt,fr,de,it,ja". }
  } GROUP BY ?album ?albumLabel ?id`;

// Resolves to the albums of the artist with this Spotify id, or to none if Wikidata doesn't answer.
export async function findInWikidata(spotify, { signal } = {}) {
  const response = await fetch(API + encodeURIComponent(question(spotify)), { signal }).catch(() => null);
  if (!response?.ok) return [];
  const { results } = await response.json();
  return results.bindings.flatMap(({ albumLabel, id, year, forms }) => {
    const found = forms.value.split(' ').map((form) => form.split('/').pop());
    const kind = KINDS.find(([form]) => found.includes(form));
    if (!kind || !/^\w{22}$/.test(id.value)) return []; // a song or a single
    return { title: albumLabel.value, year: Number(year?.value) || undefined, kind: kind[1], spotify: id.value };
  });
}
