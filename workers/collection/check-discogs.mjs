// Checks the Discogs → record mapping on hand-written items shaped like Discogs' collection API.
//   node check-discogs.mjs
import assert from 'node:assert/strict';
import { fromDiscogs, fromSearch } from './discogs.js';

const item = (b) => ({ id: b.id, instance_id: 1, basic_information: b });

// A reissue: the pressing year goes in pressing_year, never in year (the original release).
let r = fromDiscogs(item({
  id: 123, title: 'After The Gold Rush ', year: 2009,
  formats: [{ name: 'Vinyl', qty: '1', descriptions: ['LP', 'Album', 'Reissue'] }],
  labels: [{ name: 'Reprise Records', catno: '44088-1' }],
  artists: [{ name: 'Neil Young', anv: '', join: '' }],
  genres: ['Rock'], styles: ['Folk Rock'],
}));
assert.deepEqual(r, {
  artist: 'Neil Young', title: 'After The Gold Rush', format: 'vinyl', pressing_year: 2009,
  label: 'Reprise Records', catno: '44088-1', genre: 'Rock', discogs_id: 123,
});
assert.ok(!('year' in r), 'original year left for MusicBrainz');

// Disambiguation "(2)", name-variation "*", joins, a CD, catno "none", year 0.
r = fromDiscogs(item({
  id: 7, title: 'Ragged Glory', year: 0,
  formats: [{ name: 'CD', qty: '1' }],
  labels: [{ name: 'Reprise Records (2)', catno: 'none' }],
  artists: [{ name: 'Neil Young*', join: '&' }, { name: 'Crazy Horse (3)', join: '' }],
  genres: [],
}));
assert.equal(r.artist, 'Neil Young & Crazy Horse');
assert.equal(r.format, 'cd');
assert.equal(r.label, 'Reprise Records');
assert.equal(r.catno, null);
assert.equal(r.pressing_year, null);
assert.equal(r.genre, null);

// Comma joins and a box set holding vinyl.
r = fromDiscogs(item({
  id: 8, title: 'Box', year: 1990,
  formats: [{ name: 'Box Set' }, { name: 'Vinyl' }],
  artists: [{ name: 'Crosby', join: ',' }, { name: 'Stills', join: ',' }, { name: 'Nash', join: '&' }, { name: 'Young', join: '' }],
}));
assert.equal(r.artist, 'Crosby, Stills, Nash & Young');
assert.equal(r.format, 'vinyl');

// Other formats are skipped.
assert.equal(fromDiscogs(item({ id: 9, title: 'Tape', formats: [{ name: 'Cassette' }], artists: [{ name: 'X' }] })), null);
assert.equal(fromDiscogs(item({ id: 10, title: 'Files', formats: [{ name: 'File' }], artists: [{ name: 'X' }] })), null);
assert.equal(fromDiscogs({}), null);

// Album search results: artist and album split at the first " - ", marks dropped, year a string.
assert.deepEqual(fromSearch({
  id: 33, type: 'master', title: 'Neil Young* & Crazy Horse (2) - Live Rust - Remastered', year: '1979',
  genre: ['Rock'], thumb: 'https://i.discogs.com/x.jpg',
}), {
  id: 33, artist: 'Neil Young & Crazy Horse', title: 'Live Rust - Remastered', year: 1979, genre: 'Rock',
  thumb: 'https://i.discogs.com/x.jpg', cover: null,
});
r = fromSearch({ id: 34, title: 'Nirvana (2) - Nevermind', year: '', genre: [], thumb: '' });
assert.equal(r.artist, 'Nirvana');
assert.equal(r.year, null);
assert.equal(r.genre, null);
assert.equal(r.thumb, null);
assert.equal(fromSearch({ id: 34, title: 'A - B', cover_image: 'https://i.discogs.com/y.jpg' }).cover, 'https://i.discogs.com/y.jpg');
// Discogs' " = translation" leaves the name and title as MusicBrainz writes them.
r = fromSearch({ id: 36, title: 'Yellow Magic Orchestra = イエロー・マジック・オーケストラ - Solid State Survivor = ソリッド・ステイト・サヴァイヴァー' });
assert.equal(r.artist, 'Yellow Magic Orchestra');
assert.equal(r.title, 'Solid State Survivor');
assert.equal(fromSearch({ id: 37, title: 'A = Ä & B = Ö - X' }).artist, 'A & B');
r = fromDiscogs(item({
  id: 8, title: 'Solid State Survivor = ソリッド・ステイト・サヴァイヴァー', year: 1979, formats: [{ name: 'Vinyl' }],
  artists: [{ name: 'Yellow Magic Orchestra = イエロー・マジック・オーケストラ', join: '' }],
}));
assert.equal(r.artist, 'Yellow Magic Orchestra');
assert.equal(r.title, 'Solid State Survivor');

assert.equal(fromSearch({ id: 35, title: 'No dash here' }), null);
assert.equal(fromSearch({}), null);

console.log('discogs mapping: all checks passed');
