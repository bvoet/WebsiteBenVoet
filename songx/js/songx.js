// SongX, Ben's Neil Young songbook. The page itself is js/songbook.js.
import { start } from '../../js/songbook.js?v=20261226a';
import * as chords from './chords.js';

const OTHER = ['Unreleased & Rarities', 'Covers & Traditional'];

start({
  book: 'SongX',
  artist: 'Neil Young',
  title: 'SongX — Ben Voet',
  themeKey: 'songx_theme',
  isStudio: (x, album) => !!x.year && !OTHER.includes(album),
  isUnreleased: (x, album) => album === 'Unreleased & Rarities',
  chords,
  emblem: { name: 'Em7', frets: '022030' },
});
