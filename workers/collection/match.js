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
