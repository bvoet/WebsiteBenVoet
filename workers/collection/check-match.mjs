// Checks match.js, the title matching between records and MusicBrainz release groups.
//   node check-match.mjs
import assert from 'node:assert/strict';
import { norm, bare, kind, yearOf, findGroup } from './match.js';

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

console.log('discography matching: all checks passed');
