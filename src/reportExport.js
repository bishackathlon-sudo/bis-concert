// Exporturile raportului: Markdown pentru AI, CSV (Excel / Google Sheets), JSON și emailurile cu acord.
// Raportul, CSV-ul și JSON-ul folosesc doar cifrele deja calculate (zero citiri în plus).
// Emailurile se citesc doar la cerere, la apăsarea butonului, și doar ale fanilor cu acord de marketing.
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0);
const today = () => new Date().toISOString().slice(0, 10);
const slug = (s) => String(s || 'raport').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

// Un singur obiect cu toate cifrele, folosit de toate exporturile
export function reportData({ view, list, night, title }) {
  const first = list[0].c;
  const artists = view.pick.map((x) => ({
    artist: x.c.artist, genre: x.c.genre || '', status: x.c.status || '', bis: x.c.winner || null, weightedVote: !!x.c.weighted,
    fans: x.fans, voted: x.voted, votedPct: pct(x.voted, x.fans), shared: x.shared, consentEmails: x.mails,
    origin: { local: x.local, otherRomania: x.ro, abroad: x.abroad, cities: x.cities, countries: x.countries },
    messages: x.msgs,
    votes: (x.votes.rows || []).map((r) => ({ song: r.song, votes: r.votes, weighted: r.weight, pct: r.pct })),
    topCities: x.topCities.map(([city, fans]) => ({ city, fans })),
    ranks: x.ranks.map(([rank, fans]) => ({ rank, fans })),
  }));
  return {
    generatedAt: new Date().toISOString(),
    scope: view.one ? 'artist' : 'night',
    title,
    night: night ? { name: night.name, venue: night.venue, city: night.city, date: night.date, instagram: night.instagram || '', hashtag: night.hashtag || '' } : null,
    venue: first.venue, city: first.city, date: first.date,
    totals: {
      fans: view.fans, voted: view.voted, votedPct: pct(view.voted, view.fans), shared: view.shared, sharedPct: pct(view.shared, view.fans),
      consentEmails: view.mails, messages: view.msgs, cities: view.cities, countries: view.countries,
      origin: { local: view.local, otherRomania: view.ro, abroad: view.abroad, abroadPct: pct(view.abroad, view.local + view.ro + view.abroad) },
    },
    topCities: view.topCities.map(([city, fans]) => ({ city, fans })),
    ranks: view.ranks.map(([rank, fans]) => ({ rank, fans })),
    artists,
  };
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const fileBase = (d) => `bis-raport-${slug(d.title)}-${today()}`;

// ── Markdown pentru AI ─────────────────────────────────────────────────────────────────────────
// Conține doar cifre agregate, fără emailuri sau alte date personale, ca să poată fi lipit într-un chat AI.
export function toMarkdown(d) {
  const t = d.totals;
  const L = [];
  L.push(`# Raport BIS! — ${d.title}`, '');
  L.push('> Raport de implicare a publicului, generat de aplicația BIS! (vot pentru bis, mesaje pe ecran, card-suvenir).',
    '> Conține doar cifre agregate, fără date personale. Poți cere unui asistent AI să le analizeze.', '');
  L.push('## Context', '');
  L.push(`- **Tip raport:** ${d.scope === 'artist' ? 'un artist' : `toată seara (${d.artists.length} artiști)`}`);
  if (d.night) L.push(`- **Seara:** ${d.night.name}`);
  L.push(`- **Locație:** ${d.venue}, ${d.city}`, `- **Data:** ${d.date}`);
  if (d.night && (d.night.instagram || d.night.hashtag)) L.push(`- **Instagram:** ${[d.night.instagram, d.night.hashtag].filter(Boolean).join(' ')}`);
  L.push(`- **Generat:** ${d.generatedAt.slice(0, 16).replace('T', ' ')} UTC`, '');
  L.push('## Cifre principale', '', '| Indicator | Valoare |', '|---|---|');
  L.push(`| Fani intrați în aplicație | ${t.fans} |`);
  L.push(`| Au votat bisul | ${t.voted} (${t.votedPct}% din fani) |`);
  L.push(`| Carduri de Story distribuite | ${t.shared} (${t.sharedPct}% din fani) |`);
  L.push(`| Fani cu acord de email (marketing) | ${t.consentEmails} |`);
  L.push(`| Mesaje trimise | ${t.messages.total} (aprobate ${t.messages.approved}, filtrate automat ${t.messages.filtered}) |`);
  L.push(`| Orașe / țări de proveniență | ${t.cities} / ${t.countries} |`);
  L.push(`| Din ${d.city} / alte orașe din România / străinătate | ${t.origin.local} / ${t.origin.otherRomania} / ${t.origin.abroad} (${t.origin.abroadPct}% diaspora) |`, '');
  d.artists.forEach((a) => {
    L.push(`## ${a.artist}${a.genre ? ` (${a.genre})` : ''}`, '');
    L.push(`- Fani: ${a.fans} · au votat: ${a.voted} (${a.votedPct}%) · story-uri: ${a.shared} · cu acord de email: ${a.consentEmails}`);
    L.push(`- Bis cântat: ${a.bis ? `„${a.bis}”` : 'nedezvăluit încă'}${a.weightedVote ? ' · vot ponderat după rang (fanii fideli contează dublu)' : ''}`, '');
    if (a.votes.length) {
      L.push('| Piesă candidată la bis | Voturi | Procent |', '|---|---|---|');
      a.votes.forEach((v) => L.push(`| ${v.song} | ${v.votes} | ${v.pct}% |`));
      L.push('');
    }
  });
  if (d.topCities.length) {
    L.push('## Top orașe', '', '| Oraș | Fani |', '|---|---|');
    d.topCities.forEach((c) => L.push(`| ${c.city} | ${c.fans} |`));
    L.push('');
  }
  L.push('## Ranguri de fani', '', '| Rang | Fani |', '|---|---|');
  d.ranks.forEach((r) => L.push(`| ${r.rank} | ${r.fans} |`));
  L.push('', 'Rangurile vin din punctele adunate la concerte (intrare, vot, mesaje aprobate, card distribuit).', '');
  L.push('## Cum se citesc datele', '',
    '- **Fani** = telefoane intrate în aplicație cu poreclă și oraș (un fan = un telefon).',
    '- **Au votat** = fani care au ales o piesă pentru bis; fiecare telefon votează o singură dată.',
    '- **Procentul piesei** ține cont de votul ponderat, dacă e pornit.',
    '- **Story-uri** = carduri-suvenir distribuite din aplicație (Instagram, WhatsApp etc.).',
    '- **Proveniența** vine din orașul ales de fan la intrare.', '');
  L.push('## Întrebări utile pentru un asistent AI', '',
    '1. Care sunt 3 concluzii despre implicarea publicului din aceste cifre?',
    '2. Ce piese merită puse în setlist-ul următorului concert, pe baza votului pentru bis?',
    '3. În ce orașe ar merita un concert sau o campanie, pe baza provenienței fanilor?',
    '4. Cum am putea crește procentul de fani care votează și care distribuie cardul?', '');
  return L.join('\n');
}

// ── CSV ────────────────────────────────────────────────────────────────────────────────────────
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const csvJoin = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n');

// Format „lung”: o rând pe cifră, ușor de filtrat și de pus în tabele pivot
export function toCsv(d) {
  const rows = [['sectiune', 'artist', 'indicator', 'valoare']];
  const T = d.totals;
  [['fani', T.fans], ['au_votat', T.voted], ['au_votat_pct', T.votedPct], ['story_uri', T.shared], ['cu_acord_email', T.consentEmails],
    ['mesaje_total', T.messages.total], ['mesaje_aprobate', T.messages.approved], ['mesaje_filtrate', T.messages.filtered],
    ['orase', T.cities], ['tari', T.countries], ['din_orasul_concertului', T.origin.local], ['alte_orase_ro', T.origin.otherRomania], ['strainatate', T.origin.abroad]]
    .forEach(([k, v]) => rows.push(['total', d.scope === 'artist' ? d.title : 'toata seara', k, v]));
  d.artists.forEach((a) => {
    [['fani', a.fans], ['au_votat', a.voted], ['au_votat_pct', a.votedPct], ['story_uri', a.shared], ['cu_acord_email', a.consentEmails], ['bis', a.bis || '']]
      .forEach(([k, v]) => rows.push(['artist', a.artist, k, v]));
    a.votes.forEach((v) => rows.push(['vot_piesa', a.artist, v.song, v.votes]));
  });
  d.topCities.forEach((c) => rows.push(['oras', '', c.city, c.fans]));
  d.ranks.forEach((r) => rows.push(['rang', '', r.rank, r.fans]));
  return csvJoin(rows);
}

// ── Emailurile cu acord (citite doar la cerere) ─────────────────────────────────────────────────
export async function consentEmails(list) {
  const out = [];
  for (const x of list) {
    const es = await getDocs(query(collection(db, 'concerts', x.c.id, 'emails'), where('marketing', '==', true)));
    const fans = await Promise.all(es.docs.map((e) => getDoc(doc(db, 'concerts', x.c.id, 'fans', e.id)).catch(() => null)));
    es.docs.forEach((e, i) => {
      const f = fans[i]?.exists() ? fans[i].data() : {};
      out.push({ artist: x.c.artist, email: e.data().email, nickname: f.nickname || '', city: f.city || '', fanNumber: f.fanNumber || '' });
    });
  }
  return out;
}

export function exportMarkdown(d) { download(`${fileBase(d)}.md`, toMarkdown(d), 'text/markdown;charset=utf-8'); }
export function exportCsv(d) { download(`${fileBase(d)}.csv`, toCsv(d), 'text/csv;charset=utf-8'); }
export function exportJson(d, emails) {
  download(`${fileBase(d)}.json`, JSON.stringify(emails ? { ...d, consentEmailList: emails } : d, null, 2), 'application/json');
}
export function exportEmailsCsv(d, emails) {
  const rows = [['artist', 'email', 'porecla', 'oras', 'fan_nr']].concat(emails.map((e) => [e.artist, e.email, e.nickname, e.city, e.fanNumber]));
  download(`bis-emailuri-cu-acord-${slug(d.title)}-${today()}.csv`, csvJoin(rows), 'text/csv;charset=utf-8');
}
