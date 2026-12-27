import { readFileSync, writeFileSync } from 'node:fs';
const s = readFileSync(process.argv[2], 'utf8'); const o = {};
for (const k of ['TELE_BODY', 'THINLINE_GUARD', 'TELE_HEAD']) o[k] = JSON.parse(s.match(new RegExp(`const ${k} = (\\[\\[.*?\\]\\]);`))[1]);
writeFileSync(process.argv[3], JSON.stringify(o)); console.log(o.THINLINE_GUARD.length, JSON.stringify(o.THINLINE_GUARD), JSON.stringify(o.TELE_BODY));
