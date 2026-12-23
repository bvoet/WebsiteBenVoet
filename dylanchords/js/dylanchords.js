// Dylanchords, the Bob Dylan songbook. The page itself is js/songbook.js.
import { start } from '../../js/songbook.js?v=20261226a';
import * as chords from './chords.js';

start({
  book: 'Dylanchords',
  artist: 'Bob Dylan',
  title: 'Dylanchords — Ben Voet',
  themeKey: 'dylanchords_theme',
  isStudio: (x) => x.category === 'studio',
  isUnreleased: (x) => x.category === 'bootleg' || x.category === 'unreleased',
  chords,
  emblem: { name: 'G', frets: '320003' },
});
