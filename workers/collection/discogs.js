// Maps a Discogs collection item onto a `record` row. Its own module so check-discogs.mjs can test it
// without the Worker runtime.

// One Discogs collection item → the fields of a `record` row, or null when it's neither vinyl nor CD.
// basic_information.year is the year of that pressing, so it goes in pressing_year; the original
// release year (year) stays empty for the discography view to fill from MusicBrainz.
export function fromDiscogs(item) {
  const b = item?.basic_information;
  if (!b?.id || !b.title) return null;
  const names = (b.formats || []).map((f) => f.name);
  const format = names.includes('Vinyl') ? 'vinyl' : names.includes('CD') ? 'cd' : null;
  if (!format) return null;
  // "Nirvana (2)" and "Neil Young*" are Discogs' disambiguation and name-variation marks;
  // "Yellow Magic Orchestra = イエロー・マジック・オーケストラ" adds a translation.
  const name = (s) => String(s || '').replace(/\s=\s.*$/, '').replace(/\s\(\d+\)$/, '').replace(/\*$/, '').trim();
  const artists = b.artists || [];
  const artist = artists.map((a, i) => name(a.name)
    + (i === artists.length - 1 ? '' : !a.join || a.join === ',' ? ', ' : ` ${a.join} `)).join('');
  const label = b.labels?.[0];
  const catno = label?.catno && label.catno.toLowerCase() !== 'none' ? label.catno : null;
  return {
    artist: (artist || 'Unknown artist').slice(0, 200),
    title: String(b.title).replace(/\s=\s.*$/, '').trim().slice(0, 200),
    format,
    pressing_year: b.year >= 1900 && b.year <= 2100 ? b.year : null,
    label: label ? name(label.name).slice(0, 120) || null : null,
    catno: catno ? catno.slice(0, 60) : null,
    genre: b.genres?.[0]?.slice(0, 60) || null,
    discogs_id: b.id,
  };
}

// One result of Discogs' database search for albums (type=master) → the album's fields, or null.
// The result names artist and album in one title, "Neil Young & Crazy Horse - Ragged Glory"; the
// artist is everything before the first " - " (album titles hold " - " more often than names do).
// Its year is the original release, as a string.
export function fromSearch(hit) {
  const full = String(hit?.title || '');
  const cut = full.indexOf(' - ');
  if (!hit?.id || cut < 1) return null;
  const artist = full.slice(0, cut).replace(/ = [^,&/]*?(?=\s*[,&/]|$)/g, '')
    .replace(/\s\(\d+\)(?=$|\s|,)/g, '').replace(/\*(?=$|\s|,)/g, '').trim();
  const title = full.slice(cut + 3).replace(/\s=\s.*$/, '').trim();
  const year = Number(hit.year);
  return {
    id: hit.id,
    artist: artist.slice(0, 200),
    title: title.slice(0, 200),
    year: year >= 1900 && year <= 2100 ? year : null,
    genre: hit.genre?.[0]?.slice(0, 60) || null,
    thumb: /^https:\/\//.test(hit.thumb || '') ? hit.thumb : null,
    cover: /^https:\/\//.test(hit.cover_image || '') ? hit.cover_image : null,
  };
}
