// Checks match.js, the title matching between records and MusicBrainz release groups.
//   node check-match.mjs
import assert from 'node:assert/strict';
import { norm, bare, kind, yearOf, findGroup, artistKey, leadOf, mainArtist, plain } from './match.js';

assert.equal(norm('Déjà Vu'), 'deja vu');
assert.equal(norm('Rust Never Sleeps!'), 'rust never sleeps');
assert.equal(norm('Simon & Garfunkel'), norm('Simon and Garfunkel'));
assert.equal(bare('Harvest (50th Anniversary Edition)'), 'harvest');
assert.equal(bare('Nevermind [Remastered] (Deluxe Edition)'), 'nevermind');
assert.equal(bare('(What\'s the Story) Morning Glory?'), 'what s the story morning glory', 'a leading bracket is part of the title');
assert.equal(bare('Live (At the Fillmore)'), 'live at the fillmore', 'only edition notes are dropped');

const G = (id, title, date, type = 'Album', sec = []) => ({ id, title, date, type, sec });
const groups = [
  G('a', 'After the Gold Rush', '1970-09-19'),
  G('b', 'Live Rust', '1979-11-14', 'Album', ['Live']),
  G('c', 'Harvest', '1972-02-01'),
  G('d', 'Harvest', '2009', 'Album', ['Compilation']),
  G('e', 'Sleeps With Angels', '1994'),
  G('f', 'Weld', '1991-10-22', 'Album', ['Live']),
  G('g', 'Eldorado', '1989', 'EP'),
];
assert.equal(findGroup('After The Gold Rush', groups).id, 'a');
assert.equal(findGroup('Harvest', groups).id, 'c', 'the studio album wins over a compilation of the same name');
assert.equal(findGroup('Harvest (Remastered)', groups).id, 'c');
assert.equal(findGroup('Sleeps with angels', groups).id, 'e');
assert.equal(findGroup('Tonight\'s the Night', groups), null);
assert.equal(kind(groups[1]), 'live');
assert.equal(kind(groups[3]), 'compilation');
assert.equal(kind(groups[6]), 'ep');
assert.equal(kind(groups[0]), 'studio');
assert.equal(yearOf(groups[0]), 1970);
assert.equal(yearOf(G('x', 't', '')), null);
assert.equal(yearOf(null), null);

// Filing a credit under its leader, only when the leader is an artist here on their own.
const known = new Map(['Neil Young', 'Stephen Stills', 'Simon & Garfunkel', 'The Band', 'Crosby, Stills & Nash']
  .map((n) => [artistKey(n), n]));
assert.equal(mainArtist('Neil Young & Crazy Horse', known), 'Neil Young');
assert.equal(mainArtist('Neil Young With Crazy Horse', known), 'Neil Young');
assert.equal(mainArtist('Neil Young & The Shocking Pinks', known), 'Neil Young');
assert.equal(mainArtist('neil young', known), 'Neil Young', 'one spelling for the same artist');
assert.equal(mainArtist('Stephen Stills, Manassas', known), 'Stephen Stills');
assert.equal(mainArtist('Simon & Garfunkel', known), 'Simon & Garfunkel', 'an act stays whole');
assert.equal(mainArtist('Crosby, Stills, Nash & Young', known), 'Crosby, Stills, Nash & Young');
assert.equal(mainArtist('Crosby, Stills & Nash', known), 'Crosby, Stills & Nash');
assert.equal(mainArtist('Mike Bloomfield / Al Kooper / Stephen Stills', known), 'Mike Bloomfield / Al Kooper / Stephen Stills',
  'the leader is not an artist here on their own');
assert.equal(mainArtist('Band', known), 'The Band');
assert.equal(mainArtist('AC/DC', known), 'AC/DC');
assert.equal(leadOf('AC/DC'), null, 'a slash without spaces is part of the name');
assert.equal(leadOf('Mike Bloomfield / Al Kooper / Stephen Stills'), 'Mike Bloomfield');
assert.equal(leadOf('Neil Young'), null);

assert.equal(plain('Yellow Magic Orchestra = イエロー・マジック・オーケストラ'), 'Yellow Magic Orchestra');
assert.equal(plain('Nirvana (2)'), 'Nirvana');
assert.equal(plain('Neil Young*'), 'Neil Young');
assert.equal(plain('E=MC²'), 'E=MC²');

console.log('discography matching: all checks passed');
