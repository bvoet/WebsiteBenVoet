// Instrument registry. Order = order of the tabs.

import subtractive from './subtractive.js';
import fm from './fm.js';
import additive from './additive.js';
import wavetable from './wavetable.js';
import drums from './drums.js';
import vocoder from './vocoder.js?v=20261220a';

export const INSTRUMENTS = [subtractive, fm, additive, wavetable, drums, vocoder];

export const byId = (id) => INSTRUMENTS.find((i) => i.id === id);
