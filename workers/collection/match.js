// Matching Ben's records to MusicBrainz release groups. Shared by the Worker (it links a
// record saved from the app to its album) and the Collection page (it fills in the
// discographies), so both match the same way. Plain functions, no Worker or DOM APIs.

// A discography stores each release group as { id, title, date, type, sec }:
// date is MusicBrainz's first-release-date ('1970-09-19', '1970' or ''), type is
// 'Album' or 'EP', sec its secondary types (['Live'], ['Compilation'], …).

// 'Déjà Vu' → 'deja vu', 'Rust Never Sleeps!' → 'rust never sleeps', '&' reads as 'and'.
export function norm(s) {
  return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Edition notes at the end of a title: 'Harvest (50th Anniversary Edition)' → 'harvest'.
const EDITION = /\s*[([][^)\]]*\b(remaster\w*|deluxe|edition|expanded|anniversary|bonus|reissue|mono|stereo|version|mix|lp|cd)\b[^)\]]*[)\]]\s*$/i;

export function bare(title) {
  let t = String(title || '');
  while (EDITION.test(t)) t = t.replace(EDITION, '');
  return norm(t);
}

// What kind of release a group is; the grid shows studio albums unless more are switched on.
export function kind(g) {
  if (g.type === 'EP') return 'ep';
  const sec = g.sec || [];
  if (!sec.length) return 'studio';
  if (sec.includes('Live')) return 'live';
  if (sec.includes('Compilation')) return 'compilation';
  if (sec.includes('Soundtrack')) return 'soundtrack';
  return 'other';
}

export const yearOf = (g) => (g && /^\d{4}/.test(g.date || '') ? Number(g.date.slice(0, 4)) : null);

const RANK = { studio: 0, ep: 1, live: 2, compilation: 3, soundtrack: 4, other: 5 };

// The release group a record's title belongs to, or null. An exact title wins over one
// without edition notes; between groups with the same title, a studio album and then the
// earliest one wins ('Live Rust' the album over a single of the same name, say).
export function findGroup(title, groups) {
  const order = (a, b) => RANK[kind(a)] - RANK[kind(b)] || (a.date || '9999').localeCompare(b.date || '9999');
  const exact = norm(title);
  const hits = groups.filter((g) => norm(g.title) === exact).sort(order);
  if (hits.length) return hits[0];
  const loose = bare(title);
  return groups.filter((g) => bare(g.title) === loose).sort(order)[0] || null;
}

// ── Which artist a record is filed under ──────────────────────────────
// A credit can name a leader and who plays with them: 'Neil Young & Crazy Horse', 'Neil Young
// With Crazy Horse', 'Stephen Stills, Manassas', 'Mike Bloomfield / Al Kooper / Stephen Stills'.
// Those go under the leader, but only when the leader is an artist of their own in the
// collection: 'Simon & Garfunkel' and 'Crosby, Stills, Nash & Young' are acts, not a leader.

// 'The Band' and 'Band, The' aside, the same artist written two ways gets one key.
export const artistKey = (name) => norm(name).replace(/^the /, '');

const JOINS = /\s+(?:&|and|with|feat\.?|featuring|ft\.?|vs\.?|\+)\s+|\s+\/\s+|,\s+/i;

// The first name in a credit with more than one, or null.
export function leadOf(credit) {
  const s = String(credit || '').trim();
  const lead = s.split(JOINS)[0].trim();
  return lead && lead !== s ? lead : null;
}

// A name or title without Discogs' marks, as MusicBrainz writes it: 'Yellow Magic Orchestra
// = イエロー・マジック・オーケストラ' → 'Yellow Magic Orchestra', 'Nirvana (2)', 'Neil Young*'.
export const plain = (s) => String(s || '').replace(/\s=\s.*$/, '').replace(/\s\(\d+\)$/, '').replace(/\*$/, '').trim();

// The name a credit is filed under. `known` maps artistKey() → the name to show, for every
// artist the collection has on its own (credits and looked-up discographies).
export function mainArtist(credit, known) {
  const lead = leadOf(credit);
  return (lead && known.get(artistKey(lead))) || known.get(artistKey(credit)) || String(credit || '').trim();
}
